import {
  getStockBalance as calculateStockBalance,
  getTotalStockBalance as calculateTotalStockBalance,
  getExpiryAlerts,
  getReorderRecommendations,
  reverseInventoryTransaction as reverseTransaction,
  saveInventoryTransaction as saveTransaction
} from './inventory.js';
import { normalizeBusinessProfile } from '../config/businessTypes.js';

export const STORAGE_KEY = 'nexora_data';

export const seedData = {
  seedDataVersion: 2,
  company: { name: '', branch: '', businessType: 'generalRetail', featureOverrides: {}, onboardingComplete: false },
  users: [],
  employees: [],
  customers: [],
  suppliers: [],
  items: [],
  products: [],
  services: [],
  sales: [], creditSales: [], salesAdjustments: [], salesReturns: [], supplierReturns: [],
  purchaseOrders: [], goodsReceipts: [], storeRequests: [], storeIssues: [],
  storeTransfers: [], storeReturns: [], stockAdjustments: [], consumptions: [],
  stockBalances: [], stockMovements: [], openingBalances: [],
  tasks: [], messages: [], notifications: [], activities: [],
  stores: [{ id: 'STORE-001', name: 'Main Store' }],
  warehouses: [],
  categories: [
    { id: 'ITEM-CAT-1', code: 'ITEM-1', name: 'General', parent: '', description: '', state: 'Active' },
    { id: 'ITEM-CAT-2', code: 'ITEM-2', name: 'Raw Material', parent: '', description: '', state: 'Active' },
    { id: 'ITEM-CAT-3', code: 'ITEM-3', name: 'Finished Goods', parent: '', description: '', state: 'Active' },
    { id: 'ITEM-CAT-4', code: 'ITEM-4', name: 'Consumables', parent: '', description: '', state: 'Active' },
    { id: 'PROD-CAT-1', code: 'PROD-1', name: 'Manufactured', parent: '', description: '', state: 'Active' },
    { id: 'PROD-CAT-2', code: 'PROD-2', name: 'Resale', parent: '', description: '', state: 'Active' },
    { id: 'PROD-CAT-3', code: 'PROD-3', name: 'Packaged', parent: '', description: '', state: 'Active' }
  ],
  units: [
    { id: 'UOM-PIECE', code: 'PC', name: 'Piece', symbol: 'pc', dimension: 'Count', state: 'Active' },
    { id: 'UOM-BOX', code: 'BOX', name: 'Box', symbol: 'box', dimension: 'Count', state: 'Active' },
    { id: 'UOM-CARTON', code: 'CTN', name: 'Carton', symbol: 'ctn', dimension: 'Count', state: 'Active' },
    { id: 'UOM-KG', code: 'KG', name: 'Kilogram', symbol: 'kg', dimension: 'Mass', state: 'Active' },
    { id: 'UOM-GRAM', code: 'G', name: 'Gram', symbol: 'g', dimension: 'Mass', state: 'Active' },
    { id: 'UOM-LITER', code: 'L', name: 'Liter', symbol: 'L', dimension: 'Volume', state: 'Active' },
    { id: 'UOM-METER', code: 'M', name: 'Meter', symbol: 'm', dimension: 'Length', state: 'Active' },
    { id: 'UOM-PACK', code: 'PACK', name: 'Pack', symbol: 'pack', dimension: 'Count', state: 'Active' },
    { id: 'UOM-HOUR', code: 'HOUR', name: 'Hour', symbol: 'h', dimension: 'Time', state: 'Active' },
    { id: 'UOM-SERVICE', code: 'SERVICE', name: 'Service', symbol: 'service', dimension: 'Service', state: 'Active' }
  ],
  batches: [],
  serialNumbers: [],
  stockCounts: [],
  settings: { calendarMode: 'both' },
  permissions: { userOverrides: {} },
  systemLibrary: {}
};

const legacyDemoRecords = {
  customers: [{ id: 'CUS-001', code: 'CUS-00001', partyType: 'Organizational', organizationName: 'Addis Retail PLC', name: 'Addis Retail PLC', category: 'Corporate Customer', mobilePhone: '+251911123456', email: 'info@addisretail.com', tinNumber: 'TIN-100001', state: 'Active' }],
  suppliers: [{ id: 'SUP-001', code: 'SUP-00001', partyType: 'Organizational', organizationName: 'Ethio Supply PLC', name: 'Ethio Supply PLC', category: 'Local Supplier', mobilePhone: '+251911654321', email: 'supply@ethio.example', tinNumber: 'TIN-200001', state: 'Active' }],
  items: [{ id: 'ITEM-001', code: 'ITEM-00001', name: 'Printer Paper A4', localCode: 'PPR-A4', internationalCode: 'A4-80G', category: 'Consumables', uom: 'Box', cost: 450, sellingPrice: 520, tax: 'VAT 15%', state: 'Active', minimumStock: 10, maximumStock: 100, reorderLevel: 20, registrationDate: '2026-01-10' }],
  products: [{ id: 'PROD-001', code: 'PROD-00001', name: 'Office Chair', localCode: 'CHR-01', internationalCode: 'CHR-ERG-01', category: 'Packaged', uom: 'Piece', cost: 8500, sellingPrice: 10500, tax: 'VAT 15%', state: 'Active' }],
  services: [{ id: 'SERV-001', code: 'SERV-00001', name: 'Annual Equipment Maintenance', category: 'Maintenance', uom: 'Service', cost: 3000, sellingPrice: 4500, tax: 'VAT 15%', state: 'Active' }]
};

const arraySections = [
  'users', 'employees', 'customers', 'suppliers', 'items', 'products', 'services',
  'sales', 'creditSales', 'salesAdjustments', 'salesReturns', 'supplierReturns',
  'purchaseOrders', 'goodsReceipts', 'storeRequests', 'storeIssues', 'storeTransfers',
  'storeReturns', 'stockAdjustments', 'consumptions', 'stockBalances', 'stockMovements',
  'openingBalances', 'tasks', 'messages', 'notifications', 'activities', 'stores', 'warehouses',
  'categories', 'units', 'batches', 'serialNumbers', 'stockCounts'
];

function freshSeedData() {
  return JSON.parse(JSON.stringify(seedData));
}

function normalizeData(parsed) {
  const defaults = freshSeedData();
  const data = { ...defaults, ...parsed };
  const needsDemoCleanup = Number(parsed.seedDataVersion || 0) < seedData.seedDataVersion;
  if (needsDemoCleanup) {
    Object.entries(legacyDemoRecords).forEach(([section, samples]) => {
      data[section] = (Array.isArray(data[section]) ? data[section] : []).filter(record =>
        !samples.some(sample => {
          const sampleKeys = Object.keys(sample);
          const recordKeys = Object.keys(record || {});
          return recordKeys.length === sampleKeys.length &&
            sampleKeys.every(key => Object.prototype.hasOwnProperty.call(record, key) && record[key] === sample[key]);
        })
      );
    });
    data.seedDataVersion = seedData.seedDataVersion;
  }
  const invalidSections = [];
  arraySections.forEach(section => {
    if (parsed[section] !== undefined && !Array.isArray(parsed[section])) {
      invalidSections.push(section);
      data[section] = defaults[section];
    }
  });
  ['company', 'settings', 'permissions', 'systemLibrary'].forEach(section => {
    if (!data[section] || typeof data[section] !== 'object' || Array.isArray(data[section])) {
      if (parsed[section] !== undefined) invalidSections.push(section);
      data[section] = defaults[section];
    }
  });
  data.permissions.userOverrides = data.permissions.userOverrides &&
    typeof data.permissions.userOverrides === 'object' && !Array.isArray(data.permissions.userOverrides)
    ? data.permissions.userOverrides
    : {};
  data.company = normalizeBusinessProfile(parsed.company);
  if (!Array.isArray(parsed.categories)) {
    const legacyCategories = ['item', 'product'].flatMap(key =>
      Array.isArray(data.systemLibrary[key]?.categories) ? data.systemLibrary[key].categories : []
    );
    const knownNames = new Set(data.categories.map(category => String(category.name || '').toLowerCase()));
    data.categories = [
      ...data.categories,
      ...legacyCategories.filter(category => {
        const key = String(category.name || '').toLowerCase();
        if (!key || knownNames.has(key)) return false;
        knownNames.add(key);
        return true;
      })
    ];
  }
  const knownUnits = new Set((data.units || []).map(unit => String(unit.name || '').toLowerCase()));
  const legacyUnits = [...(data.items || []), ...(data.products || [])]
    .flatMap(item => [item.baseUnit, item.purchaseUnit, item.salesUnit, item.uom, item.unit])
    .filter(unit => typeof unit === 'string' && unit.trim());
  legacyUnits.forEach(name => {
    const normalized = name.trim();
    const key = normalized.toLowerCase();
    if (knownUnits.has(key)) return;
    knownUnits.add(key);
    const baseCode = normalized.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'UNIT';
    let code = baseCode;
    let suffix = 1;
    while (data.units.some(unit => String(unit.code || '').toLowerCase() === code.toLowerCase())) {
      code = `${baseCode}-${suffix++}`;
    }
    data.units.push({
      id: `LEGACY-UOM-${code}`,
      code,
      name: normalized,
      symbol: normalized,
      dimension: 'Other',
      state: 'Active'
    });
  });
  if (invalidSections.length) {
    console.error(`NEXORA LocalStorage data has invalid sections; defaults were used for: ${invalidSections.join(', ')}.`);
  }
  return data;
}

export function initializeData() {
  if (!localStorage.getItem(STORAGE_KEY)) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seedData));
  }
  return getData();
}

export function getData() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) return freshSeedData();
    const parsed = JSON.parse(stored);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      console.error('NEXORA LocalStorage data has an invalid top-level structure; using a fresh in-memory copy.');
      return freshSeedData();
    }
    const data = normalizeData(parsed);
    if (Number(parsed.seedDataVersion || 0) < data.seedDataVersion) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }
    return data;
  } catch (error) {
    console.error('NEXORA LocalStorage data could not be read; using a fresh in-memory copy.', error);
    return freshSeedData();
  }
}

export function saveData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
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
  const fresh = freshSeedData();
  saveData(fresh);
  return fresh;
}

export function getStockBalance(item, store = 'Main Store') {
  const data = getData();
  return calculateStockBalance(data, item, store);
}

export function getTotalStockBalance(item, data = getData()) {
  return calculateTotalStockBalance(data, item);
}

export function saveInventoryTransaction(section, record, effect = '') {
  const data = getData();
  const saved = saveTransaction(data, section, record, effect);
  saveData(data);
  return saved;
}

export function reverseInventoryTransaction(section, id, reason, effect = '') {
  const data = getData();
  const reversed = reverseTransaction(data, section, id, reason, effect);
  saveData(data);
  return reversed;
}

export function refreshNotifications() {
  const data = getData();
  const now = new Date();
  const notifications = [];
  getReorderRecommendations(data).forEach(item => notifications.push({
    id: `stock-${item.itemId}-${item.locationId}`,
    subject: 'Reorder alert',
    body: `${item.item} at ${item.store} is below its reorder level by ${item.shortageQuantity}.`,
    date: now.toISOString(),
    read: false
  }));
  getExpiryAlerts(data, now).filter(item => item.daysRemaining <= 30).forEach(item => notifications.push({
    id: `expiry-${item.itemId}-${item.locationId}-${item.batchNumber || 'unbatched'}`,
    subject: item.status === 'Expired' ? 'Expired stock' : 'Expiry alert',
    body: `${item.item}${item.batchNumber ? `, batch ${item.batchNumber}` : ''} at ${item.location} has ${item.quantity} expiring stock dated ${item.expiryDate}.`,
    date: now.toISOString(),
    read: false
  }));
  (data.tasks || []).filter(task => task.status !== 'Completed').forEach(task => {
    notifications.push({
      id: `task-${task.id}`,
      subject: 'Pending task',
      body: task.task,
      date: now.toISOString(),
      read: false
    });
  });
  data.notifications = notifications;
  saveData(data);
  return notifications;
}

function generateUniqueSuffix() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID().replace(/-/g, '');
  }
  if (globalThis.crypto?.getRandomValues) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function generateReferenceNumber(prefix = 'REF') {
  const date = new Date();
  const stamp = date.toISOString().slice(0, 10).replace(/-/g, '');
  return `${prefix}-${stamp}-${generateUniqueSuffix()}`;
}

export function generateTransactionId(prefix = 'TXN') {
  return `${prefix}-${generateUniqueSuffix()}`;
}

export function logActivity(description, moduleName = 'System', action = 'Action', reference = '') {
  const session = getSession();
  updateData('activities', current => [{
    id: generateReferenceNumber('ACT'),
    employeeName: session?.employeeName || 'System',
    username: session?.username || 'system',
    moduleName,
    description,
    action,
    reference,
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toLocaleTimeString()
  }, ...(current || [])]);
}

export function getSession() {
  try { return JSON.parse(sessionStorage.getItem('nexora_session')); } catch { return null; }
}

export function startSession(user) {
  const session = {
    username: user.username,
    employeeName: user.employeeName,
    role: user.role,
    ...(Array.isArray(user.roles) && user.roles.length ? { roles: user.roles } : {}),
    ...(user.businessType ? { businessType: user.businessType } : {}),
    ...(Array.isArray(user.assignedModules) ? { assignedModules: user.assignedModules } : {}),
    photo: user.photo || ''
  };
  sessionStorage.setItem('nexora_session', JSON.stringify(session));
  logActivity('User logged in', 'Security', 'Login');
  return session;
}

export function endSession() {
  logActivity('User logged out', 'Security', 'Logout');
  sessionStorage.removeItem('nexora_session');
}
