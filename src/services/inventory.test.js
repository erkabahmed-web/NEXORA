import assert from 'node:assert/strict';
import test from 'node:test';
import { getBatchRecords, getExpiryAlerts, getReorderRecommendations, getStockBalance, reverseInventoryTransaction, saveInventoryTransaction } from './inventory.js';
import { getData, getTotalStockBalance as persistedTotalStockBalance, saveInventoryTransaction as persistTransaction, STORAGE_KEY } from './storage.js';

function createData() {
  return {
    items: [{ id: 'item-1', code: 'I-1', name: 'Paper' }],
    products: [],
    suppliers: [{ id: 'supplier-1', name: 'Supply Co' }],
    stores: [{ id: 'store-a', name: 'Store A' }, { id: 'store-b', name: 'Store B' }],
    warehouses: [{ id: 'warehouse-1', name: 'Warehouse 1' }],
    sales: [],
    creditSales: [],
    salesReturns: [],
    purchaseOrders: [],
    goodsReceipts: [],
    supplierReturns: [],
    openingBalances: [],
    storeIssues: [],
    storeTransfers: [],
    storeReturns: [],
    stockAdjustments: [],
    consumptions: [],
    stockBalances: [],
    stockMovements: []
  };
}

function transaction(id, extra = {}) {
  return {
    id,
    reference: id,
    item: 'item-1',
    store: 'store-a',
    quantity: 1,
    date: '2026-12-04',
    status: 'Confirmed',
    ...extra
  };
}

function balance(data, location, batch = '') {
  return getStockBalance(data, 'item-1', location, batch);
}

function assertBalancesMatchLedger(data) {
  const keys = new Set([
    ...(data.stockBalances || []).map(row => `${row.itemId}:${row.locationId}:${row.batchNumber || ''}`),
    ...(data.stockMovements || []).map(row => `${row.itemId}:${row.locationId}:${row.batchNumber || ''}`)
  ]);
  keys.forEach(key => {
    const balanceTotal = (data.stockBalances || [])
      .filter(row => `${row.itemId}:${row.locationId}:${row.batchNumber || ''}` === key)
      .reduce((sum, row) => sum + Number(row.quantity || 0), 0);
    const ledgerTotal = (data.stockMovements || [])
      .filter(row => `${row.itemId}:${row.locationId}:${row.batchNumber || ''}` === key)
      .reduce((sum, row) => sum + Number(row.signedQuantity || 0), 0);
    assert.equal(balanceTotal, ledgerTotal, `Ledger mismatch for ${key}`);
  });
}

test('opening balances post once and drafts do not affect stock', () => {
  const data = createData();
  saveInventoryTransaction(data, 'openingBalances', transaction('open-draft', { quantity: 100, status: 'Draft' }), 'opening');
  assert.equal(balance(data, 'store-a'), 0);

  saveInventoryTransaction(data, 'openingBalances', transaction('open-1', { quantity: 100 }), 'opening');
  assert.equal(balance(data, 'store-a'), 100);
  assert.equal(data.stockMovements.length, 1);
  assert.equal(data.stockMovements[0].signedQuantity, 100);
  assertBalancesMatchLedger(data);
});

test('partial receipts track accepted, damaged, and remaining ordered quantities', () => {
  const data = createData();
  saveInventoryTransaction(data, 'purchaseOrders', transaction('po-1', {
    quantity: 100,
    item: 'item-1',
    supplier: 'supplier-1',
    status: 'Confirmed'
  }));
  assert.throws(() => saveInventoryTransaction(data, 'purchaseOrders', {
    ...data.purchaseOrders[0],
    quantity: 120
  }), /cannot be edited/i);
  const first = transaction('grn-1', {
    purchaseReference: 'po-1',
    receivedQuantity: 60,
    damagedQuantity: 2,
    supplier: 'supplier-1',
    batchNumber: 'B-1'
  });
  saveInventoryTransaction(data, 'goodsReceipts', first, 'receive');
  assert.equal(data.goodsReceipts.find(row => row.id === 'grn-1').acceptedQuantity, 58);
  assert.equal(balance(data, 'store-a'), 58);

  saveInventoryTransaction(data, 'goodsReceipts', transaction('grn-2', {
    purchaseReference: 'po-1',
    receivedQuantity: 40,
    damagedQuantity: 0,
    supplier: 'supplier-1',
    batchNumber: 'B-2'
  }), 'receive');
  assert.equal(balance(data, 'store-a'), 98);
  assert.throws(() => saveInventoryTransaction(data, 'goodsReceipts', transaction('grn-3', {
    purchaseReference: 'po-1',
    receivedQuantity: 1,
    supplier: 'supplier-1'
  }), 'receive'), /exceeds remaining ordered quantity/i);
  assertBalancesMatchLedger(data);
});

test('sales only post when confirmed and duplicate posting is rejected', () => {
  const data = createData();
  saveInventoryTransaction(data, 'openingBalances', transaction('open-1', { quantity: 10 }), 'opening');
  const draftSale = transaction('sale-1', { quantity: 4, status: 'Draft' });
  saveInventoryTransaction(data, 'sales', draftSale, 'sale');
  assert.equal(balance(data, 'store-a'), 10);

  draftSale.status = 'Confirmed';
  saveInventoryTransaction(data, 'sales', draftSale, 'sale');
  assert.equal(balance(data, 'store-a'), 6);
  assert.throws(() => saveInventoryTransaction(data, 'sales', draftSale, 'sale'), /cannot be edited/i);
  assertBalancesMatchLedger(data);
});

test('draft status transitions, duplicate references, and insufficient stock are validated', () => {
  const data = createData();
  const draft = transaction('sale-1', { status: 'Draft' });
  saveInventoryTransaction(data, 'sales', draft, 'sale');
  draft.status = 'Pending';
  saveInventoryTransaction(data, 'sales', draft, 'sale');
  assert.throws(() => saveInventoryTransaction(data, 'sales', { ...draft, status: 'Draft' }, 'sale'), /invalid status transition/i);
  assert.throws(() => saveInventoryTransaction(data, 'sales', transaction('sale-2', {
    reference: 'sale-1',
    status: 'Draft'
  }), 'sale'), /duplicate transaction reference/i);
  assert.throws(() => saveInventoryTransaction(data, 'sales', transaction('sale-3', {
    quantity: 5
  }), 'sale'), /insufficient stock/i);
  assert.equal(balance(data, 'store-a'), 0);
  assert.equal(data.stockMovements.length, 0);
});

test('transaction references cannot be duplicated by changing case or whitespace', () => {
  const data = createData();
  saveInventoryTransaction(data, 'sales', transaction('sale-1', {
    reference: 'Sale Ref 1',
    status: 'Draft'
  }), 'sale');

  assert.throws(() => saveInventoryTransaction(data, 'creditSales', transaction('sale-2', {
    reference: '  sale   ref 1 ',
    status: 'Draft'
  }), 'sale'), /duplicate transaction reference/i);
});

test('transaction IDs cannot be duplicated by changing case or whitespace', () => {
  const data = createData();
  saveInventoryTransaction(data, 'sales', transaction('sale-1', {
    reference: 'SALE-REF-1',
    status: 'Draft'
  }), 'sale');

  assert.throws(() => saveInventoryTransaction(data, 'creditSales', transaction(' SALE-1 ', {
    reference: 'SALE-REF-2',
    status: 'Draft'
  }), 'sale'), /duplicate transaction ID/i);
});

test('posting is blocked when duplicate stored balance rows exist', () => {
  const data = createData();
  data.stockBalances = [
    { id: 'balance-1', itemId: 'item-1', item: 'Paper', locationId: 'store-a', store: 'Store A', quantity: 3 },
    { id: 'balance-2', itemId: 'item-1', item: 'Paper', locationId: 'store-a', store: 'Store A', quantity: 4 }
  ];

  assert.throws(() => saveInventoryTransaction(data, 'openingBalances', transaction('open-1'), 'opening'), /duplicate stock balance records/i);
});

test('sales returns support partial quantities and do not restock damaged goods', () => {
  const data = createData();
  saveInventoryTransaction(data, 'openingBalances', transaction('open-1', { quantity: 20 }), 'opening');
  const sale = transaction('sale-1', { quantity: 10 });
  saveInventoryTransaction(data, 'sales', sale, 'sale');
  saveInventoryTransaction(data, 'salesReturns', transaction('return-1', {
    salesReference: 'sale-1',
    quantity: 3,
    condition: 'Good',
    status: 'Accepted'
  }), 'sales-return');
  saveInventoryTransaction(data, 'salesReturns', transaction('return-2', {
    salesReference: 'sale-1',
    quantity: 2,
    condition: 'Damaged',
    status: 'Accepted'
  }), 'sales-return');
  assert.equal(balance(data, 'store-a'), 13);
  assert.throws(() => saveInventoryTransaction(data, 'salesReturns', transaction('return-3', {
    salesReference: 'sale-1',
    quantity: 6,
    condition: 'Good',
    status: 'Accepted'
  }), 'sales-return'), /exceeds remaining sold quantity/i);
  assertBalancesMatchLedger(data);
});

test('issues, consumption, and supplier returns reduce stock', () => {
  const data = createData();
  saveInventoryTransaction(data, 'openingBalances', transaction('open-1', { quantity: 20 }), 'opening');
  saveInventoryTransaction(data, 'storeIssues', transaction('issue-1', { issuedQuantity: 2, issuingStore: 'store-a' }), 'issue');
  saveInventoryTransaction(data, 'consumptions', transaction('consume-1', { quantity: 3 }), 'consume');
  saveInventoryTransaction(data, 'supplierReturns', transaction('supplier-return-1', {
    quantity: 4,
    supplier: 'supplier-1',
    reason: 'Damaged on arrival'
  }), 'supplier-return');
  assert.equal(balance(data, 'store-a'), 11);
  assertBalancesMatchLedger(data);
});

test('transfers update both locations and write two linked ledger rows', () => {
  const data = createData();
  saveInventoryTransaction(data, 'openingBalances', transaction('open-1', { quantity: 100 }), 'opening');
  saveInventoryTransaction(data, 'storeTransfers', transaction('transfer-1', {
    sourceStore: 'store-a',
    destinationStore: 'store-b',
    quantity: 30
  }), 'transfer');
  assert.equal(balance(data, 'store-a'), 70);
  assert.equal(balance(data, 'store-b'), 30);
  const transferMovements = data.stockMovements.filter(row => row.reference === 'transfer-1');
  assert.equal(transferMovements.length, 2);
  assert.deepEqual(transferMovements.map(row => row.signedQuantity).sort((a, b) => a - b), [-30, 30]);
  assert.throws(() => saveInventoryTransaction(data, 'storeTransfers', transaction('transfer-2', {
    sourceStore: 'store-a',
    destinationStore: 'store-a',
    quantity: 1
  }), 'transfer'), /different locations/i);
  saveInventoryTransaction(data, 'storeTransfers', transaction('transfer-3', {
    sourceStore: 'store-a',
    destinationStore: 'warehouse-1',
    quantity: 5
  }), 'transfer');
  assert.equal(balance(data, 'store-a'), 65);
  assert.equal(balance(data, 'warehouse-1'), 5);
  assertBalancesMatchLedger(data);
});

test('store returns are capped by the original issue and only good items restock', () => {
  const data = createData();
  saveInventoryTransaction(data, 'openingBalances', transaction('open-1', { quantity: 10 }), 'opening');
  saveInventoryTransaction(data, 'storeIssues', transaction('issue-1', {
    issuedQuantity: 5,
    issuingStore: 'store-a'
  }), 'issue');
  saveInventoryTransaction(data, 'storeReturns', transaction('store-return-1', {
    issueReference: 'issue-1',
    quantity: 2,
    condition: 'Good'
  }), 'return');
  saveInventoryTransaction(data, 'storeReturns', transaction('store-return-2', {
    issueReference: 'issue-1',
    quantity: 2,
    condition: 'Damaged'
  }), 'return');
  assert.equal(balance(data, 'store-a'), 7);
  assert.throws(() => saveInventoryTransaction(data, 'storeReturns', transaction('store-return-3', {
    issueReference: 'issue-1',
    quantity: 2,
    condition: 'Good'
  }), 'return'), /exceeds remaining issued quantity/i);
  assertBalancesMatchLedger(data);
});

test('approved adjustments apply the physical-count difference and require a reason', () => {
  const data = createData();
  saveInventoryTransaction(data, 'openingBalances', transaction('open-1', { quantity: 20 }), 'opening');
  const adjustment = transaction('adjust-1', {
    systemQuantity: 999,
    physicalQuantity: 15,
    reason: 'Physical count',
    status: 'Approved'
  });
  saveInventoryTransaction(data, 'stockAdjustments', adjustment, 'adjust');
  assert.equal(data.stockAdjustments.find(row => row.id === 'adjust-1').systemQuantity, 20);
  assert.equal(balance(data, 'store-a'), 15);
  assert.equal(data.stockBalances.find(row => row.itemId === 'item-1').quantity, 15);
  assert.throws(() => saveInventoryTransaction(data, 'stockAdjustments', transaction('adjust-2', {
    physicalQuantity: 14,
    status: 'Approved'
  }), 'adjust'), /reason is required/i);
  assertBalancesMatchLedger(data);
});

test('items and products with the same name keep separate balances', () => {
  const data = createData();
  data.products.push({ id: 'product-1', code: 'P-1', name: 'Paper' });
  saveInventoryTransaction(data, 'openingBalances', transaction('item-opening', { quantity: 4 }), 'opening');
  saveInventoryTransaction(data, 'openingBalances', transaction('product-opening', {
    item: 'product-1',
    quantity: 9
  }), 'opening');
  assert.equal(getStockBalance(data, 'item-1', 'store-a'), 4);
  assert.equal(getStockBalance(data, 'product-1', 'store-a'), 9);
});

test('product variants sharing a group keep independent stock balances', () => {
  const data = createData();
  data.products = [
    { id: 'hoodie-small', name: 'Trail Hoodie', sku: 'HOODIE-S', variantGroupId: 'hoodie-group' },
    { id: 'hoodie-medium', name: 'Trail Hoodie', sku: 'HOODIE-M', variantGroupId: 'hoodie-group' }
  ];
  saveInventoryTransaction(data, 'openingBalances', transaction('open-hoodie-small', {
    itemId: 'hoodie-small', item: 'Trail Hoodie', quantity: 3
  }), 'opening');
  saveInventoryTransaction(data, 'openingBalances', transaction('open-hoodie-medium', {
    itemId: 'hoodie-medium', item: 'Trail Hoodie', quantity: 7
  }), 'opening');

  assert.equal(getStockBalance(data, 'hoodie-small', 'store-a'), 3);
  assert.equal(getStockBalance(data, 'hoodie-medium', 'store-a'), 7);
  assertBalancesMatchLedger(data);
});

test('purchase, receipt, and sales units convert to base stock without rewriting transaction quantities', () => {
  const data = createData();
  Object.assign(data.items[0], {
    baseUnit: 'Piece',
    purchaseUnit: 'Carton',
    purchaseUnitFactor: 12,
    salesUnit: 'Box',
    salesUnitFactor: 6
  });
  saveInventoryTransaction(data, 'purchaseOrders', transaction('po-units', {
    supplier: 'supplier-1',
    quantity: 2,
    status: 'Confirmed'
  }), '');
  saveInventoryTransaction(data, 'goodsReceipts', transaction('grn-units', {
    purchaseReference: 'po-units',
    supplier: 'supplier-1',
    receivedQuantity: 1,
    damagedQuantity: 0,
    status: 'Confirmed'
  }), 'receive');
  assert.equal(data.goodsReceipts[0].receivedQuantity, 1);
  assert.equal(data.goodsReceipts[0].transactionUnit, 'Carton');
  assert.equal(data.goodsReceipts[0].baseReceivedQuantity, 12);
  assert.equal(balance(data, 'store-a'), 12);

  saveInventoryTransaction(data, 'sales', transaction('sale-units', {
    quantity: 1,
    transactionUnit: 'Box'
  }), 'sale');
  assert.equal(data.sales[0].quantity, 1);
  assert.equal(data.sales[0].transactionUnit, 'Box');
  assert.equal(balance(data, 'store-a'), 6);
  assertBalancesMatchLedger(data);
});

test('batch metadata derives availability from balances and FEFO consumes the earliest expiry first', () => {
  const data = createData();
  Object.assign(data.items[0], { trackingMethod: 'batch-expiry', stockRotationMethod: 'FEFO', minimumStock: 2, reorderLevel: 8, maximumStock: 20 });
  saveInventoryTransaction(data, 'purchaseOrders', transaction('po-fefo', {
    supplier: 'supplier-1',
    quantity: 10,
    status: 'Confirmed'
  }), '');
  saveInventoryTransaction(data, 'goodsReceipts', transaction('grn-late', {
    purchaseReference: 'po-fefo',
    supplier: 'supplier-1',
    receivedQuantity: 5,
    batchNumber: 'LATE',
    expiryDate: '2027-01-30'
  }), 'receive');
  saveInventoryTransaction(data, 'goodsReceipts', transaction('grn-early', {
    purchaseReference: 'po-fefo',
    supplier: 'supplier-1',
    receivedQuantity: 5,
    batchNumber: 'EARLY',
    expiryDate: '2026-12-10'
  }), 'receive');
  assert.deepEqual(getBatchRecords(data).map(row => row.availableQuantity).sort((a,b)=>a-b), [5,5]);

  saveInventoryTransaction(data, 'sales', transaction('sale-fefo', { quantity: 6 }), 'sale');
  assert.equal(getStockBalance(data, 'item-1', 'store-a', 'EARLY'), 0);
  assert.equal(getStockBalance(data, 'item-1', 'store-a', 'LATE'), 4);
  assert.equal(getExpiryAlerts(data, new Date('2026-12-04T00:00:00')).length, 1);
  const recommendations=getReorderRecommendations(data);
  assert.equal(recommendations.find(row=>row.locationId==='store-a').shortageQuantity, 4);
  assert.equal(recommendations.find(row=>row.locationId==='store-a').suggestedQuantity, 16);
  assertBalancesMatchLedger(data);
});

test('serial tracking registers unique serials, updates status on sale, and restores them on accepted return', () => {
  const data = createData();
  data.items[0].trackingMethod = 'serial';
  saveInventoryTransaction(data, 'purchaseOrders', transaction('po-serial', {
    supplier: 'supplier-1',
    quantity: 3,
    status: 'Confirmed'
  }), '');
  saveInventoryTransaction(data, 'goodsReceipts', transaction('grn-serial', {
    purchaseReference: 'po-serial',
    supplier: 'supplier-1',
    receivedQuantity: 2,
    serialNumbers: 'SN-1, SN-2'
  }), 'receive');
  assert.equal(data.serialNumbers.length, 2);
  assert.throws(() => saveInventoryTransaction(data, 'goodsReceipts', transaction('grn-duplicate-serial', {
    purchaseReference: 'po-serial',
    supplier: 'supplier-1',
    receivedQuantity: 1,
    serialNumbers: 'SN-1'
  }), 'receive'), /already registered/i);

  saveInventoryTransaction(data, 'sales', transaction('sale-serial', {
    quantity: 1,
    serialNumbers: 'SN-1'
  }), 'sale');
  assert.equal(data.serialNumbers.find(row=>row.serialNumber==='SN-1').status, 'Sold');
  saveInventoryTransaction(data, 'salesReturns', transaction('return-serial', {
    salesReference: 'sale-serial',
    quantity: 1,
    serialNumbers: 'SN-1',
    condition: 'Good',
    status: 'Accepted'
  }), 'sales-return');
  assert.equal(data.serialNumbers.find(row=>row.serialNumber==='SN-1').status, 'In Stock');
  assert.equal(balance(data, 'store-a'), 2);
  assertBalancesMatchLedger(data);
});

test('batch balances remain distinct and outbound quantities allocate across batches', () => {
  const data = createData();
  saveInventoryTransaction(data, 'openingBalances', transaction('open-a', { quantity: 10, batchNumber: 'A' }), 'opening');
  saveInventoryTransaction(data, 'openingBalances', transaction('open-b', { quantity: 20, batchNumber: 'B' }), 'opening');
  saveInventoryTransaction(data, 'sales', transaction('sale-1', { quantity: 15 }), 'sale');
  assert.equal(balance(data, 'store-a', 'A'), 0);
  assert.equal(balance(data, 'store-a', 'B'), 15);
  assert.equal(data.stockMovements.filter(row => row.reference === 'sale-1').length, 2);
  assertBalancesMatchLedger(data);
});

test('transfers preserve batch identities at both locations and when reversed', () => {
  const data = createData();
  saveInventoryTransaction(data, 'openingBalances', transaction('open-a', { quantity: 10, batchNumber: 'A' }), 'opening');
  saveInventoryTransaction(data, 'openingBalances', transaction('open-b', { quantity: 10, batchNumber: 'B' }), 'opening');
  saveInventoryTransaction(data, 'storeTransfers', transaction('transfer-batches', {
    sourceStore: 'store-a',
    destinationStore: 'store-b',
    quantity: 15
  }), 'transfer');
  assert.equal(balance(data, 'store-a', 'A'), 0);
  assert.equal(balance(data, 'store-a', 'B'), 5);
  assert.equal(balance(data, 'store-b', 'A'), 10);
  assert.equal(balance(data, 'store-b', 'B'), 5);

  reverseInventoryTransaction(data, 'storeTransfers', 'transfer-batches', 'Wrong destination', 'transfer');
  assert.equal(balance(data, 'store-a'), 20);
  assert.equal(balance(data, 'store-b'), 0);
  assertBalancesMatchLedger(data);
});

test('reversals preserve the original transaction and cannot be repeated', () => {
  const data = createData();
  saveInventoryTransaction(data, 'openingBalances', transaction('open-1', { quantity: 20 }), 'opening');
  const sale = transaction('sale-1', { quantity: 5 });
  saveInventoryTransaction(data, 'sales', sale, 'sale');
  reverseInventoryTransaction(data, 'sales', 'sale-1', 'Entered in error', 'sale');
  assert.equal(data.sales[0].status, 'Reversed');
  assert.equal(balance(data, 'store-a'), 20);
  assert.throws(() => reverseInventoryTransaction(data, 'sales', 'sale-1', 'Again', 'sale'), /Only posted transactions/i);
  assert.equal(data.stockMovements.filter(row => row.transactionId.startsWith('REV-')).length, 1);
});

test('LocalStorage wrapper preserves posted balances across reloads without reposting', () => {
  const values = new Map([[STORAGE_KEY, JSON.stringify({
    ...createData(),
    company: {},
    users: [],
    employees: [],
    customers: [],
    items: [{ id: 'item-1', code: 'I-1', name: 'Paper' }],
    stores: [{ id: 'store-a', name: 'Store A' }]
  })]]);
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
  persistTransaction('openingBalances', transaction('persist-1', { quantity: 12, store: 'store-a' }), 'opening');
  assert.equal(getStockBalance(getData(), 'item-1', 'store-a'), 12);
  assert.equal(getData().stockMovements.filter(row => row.reference === 'persist-1').length, 1);
  assert.throws(() => persistTransaction('openingBalances', transaction('persist-1', { quantity: 12, store: 'store-a' }), 'opening'), /cannot be edited/i);
  assert.equal(getData().stockMovements.filter(row => row.reference === 'persist-1').length, 1);
});

test('invalid LocalStorage sections fall back to safe defaults and report the problem', () => {
  const values = new Map([[STORAGE_KEY, JSON.stringify({ items: 'not-an-array' })]]);
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
  const errors = [];
  const originalError = console.error;
  console.error = message => errors.push(message);
  try {
    const data = getData();
    assert.ok(Array.isArray(data.items));
    assert.deepEqual(data.items, []);
    assert.equal(persistedTotalStockBalance('ITEM-001', data), 0);
    assert.match(errors[0], /invalid sections/i);
  } finally {
    console.error = originalError;
  }
});
