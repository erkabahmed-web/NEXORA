const ALL_ACTIONS = ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manageSettings'];
const MODULES = [
  'platform', 'dashboard', 'calendar', 'activity-log', 'security', 'products', 'inventory',
  'procurement', 'sales', 'reports', 'inventory-reports', 'sales-reports', 'procurement-reports',
  'administration', 'settings', 'communications', 'backup'
];

export const USER_ROLES = [
  'Business Owner', 'System Administrator', 'Inventory Manager', 'Procurement Officer',
  'Storekeeper', 'Sales Officer', 'Accountant', 'Report Viewer', 'Manager', 'Employee',
  'Administrator', 'Sales Staff', 'Store Staff', 'Viewer'
];

const moduleAliases = {
  'platform-admin': 'platform',
  item: 'products',
  product: 'products',
  'electronics-dashboard': 'products',
  'industry-dashboard': 'products',
  service: 'administration',
  employee: 'administration',
  customer: 'administration',
  supplier: 'procurement',
  store: 'inventory',
  warehouse: 'inventory',
  'stock-count': 'inventory',
  'batch-tracking': 'inventory',
  'serial-tracking': 'inventory',
  'report-stocks': 'inventory-reports',
  'report-stock-transactions': 'inventory-reports',
  'report-minimum-stock': 'inventory-reports',
  'report-expiry': 'inventory-reports',
  'report-batches': 'inventory-reports',
  'report-serial-tracking': 'inventory-reports',
  'report-sales-management': 'sales-reports',
  'report-stock-balance': 'inventory-reports',
  'report-bin-cards': 'inventory-reports',
  'report-stock-ledger': 'inventory-reports',
  'report-beginning-balance': 'inventory-reports',
  'report-stock-counts': 'inventory-reports',
  'report-cash-sales': 'sales-reports',
  'report-credit-sales': 'sales-reports',
  'report-daily-sales': 'sales-reports',
  'report-monthly-sales': 'sales-reports',
  'report-annual-sales': 'sales-reports',
  'report-sales-adjustment': 'sales-reports',
  'report-sales-return': 'sales-reports',
  'report-customer-sales': 'sales-reports',
  'report-product-sales': 'sales-reports',
  'report-sales-performance': 'sales-reports',
  'purchase-order': 'procurement',
  'goods-receiving': 'procurement',
  'supplier-return': 'procurement',
  'cash-sales': 'sales',
  'credit-sales': 'sales',
  'sales-adjustment': 'sales',
  'sales-return': 'sales',
  messages: 'communications',
  notifications: 'communications'
};

const businessModules = MODULES.filter(module => module !== 'platform');
const fullAccess = Object.fromEntries(businessModules.map(module => [module, ALL_ACTIONS]));
const reportViewer = {
  dashboard: ['view'], reports: ['view'], 'inventory-reports': ['view'],
  'sales-reports': ['view'], 'procurement-reports': ['view']
};
const salesOfficer = {
  dashboard: ['view'], sales: ['view', 'create', 'edit'], products: ['view'],
  inventory: ['view'], 'sales-reports': ['view'], calendar: ['view']
};

const rolePermissions = {
  'super admin': { platform: ['view', 'manageSettings'] },
  'business owner': fullAccess,
  'system administrator': fullAccess,
  administrator: fullAccess,
  'inventory manager': {
    dashboard: ['view'], products: ['view', 'create', 'edit', 'delete', 'export'],
    inventory: ['view', 'create', 'edit', 'approve', 'export'],
    'inventory-reports': ['view', 'export'],
    calendar: ['view'], 'activity-log': ['view']
  },
  'procurement officer': {
    dashboard: ['view'], procurement: ['view', 'create', 'edit', 'approve', 'export'],
    products: ['view'], inventory: ['view'], 'inventory-reports': ['view'],
    'procurement-reports': ['view', 'export'], calendar: ['view']
  },
  storekeeper: {
    dashboard: ['view'], products: ['view'], inventory: ['view', 'create', 'edit', 'export'],
    'inventory-reports': ['view'], calendar: ['view']
  },
  'store staff': { dashboard: ['view'], products: ['view'], inventory: ['view', 'create', 'edit'], 'inventory-reports': ['view'] },
  accountant: {
    dashboard: ['view'], sales: ['view', 'export'], procurement: ['view', 'export'],
    inventory: ['view'], reports: ['view', 'export'], 'inventory-reports': ['view', 'export'],
    'sales-reports': ['view', 'export'], 'procurement-reports': ['view', 'export'], calendar: ['view']
  },
  'sales officer': salesOfficer,
  'sales staff': salesOfficer,
  manager: {
    dashboard: ['view'], products: ['view', 'create', 'edit'], inventory: ['view', 'create', 'edit', 'approve'],
    procurement: ['view', 'create', 'edit', 'approve'], sales: ['view', 'create', 'edit'],
    reports: ['view', 'export'], 'inventory-reports': ['view', 'export'],
    'sales-reports': ['view', 'export'], 'procurement-reports': ['view', 'export'],
    calendar: ['view'], 'activity-log': ['view']
  },
  'report viewer': reportViewer,
  viewer: reportViewer,
  employee: { dashboard: ['view'] }
};

export function getUserRoles(user) {
  const values = Array.isArray(user?.roles)
    ? user.roles
    : user?.role ? [user.role] : [];
  return [...new Set(values.flatMap(value => String(value || '').split(/\s*,\s*|\s*\/\s*/))
    .map(role => role.trim())
    .filter(Boolean))];
}

export function isEmployeeOnlySession(session) {
  const roles = getUserRoles(session).map(role => role.toLowerCase());
  return roles.length > 0 && roles.every(role => role === 'employee');
}

export function isSuperAdminSession(session) {
  return getUserRoles(session).some(role => role.toLowerCase() === 'super admin');
}

export function getPermissionModule(moduleKey) {
  if (moduleAliases[moduleKey]) return moduleAliases[moduleKey];
  if (moduleKey?.startsWith('report-')) return 'reports';
  return MODULES.includes(moduleKey) ? moduleKey : 'administration';
}

export function hasPermission(session, moduleKey, action = 'view', data = {}) {
  if (!session?.username || !ALL_ACTIONS.includes(action)) return false;
  const module = getPermissionModule(moduleKey);
  if (Array.isArray(session.assignedModules)) {
    const assignedModules = session.assignedModules.map(getPermissionModule);
    if (!assignedModules.includes(module)) return false;
  }
  const userOverrides = data.permissions?.userOverrides?.[session.username];
  const overrideKey = `${module}.${action}`;
  if (userOverrides && Object.prototype.hasOwnProperty.call(userOverrides, overrideKey)) {
    return userOverrides[overrideKey] === true;
  }
  return getUserRoles(session).some(role => (rolePermissions[role.toLowerCase()]?.[module] || []).includes(action));
}

export function getPermissionModules() {
  return businessModules;
}

export function getPermissionActions() {
  return ALL_ACTIONS;
}
