export const STORAGE_KEY = 'nexora_data';

export const seedData = {
  company: { name: 'Erkab Store', branch: 'Main Branch' },
  users: [{ username: 'SYSTEM ADMIN', password: '123456789', employeeName: 'System Administrator', role: 'System Administrator', photo: '' }],
  employees: [{ id: 'EMP-001', code: 'EMP-00001', fullName: 'System Administrator', title: 'Mr.', firstName: 'System', lastName: 'Administrator', username: 'SYSTEM ADMIN', role: 'System Administrator', status: 'Active', state: 'Active', department: 'Administration', position: 'System Administrator', mobilePhone: '+251911000000' }],
  customers: [{ id: 'CUS-001', code: 'CUS-00001', partyType: 'Organizational', organizationName: 'Addis Retail PLC', name: 'Addis Retail PLC', category: 'Corporate Customer', mobilePhone: '+251911123456', email: 'info@addisretail.com', tinNumber: 'TIN-100001', state: 'Active' }],
  suppliers: [{ id: 'SUP-001', code: 'SUP-00001', partyType: 'Organizational', organizationName: 'Ethio Supply PLC', name: 'Ethio Supply PLC', category: 'Local Supplier', mobilePhone: '+251911654321', email: 'supply@ethio.example', tinNumber: 'TIN-200001', state: 'Active' }],
  items: [{ id: 'ITEM-001', code: 'ITEM-00001', name: 'Printer Paper A4', localCode: 'PPR-A4', internationalCode: 'A4-80G', category: 'Consumables', uom: 'Box', cost: 450, sellingPrice: 520, tax: 'VAT 15%', state: 'Active', minimumStock: 10, maximumStock: 100, reorderLevel: 20, registrationDate: '2026-01-10' }],
  products: [{ id: 'PROD-001', code: 'PROD-00001', name: 'Office Chair', localCode: 'CHR-01', internationalCode: 'CHR-ERG-01', category: 'Packaged', uom: 'Piece', cost: 8500, sellingPrice: 10500, tax: 'VAT 15%', state: 'Active' }],
  services: [{ id: 'SERV-001', code: 'SERV-00001', name: 'Annual Equipment Maintenance', category: 'Maintenance', uom: 'Service', cost: 3000, sellingPrice: 4500, tax: 'VAT 15%', state: 'Active' }],
  sales: [], creditSales: [], salesAdjustments: [], salesReturns: [],
  purchaseOrders: [], goodsReceipts: [], storeRequests: [], storeIssues: [],
  storeTransfers: [], storeReturns: [], stockAdjustments: [], consumptions: [],
  stockBalances: [], stockMovements: [], openingBalances: [],
  tasks: [], messages: [], notifications: [], activities: [],
  stores: [{ id: 'STORE-001', name: 'Main Store' }],
  settings: { calendarMode: 'both' },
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

export function initializeData() {
  if (!localStorage.getItem(STORAGE_KEY)) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seedData));
  }
  const data = getData();
  data.miscLibraries = { ...seedData.miscLibraries, ...(data.miscLibraries || {}) };
  if (!(data.users || []).some(user => String(user.username).toUpperCase() === 'SYSTEM ADMIN')) {
    data.users = [{ username: 'SYSTEM ADMIN', password: '123456789', employeeName: 'System Administrator', role: 'System Administrator', photo: '' }, ...(data.users || [])];
    saveData(data);
  } else {
    data.users = (data.users || []).map(user =>
      String(user.username).toUpperCase() === 'SYSTEM ADMIN'
        ? { ...user, password: '123456789', employeeName: 'System Administrator', role: 'System Administrator' }
        : user
    );
    saveData(data);
  }
  return getData();
}

export function getData() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return parsed && typeof parsed === 'object' ? { ...seedData, ...parsed } : { ...seedData };
  } catch {
    return { ...seedData };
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
  const fresh = JSON.parse(JSON.stringify(seedData));
  saveData(fresh);
  return fresh;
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
  (data.items || []).forEach(item => {
    const quantity = (data.stockBalances || [])
      .filter(row => row.item === (item.name || item.code))
      .reduce((sum, row) => sum + Number(row.quantity || 0), 0);
    if (Number(item.minimumStock || 0) > quantity) {
      notifications.push({
        id: `stock-${item.id || item.code}`,
        subject: 'Minimum stock alert',
        body: `${item.name} has low stock: ${quantity} remaining.`,
        date: now.toISOString(),
        read: false
      });
    }
    if (item.expiryDate) {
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

export function generateReferenceNumber(prefix = 'REF') {
  const date = new Date();
  const stamp = date.toISOString().slice(0, 10).replace(/-/g, '');
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${stamp}-${random}`;
}

export function logActivity(description, moduleName = 'System', action = 'Action', reference = '') {
  const session = getSession();
  updateData('activities', current => [{
    id: generateReferenceNumber('ACT'),
    employeeName: session?.employeeName || 'System Administrator',
    username: session?.username || 'SYSTEM ADMIN',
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
  const session = { username: user.username, employeeName: user.employeeName, role: user.role, photo: user.photo || '' };
  sessionStorage.setItem('nexora_session', JSON.stringify(session));
  logActivity('User logged in', 'Security', 'Login');
  return session;
}

export function endSession() {
  logActivity('User logged out', 'Security', 'Logout');
  sessionStorage.removeItem('nexora_session');
}
