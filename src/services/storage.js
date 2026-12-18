export const STORAGE_KEY = 'nexora_data';
export const COMPANIES_KEY = 'nexora_companies';
export const SUPER_ADMIN_CREDENTIALS_KEY = 'nexora_super_admin';
export const COMPANY_PREFERENCES_EVENT = 'nexora:company-preferences-updated';
export const ACCESS_CONTROL_EVENT = 'nexora:access-control-updated';

const IDB_DATABASE = 'nexora-large-data';
const IDB_STORE = 'blobs';
const IDB_PREFIX = 'nexora-idb://';
const lastSavedValues = new Map();
const resolvedDataCache = new Map();

function safeJsonStringify(value) {
  try {
    const json = JSON.stringify(value);
    return typeof json === 'string' ? json : null;
  } catch {
    return null;
  }
}

function safeParseJson(value, fallback = null) {
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeLocalStorageGet(key) {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function stableStorageValue(value) {
  const json = safeJsonStringify(value);
  if (!json) return '';
  let hash = 2166136261;
  for (let index = 0; index < json.length; index += 1) {
    hash ^= json.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${json.length}:${hash >>> 0}`;
}

function safeLocalStorageSet(key, value) {
  if (!value || typeof localStorage === 'undefined') {
    return { ok: false, reason: 'Storage is unavailable.' };
  }
  if (lastSavedValues.has(key) && lastSavedValues.get(key) === value) {
    return { ok: true, unchanged: true };
  }
  try {
    localStorage.setItem(key, value);
    lastSavedValues.set(key, value);
    return { ok: true, unchanged: false };
  } catch (error) {
    return {
      ok: false,
      unchanged: false,
      reason: error?.name === 'QuotaExceededError'
        ? 'Browser storage quota exceeded. Existing saved data was preserved.'
        : 'Browser storage write failed. Existing saved data was preserved.',
      error
    };
  }
}

function openBlobDatabase() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    const request = indexedDB.open(IDB_DATABASE, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(IDB_STORE)) database.createObjectStore(IDB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function putBlob(id, dataUrl) {
  const database = await openBlobDatabase();
  if (!database) return false;
  try {
    const blob = await (await fetch(dataUrl)).blob();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(IDB_STORE, 'readwrite');
      transaction.objectStore(IDB_STORE).put(blob, id);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    database.close();
    return true;
  } catch {
    database.close();
    return false;
  }
}

async function getBlob(id) {
  const database = await openBlobDatabase();
  if (!database) return null;
  try {
    const blob = await new Promise((resolve, reject) => {
      const transaction = database.transaction(IDB_STORE, 'readonly');
      const request = transaction.objectStore(IDB_STORE).get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
    database.close();
    if (!blob) return null;
    return await new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    database.close();
    return null;
  }
}

function blobReferenceId(dataUrl) {
  let hash = 2166136261;
  for (let index = 0; index < dataUrl.length; index += 1) {
    hash ^= dataUrl.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `nexora-${(hash >>> 0).toString(16)}-${dataUrl.length}`;
}

async function prepareStoredValue(value) {
  if (typeof value === 'string') {
    if (value.startsWith(IDB_PREFIX)) return value;
    if (/^data:(image|application\/pdf|application\/octet-stream)/i.test(value)) {
      const id = blobReferenceId(value);
      if (await putBlob(id, value)) return `${IDB_PREFIX}${id}`;
    }
    return value;
  }
  if (Array.isArray(value)) {
    const prepared = [];
    for (const item of value) prepared.push(await prepareStoredValue(item));
    return prepared;
  }
  if (value && typeof value === 'object') {
    const prepared = {};
    for (const [key, item] of Object.entries(value)) prepared[key] = await prepareStoredValue(item);
    return prepared;
  }
  return value;
}

async function resolveStoredValue(value) {
  if (typeof value === 'string' && value.startsWith(IDB_PREFIX)) {
    return await getBlob(value.slice(IDB_PREFIX.length)) || value;
  }
  if (Array.isArray(value)) {
    const resolved = [];
    for (const item of value) resolved.push(await resolveStoredValue(item));
    return resolved;
  }
  if (value && typeof value === 'object') {
    const resolved = {};
    for (const [key, item] of Object.entries(value)) resolved[key] = await resolveStoredValue(item);
    return resolved;
  }
  return value;
}

export const companyPreferenceModules = {
  tradeElements: [
    { id: 'item', name: 'Item', category: 'Trade Elements', description: 'Manage inventory items, stock thresholds, and item details.' },
    { id: 'product', name: 'Product', category: 'Trade Elements', description: 'Manage products available for sale.' },
    { id: 'service', name: 'Service', category: 'Trade Elements', description: 'Manage services offered to customers.' }
  ],
  businessEntities: [
    { id: 'customer', name: 'Customer', category: 'Business Entities', description: 'Manage customer records and contact information.' },
    { id: 'supplier', name: 'Supplier', category: 'Business Entities', description: 'Manage supplier records and contact information.' }
  ],
  salesOperations: [
    { id: 'cash-sales', name: 'Cash Sales', category: 'Sales Operations', description: 'Record and manage cash sales.' },
    { id: 'credit-sales', name: 'Credit Sales', category: 'Sales Operations', description: 'Record and manage credit sales.' },
    { id: 'sales-adjustment', name: 'Sales Adjustment', category: 'Sales Operations', description: 'Manage adjustments to sales.' },
    { id: 'sales-return', name: 'Sales Return', category: 'Sales Operations', description: 'Manage returned sales.' }
  ],
  inventoryOperations: [
    { id: 'purchase-order', name: 'Purchase Order', category: 'Inventory Operations', description: 'Create and manage supplier purchase orders.' },
    { id: 'goods-receiving', name: 'Goods Receiving', category: 'Inventory Operations', description: 'Record incoming goods and receipts.' },
    { id: 'store-request', name: 'Store Request', category: 'Inventory Operations', description: 'Manage requests for items from a store.' },
    { id: 'store-issue', name: 'Store Issue', category: 'Inventory Operations', description: 'Manage items issued from a store.' },
    { id: 'store-transfer', name: 'Store Transfer', category: 'Inventory Operations', description: 'Transfer stock between stores.' },
    { id: 'store-return', name: 'Store Return', category: 'Inventory Operations', description: 'Manage returns to a store.' },
    { id: 'stock-adjustment', name: 'Stock Adjustment', category: 'Inventory Operations', description: 'Record stock count adjustments.' },
    { id: 'item-consumption', name: 'Item Consumption', category: 'Inventory Operations', description: 'Record items consumed by departments.' }
  ]
};

export const permissionActions = [
  { id: 'view', label: 'View' },
  { id: 'create', label: 'Create' },
  { id: 'edit', label: 'Edit' },
  { id: 'delete', label: 'Delete' },
  { id: 'approve', label: 'Approve' },
  { id: 'reject', label: 'Reject' },
  { id: 'print', label: 'Print' },
  { id: 'export', label: 'Export' },
  { id: 'manage', label: 'Manage' },
  { id: 'configure', label: 'Configure' }
];

export const accessControlCategories = [
  { id: 'system-settings', title: 'System Settings', modules: [
    ['dashboard', 'Dashboard'], ['calendar', 'Calendar'], ['security', 'Account Security'],
    ['activity-log', 'Activity Log'], ['settings', 'System Settings'],
    ['settings-general-settings', 'General Settings'], ['settings-security-user-management', 'Security & User Management'],
    ['settings-roles-permissions', 'Roles & Permissions'], ['settings-department-management', 'Department Management'],
    ['settings-system-licence-subscription', 'System Licence & Subscription'],
    ['settings-company-preferences', 'Company Preferences'], ['settings-notification-settings', 'Notification Settings'],
    ['settings-backup-restore', 'Backup & Restore'], ['settings-audit-logs', 'Audit Logs'],
    ['settings-system-information', 'System Information'], ['messages', 'Messages'], ['notifications', 'Notifications'],
    ['backup', 'Backup & Restore']
  ]},
  { id: 'business-libraries', title: 'Business Libraries', modules: [
    ['employee', 'Employee Management'], ['misc-accounting-period', 'Accounting Period'], ['misc-cart', 'Cart'],
    ['misc-countries-languages', 'Countries and Languages'], ['misc-currency', 'Currency'],
    ['misc-voucher', 'Voucher'], ['misc-activity', 'Activity'], ['misc-payment-methods', 'Payment Methods'],
    ['misc-inquiry-gender', 'Gender'], ['misc-inquiry-employee-identification', 'Employee Identification'],
    ['misc-inquiry-personal-identification-type', 'Personal Identification Type'], ['misc-inquiry-religion', 'Religion'],
    ['misc-inquiry-business-type', 'Business Type'], ['misc-inquiry-organization-identification-type', 'Organization Identification Type'],
    ['misc-inquiry-organization-unit-type', 'Organization Unit Type'], ['misc-store', 'Store'],
    ['misc-unit-of-measurement', 'Unit of Measurement'], ['opening-balance', 'Opening Balance']
  ]},
  { id: 'trade-elements', title: 'Trade Elements', modules: [
    ['item', 'Item'], ['product', 'Product'], ['service', 'Service']
  ]},
  { id: 'business-entities', title: 'Business Entities', modules: [
    ['customer', 'Customer'], ['supplier', 'Supplier']
  ]},
  { id: 'business-operations', title: 'Business Operations', modules: [
    ['sales-vouchers', 'Prepare Vouchers']
  ]},
  { id: 'sales', title: 'Sales', modules: [
    ['sales-vouchers', 'Sales Vouchers'], ['cash-sales', 'Cash Sales'], ['credit-sales', 'Credit Sales'],
    ['sales-adjustment', 'Sales Adjustment'], ['sales-return', 'Sales Return']
  ]},
  { id: 'inventory-operations', title: 'Inventory Operations', modules: [
    ['purchase-order', 'Purchase Order'], ['goods-receiving', 'Goods Receiving'],
    ['store-request', 'Store Request'], ['store-issue', 'Store Issue'], ['store-transfer', 'Store Transfer'],
    ['store-return', 'Store Return'], ['stock-adjustment', 'Stock Adjustment'], ['item-consumption', 'Item Consumption']
  ]},
  { id: 'reports', title: 'Reports', modules: [
    ['report-executive-dashboard', 'Executive Dashboard'],
    ['report-consolidated-business-performance', 'Consolidated Business Performance Report'],
    ['report-sales-performance', 'Sales Performance Report'],
    ['report-sales-transactions', 'Sales Transaction Report'],
    ['report-sales-receivables', 'Customer Receivables & Collections Report'],
    ['report-purchase-performance', 'Purchase Performance Report'],
    ['report-purchase-transactions', 'Purchase Transaction Report'],
    ['report-supplier-payables', 'Supplier Payables & Payments Report'],
    ['report-stock-position', 'Stock Position Report'],
    ['report-stock-movement', 'Stock Movement Report'],
    ['report-inventory-valuation', 'Inventory Valuation Report'],
    ['report-stock-control', 'Stock Control Report'],
    ['report-cash-bank', 'Cash & Bank Report'],
    ['report-income-expense', 'Income & Expense Report'],
    ['report-profit-loss', 'Profit & Loss Statement'],
    ['report-balance-sheet', 'Balance Sheet'],
    ['report-customer-statement', 'Customer Account Statement'],
    ['report-supplier-statement', 'Supplier Account Statement']
  ]}
];

export const permissionModules = accessControlCategories.flatMap(category =>
  category.modules.map(([id, name]) => ({ id, name, category: category.title }))
).filter((module, index, list) => list.findIndex(entry => entry.id === module.id) === index);

export const defaultRoleNames = [
  'Super Administrator', 'System Administrator', 'General Manager', 'Finance Manager', 'Accountant',
  'Sales Manager', 'Sales Officer', 'Inventory Manager', 'Inventory Officer', 'HR Manager', 'Auditor', 'Custom Role'
];

export function createPermissionMatrix(allowed = false) {
  return Object.fromEntries(permissionModules.map(module => [
    module.id,
    Object.fromEntries(permissionActions.map(action => [action.id, allowed]))
  ]));
}

function roleIdForName(name) {
  return `role-${String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function normalizePermissionMatrix(matrix, fallback = false) {
  const saved = matrix && typeof matrix === 'object' ? matrix : {};
  return Object.fromEntries(permissionModules.map(module => [
    module.id,
    Object.fromEntries(permissionActions.map(action => [
      action.id,
      typeof saved[module.id]?.[action.id] === 'boolean' ? saved[module.id][action.id] : fallback
    ]))
  ]));
}

function defaultRolePermissions(name) {
  const matrix = createPermissionMatrix(false);
  const modules = new Set(permissionModules.map(module => module.id));
  const groups = {
    'General Manager': ['dashboard', 'calendar', 'activity-log', 'item', 'product', 'service', 'employee', 'customer', 'supplier', 'sales-vouchers', 'cash-sales', 'credit-sales', 'sales-adjustment', 'sales-return', 'purchase-order', 'goods-receiving', 'store-request', 'store-issue', 'store-transfer', 'store-return', 'stock-adjustment', 'item-consumption', 'report-sales-performance', 'report-sales-transactions', 'report-sales-receivables', 'report-inventory', 'report-purchase', 'report-financial', 'report-customer', 'report-supplier', 'report-employee', 'report-business', 'report-stock-transactions', 'report-stocks'],
    'Finance Manager': ['dashboard', 'calendar', 'activity-log', 'customer', 'supplier', 'sales-vouchers', 'cash-sales', 'credit-sales', 'sales-adjustment', 'sales-return', 'purchase-order', 'report-sales-performance', 'report-sales-transactions', 'report-sales-receivables', 'report-purchase', 'report-financial', 'report-customer', 'report-supplier', 'report-business'],
    Accountant: ['dashboard', 'calendar', 'customer', 'supplier', 'sales-vouchers', 'cash-sales', 'credit-sales', 'sales-adjustment', 'sales-return', 'purchase-order', 'report-sales-performance', 'report-sales-transactions', 'report-sales-receivables', 'report-purchase', 'report-financial', 'report-customer', 'report-supplier'],
    'Sales Manager': ['dashboard', 'calendar', 'item', 'product', 'service', 'customer', 'sales-vouchers', 'cash-sales', 'credit-sales', 'sales-adjustment', 'sales-return', 'report-sales-performance', 'report-sales-transactions', 'report-sales-receivables', 'report-customer', 'report-business'],
    'Sales Officer': ['dashboard', 'customer', 'item', 'product', 'service', 'sales-vouchers', 'cash-sales', 'credit-sales'],
    'Inventory Manager': ['dashboard', 'calendar', 'item', 'product', 'supplier', 'misc-store', 'purchase-order', 'goods-receiving', 'store-request', 'store-issue', 'store-transfer', 'store-return', 'stock-adjustment', 'item-consumption', 'report-inventory', 'report-purchase', 'report-supplier', 'report-stock-transactions', 'report-stocks'],
    'Inventory Officer': ['dashboard', 'item', 'product', 'purchase-order', 'goods-receiving', 'store-request', 'store-issue', 'store-transfer', 'store-return', 'item-consumption'],
    'HR Manager': ['dashboard', 'calendar', 'employee', 'settings-security-user-management', 'settings-department-management', 'report-employee'],
    Auditor: ['dashboard', 'activity-log', 'settings-audit-logs', 'report-sales-performance', 'report-sales-transactions', 'report-sales-receivables', 'report-inventory', 'report-purchase', 'report-financial', 'report-customer', 'report-supplier', 'report-employee', 'report-business', 'report-stock-transactions', 'report-stocks', 'cash-sales', 'credit-sales', 'sales-adjustment', 'sales-return', 'purchase-order', 'goods-receiving', 'store-request', 'store-issue', 'store-transfer', 'store-return', 'stock-adjustment', 'item-consumption']
  };
  if (name === 'Super Administrator' || name === 'System Administrator') return createPermissionMatrix(true);
  const allowedModules = groups[name] || [];
  const actionsByRole = {
    'General Manager': ['view', 'create', 'edit', 'approve', 'reject', 'print', 'export'],
    'Finance Manager': ['view', 'create', 'edit', 'approve', 'reject', 'print', 'export'],
    Accountant: ['view', 'create', 'edit', 'print', 'export'],
    'Sales Manager': ['view', 'create', 'edit', 'approve', 'reject', 'print', 'export'],
    'Sales Officer': ['view', 'create', 'edit', 'print'],
    'Inventory Manager': ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'print', 'export', 'manage'],
    'Inventory Officer': ['view', 'create', 'edit', 'print'],
    'HR Manager': ['view', 'create', 'edit', 'manage'],
    Auditor: ['view', 'print', 'export']
  };
  const allowedActions = actionsByRole[name] || [];
  allowedModules.forEach(moduleId => {
    if (!modules.has(moduleId)) return;
    allowedActions.forEach(action => { matrix[moduleId][action] = true; });
  });
  return matrix;
}

export function createDefaultAccessControl() {
  return {
    roles: defaultRoleNames.map(name => ({
      id: roleIdForName(name),
      name,
      description: name === 'Custom Role' ? 'Configure this role for your organization.' : `${name} access profile`,
      isBuiltIn: true,
      permissions: defaultRolePermissions(name)
    })),
    departments: [],
    userOverrides: {}
  };
}

export function normalizeAccessControl(value, data = getData()) {
  const saved = value && typeof value === 'object' ? value : {};
  const base = createDefaultAccessControl();
  const savedRoles = Array.isArray(saved.roles) ? saved.roles : [];
  const roleNames = [...defaultRoleNames];
  savedRoles.forEach(role => {
    if (role?.name && !roleNames.some(name => name.toLowerCase() === role.name.toLowerCase())) roleNames.push(role.name);
  });
  (data.users || []).forEach(user => {
    const assigned = [...(Array.isArray(user.roleIds) ? user.roleIds : []), ...(Array.isArray(user.roles) ? user.roles : []), user.role].filter(Boolean);
    assigned.forEach(role => {
      const savedRole = savedRoles.find(entry => entry?.id === role || entry?.name?.toLowerCase() === String(role).toLowerCase());
      const name = savedRole?.name || String(role);
      if (!roleNames.some(existing => existing.toLowerCase() === name.toLowerCase())) roleNames.push(name);
    });
  });
  const roles = roleNames.map(name => {
    const defaultRole = base.roles.find(role => role.name.toLowerCase() === name.toLowerCase());
    const existing = savedRoles.find(role => role.id === defaultRole?.id || role.name?.toLowerCase() === name.toLowerCase());
    const fullPermissions = name === 'Super Administrator' || name === 'System Administrator';
    return {
      id: existing?.id || defaultRole?.id || roleIdForName(name),
      name: existing?.name || defaultRole?.name || name,
      description: typeof existing?.description === 'string' ? existing.description : defaultRole?.description || `${name} access profile`,
      isBuiltIn: defaultRole ? true : existing?.isBuiltIn === true,
      permissions: fullPermissions
        ? normalizePermissionMatrix(defaultRolePermissions(name), false)
        : normalizePermissionMatrix(existing?.permissions, falseRoleFallback(name, defaultRole))
    };
  });
  const departmentNames = Array.isArray(data.settings?.departments) ? data.settings.departments : [];
  const savedDepartments = Array.isArray(saved.departments) ? saved.departments : [];
  const departments = departmentNames.map(name => {
    const existing = savedDepartments.find(department => department.name?.toLowerCase() === String(name).toLowerCase());
    return {
      id: existing?.id || `department-${String(name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name,
      isActive: existing?.isActive !== false,
      managerEmployeeId: existing?.managerEmployeeId || '',
      employeeIds: Array.isArray(existing?.employeeIds) ? existing.employeeIds : [],
      defaultRoleIds: Array.isArray(existing?.defaultRoleIds) ? existing.defaultRoleIds : [],
      restrictToRecommended: existing?.restrictToRecommended === true,
      recommendedPermissions: normalizePermissionMatrix(existing?.recommendedPermissions, false)
    };
  });
  const userOverrides = saved.userOverrides && typeof saved.userOverrides === 'object' ? saved.userOverrides : {};
  return { roles, departments, userOverrides };
}

function falseRoleFallback(name, defaultRole) {
  return defaultRole ? defaultRolePermissions(defaultRole.name) : createPermissionMatrix(false);
}

export function getAccessControl(data = getData()) {
  return normalizeAccessControl(data.accessControl, data);
}

export function getRoles(data = getData()) {
  return getAccessControl(data).roles;
}

export function getUserRoleIds(user, accessControl = getAccessControl()) {
  const roleValues = [
    ...(Array.isArray(user?.roleIds) ? user.roleIds : []),
    ...(Array.isArray(user?.roles) ? user.roles : []),
    ...(user?.role ? [user.role] : [])
  ];
  const assignedRoles = [...new Set(roleValues.map(value => {
    const role = accessControl.roles.find(entry => entry.id === value || entry.name.toLowerCase() === String(value).toLowerCase());
    return role?.id;
  }).filter(Boolean))];
  if (assignedRoles.length || !user?.department) return assignedRoles;
  return accessControl.departments.find(department => department.name === user.department)?.defaultRoleIds || [];
}

export function getEffectivePermissions(userOrUsername, data = getData()) {
  const user = typeof userOrUsername === 'string'
    ? (data.users || []).find(entry => entry.username?.toLowerCase() === userOrUsername.toLowerCase())
    : userOrUsername;
  const denied = createPermissionMatrix(false);
  if (!user || user.isActive === false || String(user.status || user.state || 'Active').toLowerCase() === 'inactive') return denied;
  const access = getAccessControl(data);
  let roleIds = getUserRoleIds(user, access);
  const department = access.departments.find(entry => entry.name === user.department);
  if (!roleIds.length && department) roleIds = department.defaultRoleIds;
  const effective = createPermissionMatrix(false);
  roleIds.forEach(roleId => {
    const role = access.roles.find(entry => entry.id === roleId);
    if (!role) return;
    permissionModules.forEach(module => permissionActions.forEach(action => {
      if (role.permissions[module.id]?.[action.id]) effective[module.id][action.id] = true;
    }));
  });
  if (department?.restrictToRecommended) {
    permissionModules.forEach(module => permissionActions.forEach(action => {
      effective[module.id][action.id] = effective[module.id][action.id] && department.recommendedPermissions[module.id]?.[action.id] === true;
    }));
  }
  const userOverrideKey = String(user.username || userOrUsername).toLowerCase();
  const overrides = access.userOverrides[userOverrideKey] || {};
  permissionModules.forEach(module => permissionActions.forEach(action => {
    const override = overrides[module.id]?.[action.id];
    if (typeof override === 'boolean') effective[module.id][action.id] = override;
  }));
  return effective;
}

export function hasPermission(userOrUsername, moduleId, action = 'view', data = getData()) {
  if (!permissionActions.some(permission => permission.id === action)) return false;
  return getEffectivePermissions(userOrUsername, data)[moduleId]?.[action] === true;
}

export function saveAccessControl(value) {
  const data = getData();
  data.accessControl = normalizeAccessControl(value, data);
  saveData(data);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ACCESS_CONTROL_EVENT));
  return data.accessControl;
}

export const companyBusinessTypes = [
  'Retail Business', 'Wholesale Business', 'Manufacturing Business', 'Service Business',
  'Trading Business', 'Distribution Business', 'Mixed Business', 'Other / Custom Business'
];

export function createDefaultCompanyPreferences() {
  return {
    businessTypes: [],
    customBusinessType: '',
    calendarMode: 'both',
    ...Object.fromEntries(Object.entries(companyPreferenceModules).map(([category, modules]) => [
      category,
      modules.map(module => ({ ...module, isActive: true }))
    ]))
  };
}

export function normalizeCompanyPreferences(preferences) {
  const saved = preferences && typeof preferences === 'object' ? preferences : {};
  const defaults = createDefaultCompanyPreferences();
  const normalized = {
    ...defaults,
    ...saved,
    businessTypes: Array.isArray(saved.businessTypes)
      ? saved.businessTypes.filter(type => companyBusinessTypes.includes(type))
      : defaults.businessTypes
  };
  Object.entries(companyPreferenceModules).forEach(([category, modules]) => {
    const savedModules = Array.isArray(saved[category]) ? saved[category] : [];
    normalized[category] = modules.map(module => {
      const savedModule = savedModules.find(item => item?.id === module.id);
      return {
        ...module,
        isActive: typeof savedModule?.isActive === 'boolean' ? savedModule.isActive : true
      };
    });
  });
  normalized.customBusinessType = typeof saved.customBusinessType === 'string' ? saved.customBusinessType : '';
  normalized.calendarMode = ['both', 'gc', 'ec'].includes(saved.calendarMode) ? saved.calendarMode : 'both';
  return normalized;
}

export function getCompanyPreferences(data = getData()) {
  return normalizeCompanyPreferences(data.companyPreferences);
}

export function getCompanyPreferenceModule(preferences, moduleId) {
  const normalized = normalizeCompanyPreferences(preferences);
  return Object.values(normalized)
    .filter(Array.isArray)
    .flat()
    .find(module => module.id === moduleId);
}

export function isCompanyModuleActive(preferences, moduleId) {
  return getCompanyPreferenceModule(preferences, moduleId)?.isActive !== false;
}

export function saveCompanyPreferences(preferences) {
  const data = getData();
  const normalized = normalizeCompanyPreferences(preferences);
  saveData({
    ...data,
    companyPreferences: normalized,
    settings: { ...data.settings, calendarMode: normalized.calendarMode }
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(COMPANY_PREFERENCES_EVENT));
  return normalized;
}

export const seedData = {
  company: { name: 'AMAN INFOTECH', branch: 'Main Branch', companyId: 'NXR-0001' },
  users: [{ username: 'SYSTEM ADMIN', password: '123456789', employeeName: 'System Administrator', role: 'System Administrator', department: 'Administration', photo: '', companyId: 'NXR-0001' }],
  employees: [{ id: 'EMP-001', code: 'EMP-00001', fullName: 'System Administrator', title: 'Mr.', firstName: 'System', lastName: 'Administrator', username: 'SYSTEM ADMIN', role: 'System Administrator', status: 'Active', state: 'Active', department: 'Administration', position: 'System Administrator', mobilePhone: '+251911000000', companyId: 'NXR-0001' }],
  customers: [{ id: 'CUS-001', code: 'CUS-00001', partyType: 'Organizational', organizationName: 'Addis Retail PLC', name: 'Addis Retail PLC', category: 'Corporate Customer', mobilePhone: '+251911123456', email: 'info@addisretail.com', tinNumber: 'TIN-100001', state: 'Active' }],
  suppliers: [{ id: 'SUP-001', code: 'SUP-00001', partyType: 'Organizational', organizationName: 'Ethio Supply PLC', name: 'Ethio Supply PLC', category: 'Local Supplier', mobilePhone: '+251911654321', email: 'supply@ethio.example', tinNumber: 'TIN-200001', state: 'Active' }],
  items: [{ id: 'ITEM-001', code: 'ITEM-00001', name: 'Printer Paper A4', localCode: 'PPR-A4', internationalCode: 'A4-80G', category: 'Consumables', uom: 'Box', cost: 450, sellingPrice: 520, tax: 'VAT 15%', state: 'Active', minimumStock: 10, maximumStock: 100, reorderLevel: 20, registrationDate: '2026-01-10' }],
  products: [{ id: 'PROD-001', code: 'PROD-00001', name: 'Office Chair', localCode: 'CHR-01', internationalCode: 'CHR-ERG-01', category: 'Packaged', uom: 'Piece', cost: 8500, sellingPrice: 10500, tax: 'VAT 15%', state: 'Active' }],
  services: [{ id: 'SERV-001', code: 'SERV-00001', name: 'Annual Equipment Maintenance', category: 'Maintenance', uom: 'Service', cost: 3000, sellingPrice: 4500, tax: 'VAT 15%', state: 'Active' }],
  sales: [], creditSales: [], salesVouchers: [], salesAdjustments: [], salesReturns: [],
  purchaseOrders: [], goodsReceipts: [], storeRequests: [], storeIssues: [],
  storeTransfers: [], storeReturns: [], stockAdjustments: [], consumptions: [],
  stockBalances: [], stockMovements: [], openingBalances: [],
  tasks: [], messages: [], notifications: [], activities: [],
  stores: [{ id: 'STO-0001', code: 'STO-0001', name: 'Main Store', storeType: 'General', status: 'Active' }],
  settings: {
    calendarMode: 'both',
    departments: ['Administration', 'Sales', 'Store', 'Finance', 'Human Resources'],
    passwordPolicy: { minLength: 8, requireUppercase: false, requireNumber: false, requireSymbol: false }
  },
  accessControl: createDefaultAccessControl(),
  companyPreferences: createDefaultCompanyPreferences(),
  systemLibrary: {},
  miscLibraries: {
    accountingPeriods: [],
    carts: [],
    countriesLanguages: [
      { id: 'COUNTRY-ET', code: 'ET', name: 'Ethiopia', countryCode: 'ET', dialingCode: '+251', officialLanguage: 'Amharic', additionalLanguages: 'Afan Oromo, Tigrinya, Somali, Afar', nationality: 'Ethiopian', status: 'Active' }
    ],
    currencies: [
      { id: 'CUR-ETB', code: 'ETB', name: 'Ethiopian Birr', symbol: 'Br', decimalPlaces: 2, country: 'Ethiopia', status: 'Active', isBaseCurrency: true },
      { id: 'CUR-USD', code: 'USD', name: 'United States Dollar', symbol: '$', decimalPlaces: 2, country: 'United States', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-EUR', code: 'EUR', name: 'Euro', symbol: '€', decimalPlaces: 2, country: 'European Union', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-GBP', code: 'GBP', name: 'British Pound', symbol: '£', decimalPlaces: 2, country: 'United Kingdom', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-SAR', code: 'SAR', name: 'Saudi Riyal', symbol: 'ر.س', decimalPlaces: 2, country: 'Saudi Arabia', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-AED', code: 'AED', name: 'United Arab Emirates Dirham', symbol: 'د.إ', decimalPlaces: 2, country: 'United Arab Emirates', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-KES', code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', decimalPlaces: 2, country: 'Kenya', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-DJF', code: 'DJF', name: 'Djiboutian Franc', symbol: 'Fdj', decimalPlaces: 0, country: 'Djibouti', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-CNY', code: 'CNY', name: 'Chinese Yuan', symbol: '¥', decimalPlaces: 2, country: 'China', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-JPY', code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimalPlaces: 0, country: 'Japan', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-INR', code: 'INR', name: 'Indian Rupee', symbol: '₹', decimalPlaces: 2, country: 'India', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-CAD', code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimalPlaces: 2, country: 'Canada', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-AUD', code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimalPlaces: 2, country: 'Australia', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-ZAR', code: 'ZAR', name: 'South African Rand', symbol: 'R', decimalPlaces: 2, country: 'South Africa', status: 'Active', isBaseCurrency: false },
      { id: 'CUR-CHF', code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', decimalPlaces: 2, country: 'Switzerland', status: 'Active', isBaseCurrency: false }
    ],
    inquiryGender: ['Male', 'Female', 'Other'].map((name, index) => ({ id: `GENDER-${index + 1}`, code: `GEN-${index + 1}`, name, status: 'Active' })),
    employeeIdentification: ['Pension ID', 'Resident ID', 'TIN', "Driver's License ID", 'Passport Number', 'Work ID', 'Fayda ID'].map((name, index) => ({ id: `EMP-ID-${index + 1}`, code: `EMP-ID-${index + 1}`, name, status: 'Active' })),
    personalIdentificationTypes: ['Residential ID', 'Student ID', 'Work ID', 'Driving License', 'Smartcard', 'Passport', 'Visa', 'Biometric ID', 'TIN', 'VAT Number', 'License Number', 'Pension ID', 'Fayda ID', 'Other'].map((name, index) => ({ id: `PERSON-ID-${index + 1}`, code: `PERSON-ID-${index + 1}`, name, status: 'Active' })),
    inquiryReligion: ['Christianity', 'Islam', 'Buddhism', 'Hinduism', 'Judaism', 'Taoism', 'Confucianism', 'Sikhism', 'Mormonism', 'Satanism', 'Other'].map((name, index) => ({ id: `RELIGION-${index + 1}`, code: `REL-${index + 1}`, name, status: 'Active' })),
    businessTypes: ['Non-Governmental Organization (NGO)', 'Governmental', 'Domain Based', 'Private', 'Share Company (S.C.)', 'Limited Liability Company (LLC)', 'Private Limited Company (PLC)', 'Other'].map((name, index) => ({ id: `BUS-TYPE-${index + 1}`, code: `BT-${index + 1}`, name, status: 'Active' })),
    organizationIdentificationTypes: ['Business Registration', 'Business License', 'VAT Certificate', 'Investment License', 'TIN', 'CBE Till', 'Other'].map((name, index) => ({ id: `ORG-ID-${index + 1}`, code: `ORG-ID-${index + 1}`, name, status: 'Active' })),
    organizationUnitTypes: ['Store', 'Branch', 'Department', 'Section', 'Division', 'Directorate', 'Team', 'Project Office', 'Committee', 'Board', 'Role', 'Other'].map((name, index) => ({ id: `ORG-UNIT-${index + 1}`, code: `UNIT-${index + 1}`, name, status: 'Active' })),
    unitsOfMeasurement: [
      ['PCS', 'Pieces', 'Quantity and Packaging', 'pcs'],
      ['CNT', 'Count', 'Quantity and Packaging', 'count'],
      ['SET', 'Set', 'Quantity and Packaging', 'set'],
      ['PKG', 'Package', 'Quantity and Packaging', 'pkg'],
      ['CTN', 'Carton', 'Quantity and Packaging', 'ctn'],
      ['BTL', 'Bottle', 'Quantity and Packaging', 'btl'],
      ['JCN', 'Jerrycan', 'Quantity and Packaging', 'jerrycan'],
      ['LKG', 'LKG', 'Quantity and Packaging', 'LKG'],
      ['KG', 'Kilogram', 'Weight', 'kg'],
      ['QTL', 'Quintal', 'Weight', 'q'],
      ['T', 'Tonne', 'Weight', 't'],
      ['M', 'Meter', 'Length and Area', 'm'],
      ['KM', 'Kilometer', 'Length and Area', 'km'],
      ['M2', 'Square Meter', 'Length and Area', 'm²'],
      ['CC', 'Cubic Centimeter', 'Volume', 'cm³'],
      ['L', 'Liter', 'Volume', 'L'],
      ['20FT', '20 FT Container', 'Transportation and Containers', '20ft'],
      ['40FT', '40 FT Container', 'Transportation and Containers', '40ft'],
      ['DAY', 'Per Day', 'Time and Service', 'day'],
      ['ADD', 'Addition', 'Adjustment Types', ''],
      ['DED', 'Deduction', 'Adjustment Types', ''],
      ['SL', 'Straight Line', 'Accounting Methods', ''],
      ['DBM', 'Declining', 'Accounting Methods', '']
    ].map(([code, name, category, symbol], index) => ({ id: `UOM-${index + 1}`, code, name, category, symbol, conversionFactor: '', baseUnit: '', status: 'Active' })),
    vouchers: [],
    activities: ['Checked', 'Seen', 'Received', 'Inspected', 'Cleared', 'Audited', 'Maintained', 'Noted', 'Replied', 'Closed', 'Price Updated', 'Deleted', 'Registered', 'Updated', 'Merged', 'Approved', 'Add Favorites', 'Mail', 'Currency Maintained', 'Currency Updated', 'Hold', 'Issued', 'Journal', 'Prepared', 'Print', 'Removed', 'Retrieve Hold', 'Settle', 'Transferred', 'Void', 'Pushed', 'Returned', 'Split', 'Break', 'Edit', 'Sync-Out', 'Sync-All'].map((name, index) => ({ id: `ACTIVITY-${index + 1}`, code: `ACT-${String(index + 1).padStart(3, '0')}`, name, category: 'General', status: 'Active' })),
    paymentMethods: [
      ['Cheque', 'Bank Payments'], ['CPO', 'Bank Payments'], ['Visa Card', 'Card Payments'], ['Debit Card', 'Card Payments'], ['MasterCard', 'Card Payments'], ['Cash', 'Cash Payments'], ['Credit', 'Credit Payments'], ['Mobile Money', 'Digital Payments'], ['Direct Bill', 'Credit Payments'], ['Entertainment', 'Allowances and Other Payments'], ['Food Allowance', 'Allowances and Other Payments']
    ].map(([name, category], index) => ({ id: `PAYMENT-${index + 1}`, code: `PM-${String(index + 1).padStart(3, '0')}`, name, category, status: 'Active' }))
  }
};

function compactPermissionMatrix(matrix) {
  const compact = {};
  permissionModules.forEach(module => {
    compact[module.id] = {};
    permissionActions.forEach(action => {
      compact[module.id][action.id] =
        typeof matrix?.[module.id]?.[action.id] === 'boolean'
          ? matrix[module.id][action.id]
          : false;
    });
  });
  return compact;
}

function compactAccessControl(accessControl) {
  return {
    roles: (Array.isArray(accessControl?.roles) ? accessControl.roles : []).map(role => ({
      id: role.id,
      name: role.name,
      description: role.description,
      isBuiltIn: role.isBuiltIn,
      permissions: compactPermissionMatrix(role.permissions)
    })),
    departments: (Array.isArray(accessControl?.departments) ? accessControl.departments : []).map(department => ({
      id: department.id,
      name: department.name,
      isActive: department.isActive,
      managerEmployeeId: department.managerEmployeeId || '',
      employeeIds: Array.isArray(department.employeeIds) ? department.employeeIds : [],
      defaultRoleIds: Array.isArray(department.defaultRoleIds) ? department.defaultRoleIds : [],
      restrictToRecommended: department.restrictToRecommended === true,
      recommendedPermissions: compactPermissionMatrix(department.recommendedPermissions)
    })),
    userOverrides: accessControl?.userOverrides && typeof accessControl.userOverrides === 'object'
      ? accessControl.userOverrides
      : {}
  };
}

export function initializeData() {
  const existing = safeParseJson(safeLocalStorageGet(STORAGE_KEY), null);
  const data = existing ? initializeNormalizedData(existing) : initializeNormalizedData(seedData);
  resolvedDataCache.set(STORAGE_KEY, data);
  const json = safeJsonStringify(data);
  if (json) safeLocalStorageSet(STORAGE_KEY, json);
  initializeTenantRegistry();
  return data;
}

function initializeNormalizedData(source) {
  const data = source && typeof source === 'object' ? { ...seedData, ...source } : { ...seedData };
  data.company = {
    ...data.company,
    name: !data.company?.name || data.company.name === 'Erkab Store' ? 'AMAN INFOTECH' : data.company.name,
    companyId: data.company?.companyId || 'NXR-0001'
  };
  data.users = (data.users || []).map(user => ({ ...user, companyId: user.companyId || 'NXR-0001' }));
  data.employees = (data.employees || []).map(employee => ({ ...employee, companyId: employee.companyId || 'NXR-0001' }));
  data.miscLibraries = { ...seedData.miscLibraries, ...(data.miscLibraries || {}) };
  data.settings = {
    ...seedData.settings,
    ...(data.settings || {}),
    passwordPolicy: {
      ...seedData.settings.passwordPolicy,
      ...(data.settings?.passwordPolicy || {})
    }
  };
  const savedCalendarMode = ['both', 'gc', 'ec'].includes(source.companyPreferences?.calendarMode)
    ? source.companyPreferences.calendarMode
    : data.settings.calendarMode;
  data.companyPreferences = normalizeCompanyPreferences(data.companyPreferences);
  data.companyPreferences.calendarMode = ['both', 'gc', 'ec'].includes(savedCalendarMode) ? savedCalendarMode : 'both';
  data.accessControl = compactAccessControl(normalizeAccessControl(data.accessControl, data));
  if (!(data.users || []).some(user => String(user.username).toUpperCase() === 'SYSTEM ADMIN')) {
    data.users = [{ username: 'SYSTEM ADMIN', password: '123456789', employeeName: 'System Administrator', role: 'System Administrator', department: 'Administration', photo: '', companyId: 'NXR-0001' }, ...(data.users || [])];
  } else {
    data.users = (data.users || []).map(user =>
      String(user.username).toUpperCase() === 'SYSTEM ADMIN'
        ? { ...user, password: user.password || '123456789', employeeName: user.employeeName || 'System Administrator', role: 'System Administrator', department: user.department || 'Administration', companyId: user.companyId || 'NXR-0001' }
        : user
    );
  }
  return data;
}

export async function initializeDataAsync() {
  const existing = safeParseJson(safeLocalStorageGet(STORAGE_KEY), null);
  const resolved = await resolveStoredValue(existing || seedData);
  const data = initializeNormalizedData(resolved);
  resolvedDataCache.set(STORAGE_KEY, data);
  const prepared = await prepareStoredValue(data);
  const preparedJson = safeJsonStringify(prepared);
  if (preparedJson) safeLocalStorageSet(STORAGE_KEY, preparedJson);

  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith('nexora_tenant_')) continue;
      const tenant = safeParseJson(safeLocalStorageGet(key), null);
      if (!tenant) continue;
      const resolvedTenant = await resolveStoredValue(tenant);
      resolvedDataCache.set(key, { ...seedData, ...resolvedTenant });
      const preparedTenant = await prepareStoredValue(resolvedTenant);
      const tenantJson = safeJsonStringify(preparedTenant);
      if (tenantJson) safeLocalStorageSet(key, tenantJson);
    }
  } catch {
    // Existing tenant data remains untouched if migration cannot complete.
  }

  initializeTenantRegistry();
  return getData();
}

export function getData() {
  const session = getSession();
  if (session?.companyId) {
    const key = session.companyId === 'NXR-0001' ? STORAGE_KEY : `nexora_tenant_${session.companyId}`;
    if (resolvedDataCache.has(key)) return resolvedDataCache.get(key);
    const tenantParsed = safeParseJson(safeLocalStorageGet(key), null);
    if (tenantParsed && typeof tenantParsed === 'object') return { ...seedData, ...tenantParsed };
  }
  if (resolvedDataCache.has(STORAGE_KEY)) return resolvedDataCache.get(STORAGE_KEY);
  const parsed = safeParseJson(safeLocalStorageGet(STORAGE_KEY), null);
  return parsed && typeof parsed === 'object' ? { ...seedData, ...parsed } : { ...seedData };
}

export function getDepartments(settings = getData().settings) {
  const departments = Array.isArray(settings?.departments) ? settings.departments : seedData.settings.departments;
  const cleaned = [...new Set(departments.map(department => String(department || '').trim()).filter(Boolean))];
  return cleaned.length ? cleaned : seedData.settings.departments;
}

export function getActiveDepartments(data = getData()) {
  const activeNames = new Set(getAccessControl(data).departments.filter(department => department.isActive).map(department => department.name));
  return getDepartments(data.settings).filter(name => activeNames.has(name));
}

export function getPasswordPolicy(settings = getData().settings) {
  const policy = { ...seedData.settings.passwordPolicy, ...(settings?.passwordPolicy || {}) };
  const minLength = Number(policy.minLength);
  return {
    ...policy,
    minLength: Number.isInteger(minLength) ? Math.min(64, Math.max(8, minLength)) : 8
  };
}

export function validatePassword(password, policy = getPasswordPolicy()) {
  if (password.length < policy.minLength) return `Password must contain at least ${policy.minLength} characters.`;
  if (policy.requireUppercase && !/[A-Z]/.test(password)) return 'Password must contain at least one uppercase letter.';
  if (policy.requireNumber && !/\d/.test(password)) return 'Password must contain at least one number.';
  if (policy.requireSymbol && !/[^A-Za-z0-9]/.test(password)) return 'Password must contain at least one symbol.';
  return '';
}

export function saveData(data) {
  const session = getSession();
  const key = session?.companyId && session.companyId !== 'NXR-0001'
    ? `nexora_tenant_${session.companyId}`
    : STORAGE_KEY;
  if (!data || typeof data !== 'object') return { ok: false, reason: 'Refused to save invalid application data.', data };
  resolvedDataCache.set(key, data);
  const valueHash = stableStorageValue(data);
  if (valueHash === lastSavedValues.get(`${key}:value`) || valueHash === lastSavedValues.get(`${key}:in-flight`)) {
    return { ok: true, unchanged: true, data };
  }
  lastSavedValues.set(`${key}:in-flight`, valueHash);
  prepareStoredValue(data).then(prepared => {
    const preparedJson = safeJsonStringify(prepared);
    if (!preparedJson) {
      lastSavedValues.delete(`${key}:in-flight`);
      return;
    }
    const result = safeLocalStorageSet(key, preparedJson);
    lastSavedValues.delete(`${key}:in-flight`);
    if (result.ok) lastSavedValues.set(`${key}:value`, valueHash);
  }).catch(() => {
    lastSavedValues.delete(`${key}:in-flight`);
  });
  return data;
}

export function updateData(section, nextValue) {
  const data = getData();
  data[section] = typeof nextValue === 'function' ? nextValue(data[section] || []) : nextValue;
  saveData(data);
  return data;
}

export function deleteData(section, id) {
  const data = getData();
  data[section] = (data[section] || []).filter(row => row.id !== id);
  saveData(data);
  return data;
}

export function clearData() {
  const fresh = JSON.parse(JSON.stringify(seedData));
  saveData(fresh);
  return fresh;
}

export function initializeTenantRegistry() {
  const existing = getCompanies();
  if (!existing.length) {
    const aman = {
      id: 'NXR-0001',
      verificationCode: 'NXR-K8P4-X9M2-C001',
      registrationNumber: 1,
      name: 'AMAN INFOTECH',
      logo: '',
      email: '',
      phone: '',
      address: '',
      country: '',
      businessType: 'Private Limited Company (PLC)',
      tinNumber: '',
      subscriptionPlan: 'Enterprise',
      subscriptionStartDate: new Date().toISOString().slice(0, 10),
      subscriptionExpiryDate: '',
      subscriptionStatus: 'Active',
      status: 'Active',
      systemAdmin: { fullName: 'System Administrator', username: 'SYSTEM ADMIN', email: '', password: '123456789' },
      createdAt: new Date().toISOString()
    };
    const amanJson = safeJsonStringify([aman]);
    if (amanJson) safeLocalStorageSet(COMPANIES_KEY, amanJson);
  } else {
    const normalized = existing.map((company, index) => {
      if (company.verificationCode) return company;
      const registrationNumber = Number(company.registrationNumber) || index + 1;
      return {
        ...company,
        registrationNumber,
        verificationCode: company.id === 'NXR-0001'
          ? 'NXR-K8P4-X9M2-C001'
          : `NXR-${randomCvcSegment()}-${randomCvcSegment()}-C${String(registrationNumber).padStart(3, '0')}`
      };
    });
    const normalizedJson = safeJsonStringify(normalized);
    if (normalizedJson) safeLocalStorageSet(COMPANIES_KEY, normalizedJson);
  }
  if (!localStorage.getItem(SUPER_ADMIN_CREDENTIALS_KEY)) {
    const credentialsJson = safeJsonStringify({
      username: 'SUPER ADMIN',
      password: '123456789',
      fullName: 'NEXORA Super Administrator'
    });
    if (credentialsJson) safeLocalStorageSet(SUPER_ADMIN_CREDENTIALS_KEY, credentialsJson);
  }
  return getCompanies();
}

export function getCompanies() {
  try {
    const parsed = JSON.parse(localStorage.getItem(COMPANIES_KEY));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getCompanyById(companyId) {
  return getCompanies().find(company => company.id === String(companyId || '').trim().toUpperCase()) || null;
}

function randomCvcSegment() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let value = '';
  for (let index = 0; index < 4; index += 1) {
    value += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return value;
}

export function generateCompanyVerificationCode(companies = getCompanies()) {
  const registrationNumbers = companies
    .map(company => Number(company.registrationNumber))
    .filter(number => Number.isFinite(number));
  const nextNumber = registrationNumbers.length ? Math.max(...registrationNumbers) + 1 : 1;
  let code;
  do {
    code = `NXR-${randomCvcSegment()}-${randomCvcSegment()}-C${String(nextNumber).padStart(3, '0')}`;
  } while (companies.some(company => company.verificationCode === code));
  return { code, registrationNumber: nextNumber };
}

export function getCompanyByVerificationCode(verificationCode) {
  const normalized = String(verificationCode || '').trim().toUpperCase();
  return getCompanies().find(company =>
    String(company.verificationCode || '').toUpperCase() === normalized
    || (!company.verificationCode && company.id === normalized)
  ) || null;
}

export function generateCompanyId(companies = getCompanies()) {
  const ids = companies.map(company => Number(String(company.id || '').replace(/\D/g, ''))).filter(Number.isFinite);
  const next = ids.length ? Math.max(...ids) + 1 : 1;
  return `NXR-${String(next).padStart(4, '0')}`;
}

export function isSubscriptionExpired(company) {
  if (!company?.subscriptionExpiryDate) return false;
  return new Date(`${company.subscriptionExpiryDate}T23:59:59`) < new Date();
}

export function registerCompany(form) {
  const companies = getCompanies();
  const companyId = generateCompanyId(companies);
  const generatedCvc = generateCompanyVerificationCode(companies);
  const tin = String(form.tinNumber || '').trim();
  if (tin && companies.some(company => String(company.tinNumber || '').trim().toLowerCase() === tin.toLowerCase())) {
    throw new Error('That TIN number is already registered to another company.');
  }
  const company = {
    id: companyId,
    verificationCode: generatedCvc.code,
    registrationNumber: generatedCvc.registrationNumber,
    name: String(form.name || '').trim(),
    logo: form.logo || '',
    email: String(form.email || '').trim(),
    phone: String(form.phone || '').trim(),
    address: String(form.address || '').trim(),
    country: String(form.country || '').trim(),
    businessType: String(form.businessType || '').trim(),
    tinNumber: tin,
    subscriptionPlan: String(form.subscriptionPlan || 'Standard').trim(),
    subscriptionStartDate: form.subscriptionStartDate || '',
    subscriptionExpiryDate: form.subscriptionExpiryDate || '',
    subscriptionStatus: form.subscriptionStatus || 'Active',
    status: form.status || 'Active',
    systemAdmin: {
      fullName: String(form.systemAdminFullName || '').trim(),
      username: String(form.systemAdminUsername || '').trim(),
      email: String(form.systemAdminEmail || '').trim(),
      password: String(form.initialPassword || '')
    },
    createdAt: new Date().toISOString()
  };
  if (!company.name) throw new Error('Company name is required.');
  if (!company.systemAdmin.username || !company.systemAdmin.password) {
    throw new Error('Create a username and initial password for the System Admin.');
  }
  if (companies.some(item => item.id === companyId)) throw new Error('The generated Company ID was already used.');
  const nextCompanies = [...companies, company];
  const nextCompaniesJson = safeJsonStringify(nextCompanies);
  if (nextCompaniesJson) safeLocalStorageSet(COMPANIES_KEY, nextCompaniesJson);

  const tenantData = JSON.parse(JSON.stringify(seedData));
  tenantData.company = { name: company.name, branch: 'Main Branch', companyId };
  tenantData.users = [{
    username: company.systemAdmin.username,
    password: company.systemAdmin.password,
    employeeName: company.systemAdmin.fullName || 'System Administrator',
    role: 'System Administrator',
    department: 'Administration',
    photo: '',
    companyId
  }];
  tenantData.employees = [{
    id: 'EMP-001',
    code: 'EMP-00001',
    fullName: company.systemAdmin.fullName || 'System Administrator',
    title: 'Mr.',
    firstName: company.systemAdmin.fullName || 'System',
    lastName: 'Administrator',
    username: company.systemAdmin.username,
    role: 'System Administrator',
    status: 'Active',
    state: 'Active',
    department: 'Administration',
    position: 'System Administrator',
    companyId
  }];
  tenantData.customers = [];
  tenantData.suppliers = [];
  tenantData.items = [];
  tenantData.products = [];
  tenantData.services = [];
  const tenantJson = safeJsonStringify(tenantData);
  if (tenantJson) safeLocalStorageSet(`nexora_tenant_${companyId}`, tenantJson);
  return company;
}

export function updateCompany(companyId, updates) {
  const companies = getCompanies();
  const current = companies.find(company => company.id === companyId);
  if (!current) throw new Error('Company not found.');
  const tin = String(updates.tinNumber ?? current.tinNumber ?? '').trim();
  if (tin && companies.some(company => company.id !== companyId && String(company.tinNumber || '').trim().toLowerCase() === tin.toLowerCase())) {
    throw new Error('That TIN number is already registered to another company.');
  }
  const next = companies.map(company => company.id === companyId ? { ...company, ...updates, id: companyId, tinNumber: tin } : company);
  const nextJson = safeJsonStringify(next);
  if (nextJson) safeLocalStorageSet(COMPANIES_KEY, nextJson);
  const tenantKey = companyId === 'NXR-0001' ? STORAGE_KEY : `nexora_tenant_${companyId}`;
  const tenantData = JSON.parse(localStorage.getItem(tenantKey) || JSON.stringify(seedData));
  tenantData.company = {
    ...(tenantData.company || {}),
    name: updates.name ?? current.name,
    companyId
  };
  const tenantJson = safeJsonStringify(tenantData);
  if (tenantJson) safeLocalStorageSet(tenantKey, tenantJson);
  return next.find(company => company.id === companyId);
}

export function getSuperAdminCredentials() {
  try {
    return JSON.parse(localStorage.getItem(SUPER_ADMIN_CREDENTIALS_KEY)) || { username: 'SUPER ADMIN', password: '123456789' };
  } catch {
    return { username: 'SUPER ADMIN', password: '123456789' };
  }
}

export function startSuperAdminSession(credentials) {
  const session = {
    username: credentials.username,
    employeeName: credentials.fullName || 'Super Administrator',
    role: 'Super Administrator',
    roleType: 'SUPER_ADMIN',
    companyId: null
  };
  sessionStorage.setItem('nexora_session', JSON.stringify(session));
  return session;
}

export function validateCompanyLogin(companyId, username, password) {
  const company = getCompanyByVerificationCode(companyId) || getCompanyById(companyId);
  if (!company) return { error: 'Company Verification Code (CVC) not found.' };
  if (company.status !== 'Active') return { error: 'This company account is inactive. Contact NEXORA administration.' };
  if (company.subscriptionStatus === 'Suspended') return { error: 'This company subscription is suspended.' };
  if (company.subscriptionStatus === 'Expired' || isSubscriptionExpired(company)) return { error: 'This company subscription has expired.' };
  const key = company.id === 'NXR-0001' ? STORAGE_KEY : `nexora_tenant_${company.id}`;
  const tenantData = JSON.parse(localStorage.getItem(key) || 'null');
  if (!tenantData) return { error: 'Company data is unavailable.' };
  const user = (tenantData.users || []).find(item =>
    String(item.username || '').toLowerCase() === String(username || '').trim().toLowerCase()
    && item.password === password
  );
  if (!user) return { error: 'Invalid username or password.' };
  if (user.isActive === false || String(user.status || 'Active').toLowerCase() === 'inactive') {
    return { error: 'This account is inactive. Contact a system administrator.' };
  }
  return { company, user };
}

export function getStockBalance(item, store = 'Main Store') {
  const data = getData();
  const balance = (data.stockBalances || []).find(row => row.item === item && row.store === store);
  return Number(balance?.quantity || 0);
}

export function refreshNotifications() {
  const data = getData();
  const now = new Date();
  const notifications = [];
  const notificationSettings = data.settings?.notificationSettings || {};
  const quantityByItem = new Map();
  (data.stockBalances || []).forEach(row => {
    const previousQuantity = quantityByItem.has(row.item) ? quantityByItem.get(row.item) : 0;
    quantityByItem.set(row.item, previousQuantity + Number(row.quantity || 0));
  });
  (data.items || []).forEach(item => {
    const quantity = quantityByItem.get(item.name || item.code) ?? 0;
    if (notificationSettings.lowStock !== false && Number(item.minimumStock || 0) > quantity) {
      notifications.push({
        id: `stock-${item.id || item.code}`,
        subject: 'Minimum stock alert',
        body: `${item.name} has low stock: ${quantity} remaining.`,
        date: now.toISOString(),
        read: false
      });
    }
    if (notificationSettings.expiry !== false && item.expiryDate) {
      const expiry = new Date(`${item.expiryDate}T23:59:59`);
      const days = Math.ceil((expiry - now) / 86400000);
      if (days <= 30) {
        notifications.push({
          id: `expiry-${item.id || item.code}`,
          subject: days < 0 ? 'Expired item' : 'Expiry alert',
          body: `${item.name} expires on ${item.expiryDate}.`,
          date: now.toISOString(),
          read: false
        });
      }
    }
  });
  (notificationSettings.pendingTasks !== false ? data.tasks || [] : [])
    .filter(task => task.status !== 'Completed').forEach(task => {
    notifications.push({
      id: `task-${task.id}`,
      subject: 'Pending task',
      body: task.task,
      date: now.toISOString(),
      read: false
    });
  });
  const notificationSignature = notification => `${notification.id}|${notification.subject}|${notification.body}|${notification.read === true}`;
  const previousSignature = (data.notifications || []).map(notificationSignature).sort().join('\n');
  const nextSignature = notifications.map(notificationSignature).sort().join('\n');
  if (previousSignature === nextSignature) return notifications;
  data.notifications = notifications;
  saveData(data);
  return notifications;
}

export function generateReferenceNumber(prefix = 'REF') {
  const date = new Date();
  const stamp = date.toISOString().slice(0, 10).replace(/-/g, '');
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${stamp}-${random}`;
}

export function getCompanyCode(data = getData(), session = getSession()) {
  const companyId = session?.companyId || data.company?.companyId || 'NXR-0001';
  const registeredCompany = getCompanies().find(company => company.id === companyId);
  const registrationNumber = Number(
    registeredCompany?.registrationNumber
    || data.company?.registrationNumber
    || String(companyId).replace(/\D/g, '')
    || 1
  );
  return `C${String(Number.isFinite(registrationNumber) && registrationNumber > 0 ? registrationNumber : 1).padStart(3, '0')}`;
}

const BUSINESS_SEQUENCES_KEY = 'nexora_business_sequences';

function readBusinessSequences() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BUSINESS_SEQUENCES_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function generateBusinessId(prefix, section, options = {}) {
  const normalizedPrefix = String(prefix || 'REF').trim().toUpperCase();
  const data = options.data || getData();
  const session = options.session || getSession();
  const companyCode = options.companyCode || getCompanyCode(data, session);
  const key = `${companyCode}:${normalizedPrefix}:${section || 'record'}`;
  const sequences = readBusinessSequences();
  const pattern = new RegExp(`^${normalizedPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-${companyCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d{5,})$`);
  const existingMaximum = section
    ? (data[section] || []).reduce((maximum, record) => {
        const value = String(record?.code || record?.reference || record?.id || '');
        const match = value.match(pattern);
        return match ? Math.max(maximum, Number(match[1])) : maximum;
      }, 0)
    : 0;
  const previous = Number(sequences[key] || 1);
  const next = Math.max(
    Number.isSafeInteger(previous) && previous > 0 ? previous : 1,
    existingMaximum + 1
  );
  if (!Number.isSafeInteger(next) || next > 99999) {
    throw new Error(`The ${normalizedPrefix} sequence for ${companyCode} has exceeded five digits.`);
  }
  sequences[key] = next + 1;
  const sequencesJson = safeJsonStringify(sequences);
  if (sequencesJson) safeLocalStorageSet(BUSINESS_SEQUENCES_KEY, sequencesJson);
  return `${normalizedPrefix}-${companyCode}-${String(next).padStart(5, '0')}`;
}

export function logActivity(description, moduleName = 'System', action = 'Action', reference = '') {
  const session = getSession();
  updateData('activities', current => [{
    id: generateReferenceNumber('ACT'),
    employeeName: session?.employeeName || 'System Administrator',
    username: session?.username || 'SYSTEM ADMIN',
    department: session?.department || '',
    moduleName,
    description,
    action,
    reference,
    status: 'Success',
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toLocaleTimeString()
  }, ...(current || [])]);
}

export function getSession() {
  try { return JSON.parse(sessionStorage.getItem('nexora_session')); } catch { return null; }
}

export function startSession(user) {
  const preliminary = {
    username: user.username,
    employeeName: user.employeeName,
    role: user.role || 'Employee',
    roleIds: [],
    roles: [],
    department: user.department || '',
    photo: user.photo || '',
    companyId: user.companyId || 'NXR-0001',
    roleType: String(user.role || '').toLowerCase() === 'system administrator' ? 'COMPANY_SYSTEM_ADMIN' : 'COMPANY_USER'
  };
  sessionStorage.setItem('nexora_session', JSON.stringify(preliminary));
  const access = getAccessControl();
  const roleIds = getUserRoleIds(user, access);
  const session = {
    username: user.username, employeeName: user.employeeName,
    role: user.role || access.roles.find(role => role.id === roleIds[0])?.name || 'Employee',
    roleIds, roles: roleIds.map(id => access.roles.find(role => role.id === id)?.name).filter(Boolean),
    department: user.department || '', photo: user.photo || '',
    companyId: user.companyId || 'NXR-0001',
    roleType: String(user.role || '').toLowerCase() === 'system administrator' ? 'COMPANY_SYSTEM_ADMIN' : 'COMPANY_USER'
  };
  try {
    localStorage.setItem('nexora_last_company_id', session.companyId);
  } catch {
    // Optional preference; active session remains usable.
  }
  sessionStorage.setItem('nexora_session', JSON.stringify(session));
  logActivity('User logged in', 'Security', 'Login');
  return session;
}

export function endSession() {
  logActivity('User logged out', 'Security', 'Logout');
  sessionStorage.removeItem('nexora_session');
}
