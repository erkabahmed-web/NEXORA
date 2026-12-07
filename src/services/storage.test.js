import assert from 'node:assert/strict';
import test from 'node:test';
import { generateReferenceNumber, getData, getSession, initializeData, saveData, seedData, startSession, STORAGE_KEY } from './storage.js';

function installLocalStorage() {
  const previous = globalThis.localStorage;
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
  return () => {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  };
}

function installSessionStorage() {
  const previous = globalThis.sessionStorage;
  const values = new Map();
  globalThis.sessionStorage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
  return () => {
    if (previous === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = previous;
  };
}

test('login session retains the user assigned business profile', () => {
  const restoreLocal = installLocalStorage();
  const restoreSession = installSessionStorage();
  try {
    const user = { username: 'electronics-user', role: 'Inventory Manager', businessType: 'electronics', assignedModules: ['dashboard', 'inventory'] };
    const session = startSession(user);
    assert.equal(session.businessType, 'electronics');
    assert.deepEqual(session.assignedModules, ['dashboard', 'inventory']);
    assert.equal(getSession().businessType, 'electronics');
  } finally {
    restoreSession();
    restoreLocal();
  }
});

test('legacy business data defaults to General Retail and keeps catalog and stock records', () => {
  const restore = installLocalStorage();
  try {
    const legacy = {
      company: { name: 'Existing Shop', branch: 'Central' },
      users: [{ username: 'owner', password: 'stored-secret', employeeName: 'Owner', role: 'Business Owner' }],
      items: [{ id: 'item-1', name: 'Item' }],
      products: [{ id: 'product-1', name: 'Product' }],
      stockBalances: [{ id: 'balance-1', itemId: 'item-1', quantity: 12 }]
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));
    const data = getData();
    assert.equal(data.company.businessType, 'generalRetail');
    assert.equal(data.company.onboardingComplete, true);
    assert.deepEqual(data.items, legacy.items);
    assert.deepEqual(data.products, legacy.products);
    assert.deepEqual(data.stockBalances, legacy.stockBalances);
    assert.equal(data.users[0].password, 'stored-secret');
  } finally {
    restore();
  }
});

test('initialization preserves the replacement owner account and existing records', () => {
  const restore = installLocalStorage();
  try {
    const fresh = JSON.parse(JSON.stringify(seedData));
    fresh.company = { name: 'New Business', branch: 'Main', businessType: 'clothing', featureOverrides: {}, onboardingComplete: true };
    fresh.users = [{ username: 'owner', password: 'owner-secret', employeeName: 'Business Owner', role: 'Business Owner' }];
    fresh.products = [{ id: 'variant-1', name: 'Jacket', sku: 'JACKET-S', variantGroupId: 'variant-1' }];
    fresh.stockBalances = [{ id: 'balance-1', itemId: 'variant-1', quantity: 7 }];
    saveData(fresh);

    const initialized = initializeData();
    assert.equal(initialized.users.length, 1);
    assert.equal(initialized.users[0].username, 'owner');
    assert.equal(initialized.users[0].password, 'owner-secret');
    assert.equal(initialized.products[0].variantGroupId, 'variant-1');
    assert.equal(initialized.stockBalances[0].quantity, 7);
  } finally {
    restore();
  }
});

test('fresh workspaces start without demo business records', () => {
  assert.deepEqual(seedData.users, []);
  assert.deepEqual(seedData.employees, []);
  assert.deepEqual(seedData.customers, []);
  assert.deepEqual(seedData.suppliers, []);
  assert.deepEqual(seedData.items, []);
  assert.deepEqual(seedData.products, []);
  assert.deepEqual(seedData.services, []);
});

test('generated references remain unique across a large batch', () => {
  const references = new Set(Array.from({ length: 5000 }, () => generateReferenceNumber('TEST')));
  assert.equal(references.size, 5000);
});

test('legacy cleanup removes only untouched built-in demo records and persists the migration', () => {
  const restore = installLocalStorage();
  try {
    const demoItem = {
      id: 'ITEM-001', code: 'ITEM-00001', name: 'Printer Paper A4', localCode: 'PPR-A4',
      internationalCode: 'A4-80G', category: 'Consumables', uom: 'Box', cost: 450,
      sellingPrice: 520, tax: 'VAT 15%', state: 'Active', minimumStock: 10,
      maximumStock: 100, reorderLevel: 20, registrationDate: '2026-01-10'
    };
    const demoProduct = {
      id: 'PROD-001', code: 'PROD-00001', name: 'Office Chair', localCode: 'CHR-01',
      internationalCode: 'CHR-ERG-01', category: 'Packaged', uom: 'Piece', cost: 8500,
      sellingPrice: 10500, tax: 'VAT 15%', state: 'Active'
    };
    const changedDemoProduct = { ...demoProduct, sellingPrice: 9900 };
    const fresh = JSON.parse(JSON.stringify(seedData));
    fresh.seedDataVersion = 1;
    fresh.items = [demoItem];
    fresh.products = [demoProduct, changedDemoProduct, { id: 'real-product', name: 'User Product' }];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));

    const data = getData();
    assert.deepEqual(data.items, []);
    assert.deepEqual(data.products, [changedDemoProduct, { id: 'real-product', name: 'User Product' }]);
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY));
    assert.equal(persisted.seedDataVersion, seedData.seedDataVersion);
    assert.deepEqual(persisted.products, data.products);
  } finally {
    restore();
  }
});
