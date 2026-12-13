import React, { useEffect, useMemo, useState } from 'react';
import {
  ACCESS_CONTROL_EVENT, accessControlCategories, createDefaultAccessControl, createPermissionMatrix,
  getAccessControl, getData, getDepartments, getEffectivePermissions, getSession, getUserRoleIds,
  hasPermission, logActivity, normalizeAccessControl, permissionActions, permissionModules, saveAccessControl,
  saveData, validatePassword, getPasswordPolicy
} from '../services/storage';

const usernameKey = username => String(username || '').trim().toLowerCase();
const employeeKey = employee => String(employee.id || employee.code || employee.username || '');
const usernameNamePart = value => String(value || '').trim().replace(/\s+/g, '').toLowerCase();

function usernameForEmployee(employee, users) {
  const firstName = usernameNamePart(employee?.firstName);
  if (!firstName) return '';
  const middleName = usernameNamePart(employee?.middleName);
  const base = middleName ? `${firstName}.${middleName}` : firstName;
  const existingUsernames = new Set((users || []).map(user => usernameKey(user.username)));
  if (!existingUsernames.has(base)) return base;
  let suffix = 2;
  while (existingUsernames.has(`${base}${suffix}`)) suffix += 1;
  return `${base}${suffix}`;
}

function useAccessData() {
  const [data, setData] = useState(() => getData());
  const [access, setAccess] = useState(() => getAccessControl());
  useEffect(() => {
    const refresh = event => {
      if (event.type === 'storage' && event.key && event.key !== 'nexora_data') return;
      const current = getData();
      setData(current);
      setAccess(getAccessControl(current));
    };
    window.addEventListener(ACCESS_CONTROL_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(ACCESS_CONTROL_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return { data, access, refresh: () => { const current = getData(); setData(current); setAccess(getAccessControl(current)); } };
}

function PermissionMatrix({ matrix, onChange, overrides = false, label = 'Permissions', readOnly = false }) {
  const update = (moduleId, actionId, value) => {
    const next = { ...matrix, [moduleId]: { ...(matrix[moduleId] || {}) } };
    if (value === null) delete next[moduleId][actionId];
    else next[moduleId][actionId] = value;
    if (!Object.keys(next[moduleId]).length) delete next[moduleId];
    onChange(next);
  };
  const setAll = value => onChange(Object.fromEntries(permissionModules.map(module => [
    module.id, Object.fromEntries(permissionActions.map(action => [action.id, value]))
  ])));
  return <div className="access-permission-matrix" aria-label={label}>
    <div className="access-matrix-tools">
      <button type="button" disabled={readOnly} onClick={() => setAll(true)}>Select All</button>
      <button type="button" disabled={readOnly} onClick={() => setAll(false)}>Deselect All</button>
    </div>
    {accessControlCategories.map(category => {
      const categoryModules = category.modules
        .map(([id]) => permissionModules.find(module => module.id === id))
        .filter(Boolean);
      if (!categoryModules.length) return null;
      return <details key={category.id} className="access-matrix-category">
        <summary>{category.title}<span>{categoryModules.length} modules</span></summary>
        <div className="table-wrap access-matrix-scroll">
          <table>
            <thead><tr><th>Module</th>{permissionActions.map(action => <th key={action.id}>{action.label}</th>)}</tr></thead>
            <tbody>{categoryModules.map(module => <tr key={module.id}>
              <th scope="row">{module.name}</th>
              {permissionActions.map(action => {
                const value = matrix[module.id]?.[action.id];
                return <td key={action.id}>
                  {overrides
                    ? <select disabled={readOnly} aria-label={`${module.name} ${action.label} override`} value={typeof value === 'boolean' ? String(value) : ''} onChange={event => update(module.id, action.id, event.target.value === '' ? null : event.target.value === 'true')}>
                      <option value="">Use role / department</option><option value="true">Allow</option><option value="false">Deny</option>
                    </select>
                    : <input type="checkbox" disabled={readOnly} aria-label={`${module.name} ${action.label}`} checked={value === true} onChange={event => update(module.id, action.id, event.target.checked)} />}
                </td>;
              })}
            </tr>)}</tbody>
          </table>
        </div>
      </details>;
    })}
  </div>;
}

function RoleChoices({ roles, selected, onChange }) {
  const toggle = id => onChange(selected.includes(id) ? selected.filter(roleId => roleId !== id) : [...selected, id]);
  return <div className="access-role-choices">
    {roles.map(role => <label key={role.id}><input type="checkbox" checked={selected.includes(role.id)} onChange={() => toggle(role.id)} />{role.name}</label>)}
  </div>;
}

export function UserManagementPanel() {
  const { data, access, refresh } = useAccessData();
  const operator = getSession()?.username;
  const canCreate = hasPermission(operator, 'settings-security-user-management', 'create');
  const canEdit = hasPermission(operator, 'settings-security-user-management', 'edit');
  const canConfigure = hasPermission(operator, 'settings-security-user-management', 'configure')
    || hasPermission(operator, 'settings-security-user-management', 'manage');
  const users = data.users || [];
  const employees = data.employees || [];
  const departments = access.departments.filter(department => department.isActive);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState(null);
  const [profile, setProfile] = useState(null);
  const [overridesFor, setOverridesFor] = useState(null);
  const [overrideDraft, setOverrideDraft] = useState({});
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');
  const [form, setForm] = useState({});
  const [usernameManuallyEdited, setUsernameManuallyEdited] = useState(false);
  const notify = (text, type = 'success') => { setMessage(text); setMessageType(type); };

  const visibleUsers = users.filter(user => {
    const roles = getUserRoleIds(user, access);
    const matchSearch = !search || `${user.username} ${user.employeeName}`.toLowerCase().includes(search.toLowerCase());
    const matchDepartment = !departmentFilter || user.department === departmentFilter;
    const matchRole = !roleFilter || roles.includes(roleFilter);
    const active = user.isActive !== false && String(user.status || 'Active').toLowerCase() !== 'inactive';
    const matchStatus = !statusFilter || (statusFilter === 'Active' ? active : !active);
    return matchSearch && matchDepartment && matchRole && matchStatus;
  });

  const beginEdit = user => {
    setUsernameManuallyEdited(false);
    setForm(user ? {
      username: user.username,
      employeeName: user.employeeName || '',
      department: user.department || '',
      employeeId: user.employeeId || '',
      roleIds: getUserRoleIds(user, access),
      status: user.isActive === false || String(user.status || 'Active').toLowerCase() === 'inactive' ? 'Inactive' : 'Active',
      password: ''
    } : { username: '', employeeName: '', department: departments[0]?.name || '', employeeId: '', roleIds: [], status: 'Active', password: '' });
    setEditing(user || {});
  };

  const saveUser = event => {
    event.preventDefault();
    if (editing.username ? !canEdit : !canCreate) { notify('You do not have permission to change user accounts.', 'error'); return; }
    const username = form.username.trim();
    const latestData = getData();
    const latestUsers = latestData.users || [];
    if (!username || !form.employeeName.trim()) { notify('Enter a username and user display name.', 'error'); return; }
    const departmentRoles = access.departments.find(department => department.name === form.department)?.defaultRoleIds || [];
    if (!form.roleIds.length && !departmentRoles.length) { notify('Assign at least one role or configure a department default role.', 'error'); return; }
    const duplicate = latestUsers.some(user => usernameKey(user.username) === usernameKey(username) && usernameKey(user.username) !== usernameKey(editing.username));
    if (duplicate) { notify('That username is already in use.', 'error'); return; }
    if (!editing.username && !form.password) { notify('Set an initial password for the new user.', 'error'); return; }
    if (form.password) {
      const passwordError = validatePassword(form.password, getPasswordPolicy(data.settings));
      if (passwordError) { notify(passwordError, 'error'); return; }
    }
    const roleNames = form.roleIds.map(id => access.roles.find(role => role.id === id)?.name).filter(Boolean);
    const existing = latestUsers.find(user => usernameKey(user.username) === usernameKey(editing.username));
    const user = {
      ...(existing || {}),
      username,
      employeeName: form.employeeName.trim(),
      department: form.department,
      employeeId: form.employeeId || '',
      roleIds: form.roleIds,
      roles: roleNames,
      role: roleNames[0] || '',
      status: form.status,
      isActive: form.status === 'Active',
      photo: existing?.photo || ''
    };
    if (form.password) user.password = form.password;
    const nextData = latestData;
    nextData.users = existing
      ? nextData.users.map(item => usernameKey(item.username) === usernameKey(existing.username) ? user : item)
      : [user, ...(nextData.users || [])];
    if (form.employeeId) {
      nextData.employees = (nextData.employees || []).map(employee => employeeKey(employee) === form.employeeId
        ? { ...employee, username, fullName: form.employeeName.trim(), department: form.department, role: roleNames[0] || '' }
        : employee);
    }
    saveData(nextData);
    saveAccessControl(getAccessControl(nextData));
    refresh();
    setEditing(null);
    notify(`User ${existing ? 'updated' : 'created'} successfully.`);
    logActivity(`User account ${existing ? 'updated' : 'created'}: ${username}`, 'Security & User Management', existing ? 'Update' : 'Create');
  };

  const openOverrides = user => {
    const overrides = getAccessControl().userOverrides[usernameKey(user.username)] || {};
    setOverrideDraft(JSON.parse(JSON.stringify(overrides)));
    setOverridesFor(user);
  };

  const saveOverrides = () => {
    if (!canConfigure) { notify('You do not have permission to change user permissions.', 'error'); return; }
    const latest = getAccessControl();
    const userOverrides = { ...latest.userOverrides };
    if (Object.values(overrideDraft).some(module => Object.keys(module || {}).length)) {
      userOverrides[usernameKey(overridesFor.username)] = overrideDraft;
    } else delete userOverrides[usernameKey(overridesFor.username)];
    saveAccessControl({ ...latest, userOverrides });
    setOverridesFor(null);
    notify('Individual permission overrides saved.');
    logActivity(`User permissions updated: ${overridesFor.username}`, 'Roles & Permissions', 'Update');
  };

  return <div className="access-management">
    <section className="panel settings-section">
      <div className="panel-head"><div><h2>User accounts</h2><p>Create accounts, assign departments and multiple roles, and inspect effective permissions. Frontend permissions are for demonstration until server authorization is implemented.</p></div><button className="primary" type="button" disabled={!canCreate} onClick={() => beginEdit(null)}>Add User</button></div>
      <div className="filter-bar access-filters">
        <input aria-label="Search users" placeholder="Search username or name" value={search} onChange={event => setSearch(event.target.value)} />
        <select aria-label="Filter users by department" value={departmentFilter} onChange={event => setDepartmentFilter(event.target.value)}><option value="">All departments</option>{access.departments.map(item => <option key={item.id} value={item.name}>{item.name}</option>)}</select>
        <select aria-label="Filter users by role" value={roleFilter} onChange={event => setRoleFilter(event.target.value)}><option value="">All roles</option>{access.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}</select>
        <select aria-label="Filter users by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">All statuses</option><option>Active</option><option>Inactive</option></select>
      </div>
      {message && <div className={`${messageType}-banner`} role="status">{message}</div>}
      <div className="table-wrap"><table><thead><tr><th>User</th><th>Department</th><th>Roles</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {visibleUsers.map(user => {
          const roleIds = getUserRoleIds(user, access);
          const active = user.isActive !== false && String(user.status || 'Active').toLowerCase() !== 'inactive';
          return <tr key={user.username}>
            <td><b>{user.employeeName || user.username}</b><small className="access-secondary">{user.username}</small></td>
            <td>{user.department || '—'}</td>
            <td>{roleIds.map(id => access.roles.find(role => role.id === id)?.name).filter(Boolean).join(', ') || 'No role'}</td>
            <td><span className={`status ${active ? '' : 'inactive-module-status'}`}>{active ? 'Active' : 'Inactive'}</span></td>
            <td className="access-row-actions"><button type="button" onClick={() => setProfile(user)}>Profile</button><button type="button" disabled={!canEdit} onClick={() => beginEdit(user)}>Edit</button><button type="button" disabled={!canConfigure} onClick={() => openOverrides(user)}>Permissions</button></td>
          </tr>;
        })}
      </tbody></table>{!visibleUsers.length && <div className="empty">No users match these filters.</div>}</div>
    </section>

    {editing && <div className="modal-backdrop"><form className="modal access-management-modal" onSubmit={saveUser}>
      <div className="modal-head"><h2>{editing.username ? 'Edit User' : 'Create User'}</h2><button type="button" onClick={() => setEditing(null)}>×</button></div>
      <div className="form-grid">
        <label>Username<input required value={form.username} disabled={!!editing.username} onChange={event => {
          setUsernameManuallyEdited(true);
          setForm(current => ({ ...current, username: event.target.value }));
        }} /></label>
        <label>Display name<input required value={form.employeeName} onChange={event => setForm(current => ({ ...current, employeeName: event.target.value }))} /></label>
        <label>Department<select value={form.department} onChange={event => setForm(current => ({ ...current, department: event.target.value }))}><option value="">No department</option>{departments.map(item => <option key={item.id} value={item.name}>{item.name}</option>)}</select></label>
        <label>Link employee profile<select value={form.employeeId} onChange={event => {
          const employee = employees.find(item => employeeKey(item) === event.target.value);
          setForm(current => ({
            ...current,
            employeeId: event.target.value,
            employeeName: employee?.fullName || current.employeeName,
            department: employee?.department || current.department,
            ...(!usernameManuallyEdited && !editing.username
              ? { username: employee ? usernameForEmployee(employee, users) : current.username }
              : {})
          }));
        }}><option value="">No linked employee</option>{employees.map(employee => <option key={employeeKey(employee)} value={employeeKey(employee)}>{employee.fullName || employee.name || employee.code}</option>)}</select></label>
        <label>Status<select value={form.status} onChange={event => setForm(current => ({ ...current, status: event.target.value }))}><option>Active</option><option>Inactive</option></select></label>
        <label>{editing.username ? 'Change password (optional)' : 'Initial password'}<input type="password" autoComplete="new-password" required={!editing.username} value={form.password} onChange={event => setForm(current => ({ ...current, password: event.target.value }))} /></label>
      </div>
      <fieldset><legend>Assigned roles</legend><RoleChoices roles={access.roles} selected={form.roleIds} onChange={roleIds => setForm(current => ({ ...current, roleIds }))} /></fieldset>
      <div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancel</button><button className="primary">Save User</button></div>
    </form></div>}

    {profile && (() => {
      const effective = getEffectivePermissions(profile.username);
      const granted = permissionModules.filter(module => permissionActions.some(action => effective[module.id]?.[action.id]));
      return <div className="modal-backdrop"><section className="modal access-management-modal">
        <div className="modal-head"><h2>User Profile</h2><button type="button" onClick={() => setProfile(null)}>×</button></div>
        <p><b>{profile.employeeName || profile.username}</b> · {profile.username}</p>
        <p>Department: {profile.department || 'Unassigned'} · Roles: {getUserRoleIds(profile, access).map(id => access.roles.find(role => role.id === id)?.name).filter(Boolean).join(', ') || 'None'}</p>
        <h3>Effective permissions</h3>
        <div className="access-effective-list">{granted.map(module => <div key={module.id}><b>{module.name}</b><span>{permissionActions.filter(action => effective[module.id]?.[action.id]).map(action => action.label).join(', ')}</span></div>)}</div>
        <div className="form-actions"><button type="button" onClick={() => setProfile(null)}>Close</button></div>
      </section></div>;
    })()}

    {overridesFor && <div className="modal-backdrop"><section className="modal access-management-modal access-override-modal">
      <div className="modal-head"><h2>Permission overrides: {overridesFor.employeeName || overridesFor.username}</h2><button type="button" onClick={() => setOverridesFor(null)}>×</button></div>
      <p>Choose “Use role / department” to inherit access, or explicitly allow or deny an action for this user.</p>
      <PermissionMatrix matrix={overrideDraft} onChange={setOverrideDraft} overrides label="Individual permission overrides" readOnly={!canConfigure} />
      <div className="form-actions"><button type="button" onClick={() => setOverridesFor(null)}>Cancel</button><button type="button" className="primary" disabled={!canConfigure} onClick={saveOverrides}>Save User Overrides</button></div>
    </section></div>}
  </div>;
}

export function RolesPermissionsPanel() {
  const { data, access, refresh } = useAccessData();
  const operator = getSession()?.username;
  const canManage = hasPermission(operator, 'settings-roles-permissions', 'manage')
    || hasPermission(operator, 'settings-roles-permissions', 'configure');
  const [selectedId, setSelectedId] = useState(() => getAccessControl().roles[0]?.id || '');
  const selectedRole = access.roles.find(role => role.id === selectedId) || access.roles[0];
  const [draft, setDraft] = useState(selectedRole?.permissions || createPermissionMatrix(false));
  const [roleName, setRoleName] = useState(selectedRole?.name || '');
  const [description, setDescription] = useState(selectedRole?.description || '');
  const [copyFrom, setCopyFrom] = useState('');
  const [newRoleName, setNewRoleName] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!selectedRole) return;
    setDraft(selectedRole.permissions);
    setRoleName(selectedRole.name);
    setDescription(selectedRole.description);
  }, [selectedId, selectedRole?.id, access]);

  const saveRole = () => {
    if (!canManage) { setMessage('You do not have permission to configure roles.'); return; }
    if (!selectedRole) return;
    const name = selectedRole.isBuiltIn ? selectedRole.name : roleName.trim();
    if (!name) { setMessage('Enter a role name.'); return; }
    if (access.roles.some(role => role.id !== selectedRole.id && role.name.toLowerCase() === name.toLowerCase())) {
      setMessage('A role with that name already exists.'); return;
    }
    const next = { ...access, roles: access.roles.map(role => role.id === selectedRole.id
      ? { ...role, name, description: description.trim(), permissions: normalizeAccessControl({ roles: [{ ...role, permissions: draft }] }, data).roles.find(item => item.id === role.id)?.permissions || draft }
      : role) };
    saveAccessControl(next);
    refresh();
    setMessage('Role permissions saved.');
    logActivity(`Role permissions updated: ${name}`, 'Roles & Permissions', 'Update');
  };

  const createRole = event => {
    event.preventDefault();
    if (!canManage) { setMessage('You do not have permission to create roles.'); return; }
    const name = newRoleName.trim();
    if (!name) { setMessage('Enter a role name.'); return; }
    if (access.roles.some(role => role.name.toLowerCase() === name.toLowerCase())) { setMessage('A role with that name already exists.'); return; }
    const role = { id: `role-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`, name, description: 'Custom role', isBuiltIn: false, permissions: createPermissionMatrix(false) };
    saveAccessControl({ ...access, roles: [...access.roles, role] });
    setNewRoleName('');
    setSelectedId(role.id);
    refresh();
    setMessage(`Role “${name}” created. Configure and save its permissions.`);
    logActivity(`Role created: ${name}`, 'Roles & Permissions', 'Create');
  };

  const resetRole = () => {
    if (!canManage) { setMessage('You do not have permission to configure roles.'); return; }
    const defaults = createDefaultAccessControl().roles.find(role => role.id === selectedRole.id);
    setDraft(defaults?.permissions || createPermissionMatrix(false));
    setMessage('Draft permissions reset. Save Permissions to apply them.');
  };

  const copyRole = () => {
    if (!canManage) { setMessage('You do not have permission to configure roles.'); return; }
    const source = access.roles.find(role => role.id === copyFrom);
    if (!source || !selectedRole) return;
    setDraft(JSON.parse(JSON.stringify(source.permissions)));
    setMessage(`Copied permissions from ${source.name}. Save Permissions to apply them.`);
  };

  const deleteRole = () => {
    if (!canManage) { setMessage('You do not have permission to configure roles.'); return; }
    if (!selectedRole || selectedRole.isBuiltIn) return;
    const assigned = (data.users || []).some(user => getUserRoleIds(user, access).includes(selectedRole.id))
      || access.departments.some(department => department.defaultRoleIds.includes(selectedRole.id));
    if (assigned) { setMessage('This role is assigned to a user or department and cannot be removed.'); return; }
    if (!window.confirm(`Delete the custom role “${selectedRole.name}”?`)) return;
    const next = access.roles.filter(role => role.id !== selectedRole.id);
    saveAccessControl({ ...access, roles: next });
    setSelectedId(next[0]?.id || '');
    refresh();
    setMessage('Custom role deleted.');
    logActivity(`Role deleted: ${selectedRole.name}`, 'Roles & Permissions', 'Delete');
  };

  const usersAssigned = useMemo(() => (data.users || []).filter(user => getUserRoleIds(user, access).includes(selectedId)).length, [data.users, access, selectedId]);
  return <div className="access-management">
    <section className="panel settings-section">
      <div className="panel-head"><div><h2>Roles and permissions</h2><p>Role permissions are independent checkbox grants. User overrides can explicitly allow or deny these grants. Frontend permissions are for demonstration until server authorization is implemented.</p></div></div>
      <form className="filter-bar access-create-role" onSubmit={createRole}><input aria-label="New role name" placeholder="Custom role name" value={newRoleName} onChange={event => setNewRoleName(event.target.value)} disabled={!canManage} /><button className="primary" disabled={!canManage}>Create Role</button></form>
      <div className="form-grid access-role-settings">
        <label>Select role<select value={selectedRole?.id || ''} onChange={event => setSelectedId(event.target.value)}>{access.roles.map(role => <option value={role.id} key={role.id}>{role.name}{role.isBuiltIn ? ' (default)' : ''}</option>)}</select></label>
        <label>Role name<input value={roleName} disabled={!canManage || selectedRole?.isBuiltIn} onChange={event => setRoleName(event.target.value)} /></label>
        <label>Description<input value={description} disabled={!canManage} onChange={event => setDescription(event.target.value)} /></label>
        <div><b>Assigned users</b><p>{usersAssigned}</p></div>
      </div>
      <div className="access-matrix-tools">
        <label>Copy from another role<select value={copyFrom} onChange={event => setCopyFrom(event.target.value)}><option value="">Select role</option>{access.roles.filter(role => role.id !== selectedId).map(role => <option value={role.id} key={role.id}>{role.name}</option>)}</select></label>
        <button type="button" onClick={copyRole} disabled={!canManage || !copyFrom}>Copy Permissions</button>
        <button type="button" onClick={resetRole} disabled={!canManage}>Reset Permissions</button>
        <button type="button" className="primary" onClick={saveRole} disabled={!canManage}>Save Permissions</button>
        {selectedRole && !selectedRole.isBuiltIn && <button type="button" className="danger" onClick={deleteRole} disabled={!canManage}>Delete Role</button>}
      </div>
      {message && <div className="success-banner" role="status">{message}</div>}
      {selectedRole && <PermissionMatrix matrix={draft} onChange={setDraft} label={`${selectedRole.name} permissions`} readOnly={!canManage} />}
    </section>
  </div>;
}

export function DepartmentManagementPanel() {
  const { data, access, refresh } = useAccessData();
  const operator = getSession()?.username;
  const canCreate = hasPermission(operator, 'settings-department-management', 'create');
  const canEdit = hasPermission(operator, 'settings-department-management', 'edit');
  const canManage = hasPermission(operator, 'settings-department-management', 'manage');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');
  const employees = data.employees || [];
  const visibleDepartments = access.departments.filter(department => {
    const matchesText = !search || department.name.toLowerCase().includes(search.toLowerCase());
    const active = department.isActive;
    return matchesText && (!statusFilter || (statusFilter === 'Active' ? active : !active));
  });
  const openDepartment = department => {
    setEditing(department || {});
    setDraft(department ? {
      ...department,
      employeeIds: [...new Set([
        ...department.employeeIds,
        ...employees.filter(employee => employee.department === department.name).map(employeeKey)
      ])],
      defaultRoleIds: [...department.defaultRoleIds],
      recommendedPermissions: JSON.parse(JSON.stringify(department.recommendedPermissions))
    } : {
      id: '', name: '', isActive: true, managerEmployeeId: '', employeeIds: [],
      defaultRoleIds: [], restrictToRecommended: false, recommendedPermissions: createPermissionMatrix(false)
    });
  };

  const toggleId = (id, values, setter) => setter(values.includes(id) ? values.filter(value => value !== id) : [...values, id]);
  const saveDepartment = event => {
    event.preventDefault();
    if (editing.name ? !canEdit : !canCreate) { setMessageType('error'); setMessage('You do not have permission to change departments.'); return; }
    const name = draft.name.trim();
    if (!name) { setMessageType('error'); setMessage('Enter a department name.'); return; }
    if (access.departments.some(item => item.name.toLowerCase() === name.toLowerCase() && item.id !== editing.id)) {
      setMessageType('error'); setMessage('A department with that name already exists.'); return;
    }
    const previousName = editing.name || '';
    const department = {
      ...draft,
      id: editing.id || `department-${Date.now()}`,
      name,
      employeeIds: [...new Set([...draft.employeeIds, ...(draft.managerEmployeeId ? [draft.managerEmployeeId] : [])])]
    };
    const latest = getData();
    const names = getDepartments(latest.settings);
    latest.settings = { ...(latest.settings || {}), departments: previousName
      ? names.map(item => item === previousName ? name : item)
      : [...names, name] };
    const previousEmployeeIds = editing.employeeIds || [];
    latest.employees = (latest.employees || []).map(employee => {
      const id = employeeKey(employee);
      if (department.employeeIds.includes(id)) return { ...employee, department: name };
      if (previousEmployeeIds.includes(id) && employee.department === previousName) return { ...employee, department: '' };
      return previousName && employee.department === previousName ? { ...employee, department: name } : employee;
    });
    latest.users = (latest.users || []).map(user => {
      const linked = latest.employees.find(employee => employee.username && usernameKey(employee.username) === usernameKey(user.username));
      if (linked) return { ...user, department: linked.department || name };
      return previousName && user.department === previousName ? { ...user, department: name } : user;
    });
    const currentAccess = getAccessControl(latest);
    currentAccess.departments = currentAccess.departments.filter(item => item.name !== previousName && item.name !== name);
    currentAccess.departments.push(department);
    latest.accessControl = normalizeAccessControl(currentAccess, latest);
    saveData(latest);
    saveAccessControl(latest.accessControl);
    refresh();
    setEditing(null);
    setDraft(null);
    setMessageType('success');
    setMessage(`Department ${previousName ? 'updated' : 'created'} successfully.`);
    logActivity(`Department ${previousName ? 'updated' : 'created'}: ${name}`, 'Department Management', previousName ? 'Update' : 'Create');
  };

  const deactivate = department => {
    if (!canManage) { setMessageType('error'); setMessage('You do not have permission to change department status.'); return; }
    const latest = getAccessControl();
    const updated = { ...latest, departments: latest.departments.map(item => item.id === department.id ? { ...item, isActive: !item.isActive } : item) };
    saveAccessControl(updated);
    refresh();
    setMessage(`${department.name} ${department.isActive ? 'deactivated' : 'activated'}. Existing assignments were preserved.`);
    logActivity(`Department ${department.isActive ? 'deactivated' : 'activated'}: ${department.name}`, 'Department Management', department.isActive ? 'Deactivate' : 'Activate');
  };

  return <div className="access-management">
    <section className="panel settings-section">
      <div className="panel-head"><div><h2>Departments</h2><p>Manage department managers, employee assignments, default roles, and recommended access. Frontend permissions are for demonstration until server authorization is implemented.</p></div><button className="primary" type="button" disabled={!canCreate} onClick={() => openDepartment(null)}>Add Department</button></div>
      <div className="filter-bar access-filters"><input aria-label="Search departments" placeholder="Search departments..." value={search} onChange={event => setSearch(event.target.value)} /><select aria-label="Filter departments by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">All statuses</option><option>Active</option><option>Inactive</option></select></div>
      {message && <div className={`${messageType}-banner`} role="status">{message}</div>}
      <div className="table-wrap"><table><thead><tr><th>Department</th><th>Manager</th><th>Employees</th><th>Default roles</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {visibleDepartments.map(department => {
          const manager = employees.find(employee => employeeKey(employee) === department.managerEmployeeId);
          const assignedEmployees = employees.filter(employee => employee.department === department.name || department.employeeIds.includes(employeeKey(employee)));
          return <tr key={department.id}>
            <td><b>{department.name}</b></td><td>{manager?.fullName || 'Not assigned'}</td>
            <td><details><summary>{assignedEmployees.length} employees</summary><ul>{assignedEmployees.map(employee => <li key={employeeKey(employee)}>{employee.fullName || employee.name}</li>)}</ul></details></td>
            <td>{department.defaultRoleIds.map(id => access.roles.find(role => role.id === id)?.name).filter(Boolean).join(', ') || 'None'}</td>
            <td>{department.isActive ? 'Active' : 'Inactive'}</td>
            <td className="access-row-actions"><button type="button" onClick={() => openDepartment(department)}>Edit / View</button><button type="button" disabled={!canManage} onClick={() => deactivate(department)}>{department.isActive ? 'Deactivate' : 'Activate'}</button></td>
          </tr>;
        })}
      </tbody></table>{!visibleDepartments.length && <div className="empty">No departments match these filters.</div>}</div>
    </section>

    {editing && draft && <div className="modal-backdrop"><form className="modal access-management-modal" onSubmit={saveDepartment}>
      <div className="modal-head"><h2>{editing.name ? 'Department Details' : 'Create Department'}</h2><button type="button" onClick={() => { setEditing(null); setDraft(null); }}>×</button></div>
      <div className="form-grid">
        <label>Department name<input required value={draft.name} onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} /></label>
        <label>Status<select value={draft.isActive ? 'Active' : 'Inactive'} onChange={event => setDraft(current => ({ ...current, isActive: event.target.value === 'Active' }))}><option>Active</option><option>Inactive</option></select></label>
        <label>Department manager<select value={draft.managerEmployeeId} onChange={event => setDraft(current => ({
          ...current,
          managerEmployeeId: event.target.value,
          employeeIds: event.target.value && !current.employeeIds.includes(event.target.value)
            ? [...current.employeeIds, event.target.value]
            : current.employeeIds
        }))}><option value="">No manager</option>{employees.map(employee => <option key={employeeKey(employee)} value={employeeKey(employee)}>{employee.fullName || employee.name}</option>)}</select></label>
      </div>
      <fieldset><legend>Assign employees</legend><div className="access-role-choices">{employees.map(employee => {
        const id = employeeKey(employee);
        return <label key={id}><input type="checkbox" checked={draft.employeeIds.includes(id)} onChange={() => toggleId(id, draft.employeeIds, employeeIds => setDraft(current => ({ ...current, employeeIds })))} />{employee.fullName || employee.name}</label>;
      })}</div></fieldset>
      <fieldset><legend>Default roles</legend><RoleChoices roles={access.roles} selected={draft.defaultRoleIds} onChange={defaultRoleIds => setDraft(current => ({ ...current, defaultRoleIds }))} /></fieldset>
      <label className="access-inline-check"><input type="checkbox" checked={draft.restrictToRecommended} onChange={event => setDraft(current => ({ ...current, restrictToRecommended: event.target.checked }))} />Restrict department access to checked recommended permissions</label>
      <p className="settings-help">When restriction is enabled, recommended permissions limit role grants. User-level overrides may explicitly allow or deny access.</p>
      <details className="access-department-recommendations"><summary>Recommended department permission matrix</summary>
        <PermissionMatrix matrix={draft.recommendedPermissions} onChange={recommendedPermissions => setDraft(current => ({ ...current, recommendedPermissions }))} label="Recommended department permissions" readOnly={!canManage} />
      </details>
      <div className="form-actions"><button type="button" onClick={() => { setEditing(null); setDraft(null); }}>Cancel</button><button className="primary" disabled={editing.name ? !canEdit : !canCreate}>Save Department</button></div>
    </form></div>}
  </div>;
}
