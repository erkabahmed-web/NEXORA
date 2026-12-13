import React, { lazy, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity, Bell, Building2, CreditCard, Database, FileText, Settings2, ShieldCheck, UsersRound
} from 'lucide-react';
import {
  getData, getPasswordPolicy, getSession, hasPermission, logActivity, saveData
} from '../services/storage';

const ActivityLog = lazy(() => import('./ActivityLog'));
const CompanyPreferences = lazy(() => import('./CompanyPreferences'));
const BackupPanel = lazy(() => import('./GenericModule').then(module => ({ default: module.BackupPanel })));
const DepartmentManagementPanel = lazy(() => import('./AccessManagement').then(module => ({ default: module.DepartmentManagementPanel })));
const RolesPermissionsPanel = lazy(() => import('./AccessManagement').then(module => ({ default: module.RolesPermissionsPanel })));
const UserManagementPanel = lazy(() => import('./AccessManagement').then(module => ({ default: module.UserManagementPanel })));

const sections = [
  { key: 'general-settings', title: 'General Settings', description: 'Update organization details and contact information.', icon: Building2 },
  { key: 'security-user-management', title: 'Security & User Management', description: 'Review accounts and configure password requirements.', icon: ShieldCheck },
  { key: 'roles-permissions', title: 'Roles & Permissions', description: 'Review user roles and module workflow permissions.', icon: UsersRound },
  { key: 'department-management', title: 'Department Management', description: 'Manage departments and employee assignments.', icon: Building2 },
  { key: 'system-licence-subscription', title: 'System Licence & Subscription', description: 'Check the local installation licence status.', icon: CreditCard },
  { key: 'company-preferences', title: 'Company Preferences', description: 'Set shared company display preferences.', icon: Settings2 },
  { key: 'notification-settings', title: 'Notification Settings', description: 'Choose which operational alerts NEXORA generates.', icon: Bell },
  { key: 'backup-restore', title: 'Backup & Restore', description: 'Export or restore application data.', icon: Database },
  { key: 'audit-logs', title: 'Audit Logs', description: 'Search and export recorded user activity.', icon: Activity },
  { key: 'system-information', title: 'System Information', description: 'View application and local storage details.', icon: FileText }
];

function persistSettings(patch) {
  const data = getData();
  data.settings = { ...(data.settings || {}), ...patch };
  saveData(data);
}

function SettingsPageHeading({ title }) {
  return <div className="page-heading"><div><p>System Settings</p><h1>{title}</h1></div><Link className="settings-back-link" to="/settings">All System Settings</Link></div>;
}

export default function SystemSettings() {
  const { section } = useParams();
  const session = getSession();
  const permissionModule = section ? `settings-${section}` : 'settings';

  if (!hasPermission(session?.username, permissionModule, 'view')) {
    return <div><SettingsPageHeading title="System Settings" /><section className="panel"><div className="error-banner" role="alert">You do not have View permission for this settings section.</div></section></div>;
  }

  if (!section) {
    return <div className="settings-page">
      <div className="page-heading"><div><p>Configuration</p><h1>System Settings</h1><span>Manage organization, user, and application settings.</span></div></div>
      <div className="system-settings-grid">
        {sections.filter(({ key }) => hasPermission(session?.username, `settings-${key}`, 'view')).map(({ key, title, description, icon: Icon }) => <Link className="system-settings-card" to={`/settings/${key}`} key={key}>
          <span className="system-settings-card-icon"><Icon aria-hidden="true" /></span>
          <span><b>{title}</b><small>{description}</small></span>
        </Link>)}
      </div>
    </div>;
  }

  const selected = sections.find(item => item.key === section);
  if (!selected) return <div><SettingsPageHeading title="System Settings" /><section className="panel"><div className="empty">Settings section not found.</div></section></div>;

  const content = {
    'general-settings': <GeneralSettings />,
    'security-user-management': <SecurityUserManagement />,
    'roles-permissions': <RolesPermissions />,
    'department-management': <DepartmentManagement />,
    'system-licence-subscription': <LicenceSubscription />,
    'company-preferences': <CompanyPreferences />,
    'notification-settings': <NotificationSettings />,
    'backup-restore': <BackupPanel moduleId="settings-backup-restore" />,
    'audit-logs': <ActivityLog title="Audit Logs" moduleId="settings-audit-logs" />,
    'system-information': <SystemInformation />
  }[section];

  if (section === 'backup-restore' || section === 'audit-logs' || section === 'company-preferences') return content;
  return <div className="settings-page"><SettingsPageHeading title={selected.title} />{content}</div>;
}

function GeneralSettings() {
  const [company, setCompany] = useState(() => ({ ...getData().company }));
  const [message, setMessage] = useState('');
  const canEdit = hasPermission(getSession()?.username, 'settings-general-settings', 'edit');
  const save = event => {
    event.preventDefault();
    if (!canEdit) { setMessage('You do not have Edit permission for General Settings.'); return; }
    if (!company.name?.trim()) { setMessage('Company / Organization Name is required.'); return; }
    const data = getData();
    saveData({ ...data, company: { ...company, name: company.name.trim(), branch: company.branch.trim() } });
    logActivity('Company profile updated', 'System Settings', 'Update');
    setMessage('Company profile saved.');
  };
  return <section className="panel settings-section">
    <div className="panel-head"><div><h2>Company profile</h2><p>Organization details shown throughout NEXORA.</p></div></div>
    <form className="form-grid" onSubmit={save}>
      <label>Company / Organization Name<input required value={company.name || ''} onChange={event => setCompany({ ...company, name: event.target.value })} /></label>
      <label>Business Branch<input value={company.branch || ''} onChange={event => setCompany({ ...company, branch: event.target.value })} /></label>
      <label>Phone<input type="tel" value={company.phone || ''} onChange={event => setCompany({ ...company, phone: event.target.value })} /></label>
      <label>Email<input type="email" value={company.email || ''} onChange={event => setCompany({ ...company, email: event.target.value })} /></label>
      <label>Website<input type="url" value={company.website || ''} onChange={event => setCompany({ ...company, website: event.target.value })} /></label>
      <label>Tax Identification Number<input value={company.taxId || ''} onChange={event => setCompany({ ...company, taxId: event.target.value })} /></label>
      <label className="settings-wide-field">Address<textarea value={company.address || ''} onChange={event => setCompany({ ...company, address: event.target.value })} /></label>
      {message && <div className={message.includes('saved') ? 'success-banner' : 'error-banner'} role="status">{message}</div>}
      <div className="form-actions"><button className="primary" disabled={!canEdit}>Save General Settings</button></div>
    </form>
  </section>;
}

function SecurityUserManagement() {
  const data = getData();
  const [policy, setPolicy] = useState(() => getPasswordPolicy(data.settings));
  const [message, setMessage] = useState('');
  const canEditPolicy = hasPermission(getSession()?.username, 'settings-security-user-management', 'edit');
  const save = event => {
    event.preventDefault();
    if (!canEditPolicy) { setMessage('You do not have Edit permission for the password policy.'); return; }
    const normalized = getPasswordPolicy({ passwordPolicy: policy });
    persistSettings({ passwordPolicy: normalized });
    setPolicy(normalized);
    logActivity('Password policy updated', 'System Settings', 'Update');
    setMessage('Password policy saved. Existing passwords are checked when users change them.');
  };
  return <div className="settings-section-stack">
    <UserManagementPanel />
    <section className="panel settings-section">
      <div className="panel-head"><div><h2>Password policy</h2><p>These requirements apply when a new account is created or a password is changed.</p></div></div>
      <form className="form-grid" onSubmit={save}>
        <label>Minimum password length<input type="number" min="8" max="64" value={policy.minLength} onChange={event => setPolicy({ ...policy, minLength: event.target.value })} /></label>
        <div className="settings-checkboxes settings-checkboxes-column">
          {[['requireUppercase', 'Require an uppercase letter'], ['requireNumber', 'Require a number'], ['requireSymbol', 'Require a symbol']].map(([key, label]) => <label key={key}><input type="checkbox" checked={!!policy[key]} onChange={event => setPolicy({ ...policy, [key]: event.target.checked })} />{label}</label>)}
        </div>
        {message && <div className="success-banner" role="status">{message}</div>}
        <div className="form-actions"><button className="primary" disabled={!canEditPolicy}>Save Password Policy</button></div>
      </form>
      <p className="settings-help">For your own account, use the <Link to="/security">Change Password</Link> screen.</p>
    </section>
  </div>;
}

function RolesPermissions() {
  return <RolesPermissionsPanel />;
}

function DepartmentManagement() {
  return <DepartmentManagementPanel />;
}

function LicenceSubscription() {
  return <section className="panel settings-section">
    <div className="panel-head"><div><h2>System licence</h2><p>Licence status for this NEXORA installation.</p></div></div>
    <div className="system-license-status"><span className="status">Local demonstration instance</span><p>Online licence validation and subscription management are not connected in this installation. No licence or subscription data was changed.</p></div>
  </section>;
}

function NotificationSettings() {
  const settings = getData().settings || {};
  const [preferences, setPreferences] = useState({
    lowStock: settings.notificationSettings?.lowStock !== false,
    expiry: settings.notificationSettings?.expiry !== false,
    pendingTasks: settings.notificationSettings?.pendingTasks !== false
  });
  const [message, setMessage] = useState('');
  const canEdit = hasPermission(getSession()?.username, 'settings-notification-settings', 'edit');
  const save = event => {
    event.preventDefault();
    if (!canEdit) { setMessage('You do not have Edit permission for Notification Settings.'); return; }
    persistSettings({ notificationSettings: preferences });
    logActivity('Notification settings updated', 'System Settings', 'Update');
    setMessage('Notification settings saved.');
  };
  return <section className="panel settings-section">
    <div className="panel-head"><div><h2>Operational alerts</h2><p>Choose which alerts are included when application notifications refresh.</p></div></div>
    <form onSubmit={save}>
      <div className="settings-checkboxes settings-checkboxes-column">
        {[['lowStock', 'Minimum stock alerts'], ['expiry', 'Item expiry alerts'], ['pendingTasks', 'Pending task alerts']].map(([key, label]) => <label key={key}><input type="checkbox" checked={preferences[key]} onChange={event => setPreferences({ ...preferences, [key]: event.target.checked })} />{label}</label>)}
      </div>
      {message && <div className="success-banner" role="status">{message}</div>}
      <div className="form-actions"><button className="primary" disabled={!canEdit}>Save Notification Settings</button></div>
    </form>
  </section>;
}

function SystemInformation() {
  const data = getData();
  const storageBytes = new Blob([localStorage.getItem('nexora_data') || '']).size;
  return <section className="panel settings-section">
    <div className="panel-head"><div><h2>System information</h2><p>Information about this local NEXORA session.</p></div></div>
    <dl className="system-information-list">
      <div><dt>Application</dt><dd>NEXORA</dd></div>
      <div><dt>Version</dt><dd>1.0.0</dd></div>
      <div><dt>Environment</dt><dd>Browser-based local application</dd></div>
      <div><dt>Company</dt><dd>{data.company?.name || 'Not configured'}</dd></div>
      <div><dt>Browser language</dt><dd>{navigator.language || 'Unknown'}</dd></div>
      <div><dt>Local application data</dt><dd>{(storageBytes / 1024).toFixed(1)} KB</dd></div>
    </dl>
  </section>;
}
