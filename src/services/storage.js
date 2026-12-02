export const STORAGE_KEY = 'nexora_data';

export const seedData = {
  company: { name: 'Erkab Store', branch: 'Main Branch' },
  users: [],
  employees: [{ id: 'EMP-001', fullName: 'System Administrator', username: 'SYSTEM ADMIN', role: 'System Administrator', status: 'Active', department: 'Administration', position: 'System Administrator' }],
  customers: [], suppliers: [], items: [], products: [], services: [],
  sales: [], creditSales: [], salesAdjustments: [], salesReturns: [],
  purchaseOrders: [], goodsReceipts: [], storeRequests: [], storeIssues: [],
  storeTransfers: [], storeReturns: [], stockAdjustments: [], consumptions: [],
  stockBalances: [], stockMovements: [], openingBalances: [],
  tasks: [], messages: [], notifications: [], activities: [],
  stores: [{ id: 'STORE-001', name: 'Main Store' }],
  settings: { calendarMode: 'both' }
};

export function initializeData() {
  if (!localStorage.getItem(STORAGE_KEY)) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seedData));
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
