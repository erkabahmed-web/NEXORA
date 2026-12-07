import { normalizeDuplicateKey } from './identifiers.js';

const POSTABLE_STATUSES = new Set(['Confirmed', 'Approved', 'Accepted']);
const FINAL_STATUSES = new Set(['Posted', 'Cancelled', 'Rejected', 'Reversed']);

function fail(message) {
  throw new Error(message);
}

function makeId(prefix) {
  const suffix = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${suffix}`;
}

function itemMatches(row, itemId, itemName) {
  if (itemId && row.itemId) return row.itemId === itemId;
  return row.item === itemName;
}

function locationMatches(row, location) {
  if (location.id && row.locationId) return row.locationId === location.id;
  const name = location.name;
  return row.store === name || row.warehouse === name || row.location === name;
}

function findItem(data, itemId, itemValue, allowInactive = false) {
  const items = [...(data.items || []), ...(data.products || [])];
  const item = (itemId && items.find(row => row.id === itemId || row.code === itemId)) || items.find(row =>
    row.id === itemValue ||
    row.code === itemValue ||
    row.name === itemValue
  );
  if (!item) fail('Select an existing item or product.');
  if (!allowInactive && [item.state, item.status].some(status => ['Inactive', 'Archived'].includes(status))) {
    fail('Inactive or archived inventory records cannot be used for new transactions.');
  }
  return item;
}

function findLocation(data, id, value, allowInactive = false) {
  const locations = [
    ...(data.stores || []).map(row => ({ ...row, type: 'store' })),
    ...(data.warehouses || []).map(row => ({ ...row, type: 'warehouse' }))
  ];
  const location = locations.find(row => (id && row.id === id) || row.id === value || row.name === value);
  if (!location) fail('Select an existing store or warehouse.');
  if (!allowInactive && [location.status, location.state].some(status => ['Inactive', 'Archived'].includes(status))) fail('Inactive or archived stores and warehouses cannot receive stock movements.');
  return location;
}

function normalizeSupplier(data, record) {
  if (!record.supplier) return;
  const supplier = (data.suppliers || []).find(row =>
    row.id === record.supplierId || row.id === record.supplier ||
    row.code === record.supplier || row.name === record.supplier || row.organizationName === record.supplier
  );
  if (!supplier) fail('Select an existing supplier.');
  record.supplierId = supplier.id || supplier.code;
  record.supplier = supplier.name || supplier.organizationName || supplier.code;
}

function toQuantity(value, label) {
  if (value === '' || value === null || value === undefined) fail(`${label} is required.`);
  const quantity = Number(value);
  if (!Number.isFinite(quantity) || quantity <= 0) fail(`${label} must be a positive number.`);
  return quantity;
}

function baseUnit(item) {
  return item.baseUnit || item.uom || item.unit || 'Piece';
}

function unitFactor(item, unit) {
  const base = baseUnit(item);
  if (!unit || unit === base) return 1;
  const factor = Number(item.unitConversions?.[unit] ??
    (item.purchaseUnit === unit ? item.purchaseUnitFactor : undefined) ??
    (item.salesUnit === unit ? item.salesUnitFactor : undefined));
  if (!Number.isFinite(factor) || factor <= 0) {
    fail(`No valid conversion from ${unit} to ${base} is configured for ${item.name || item.code}.`);
  }
  return factor;
}

function quantityInBase(item, record, quantity) {
  const unit = record.transactionUnit || baseUnit(item);
  return Number(quantity) * unitFactor(item, unit);
}

function toBaseQuantity(item, record, value, label, defaultUnit, allowZero = false) {
  if (value === '' || value === null || value === undefined) fail(`${label} is required.`);
  const quantity = Number(value);
  if (!Number.isFinite(quantity) || (allowZero ? quantity < 0 : quantity <= 0)) {
    fail(`${label} must be a ${allowZero ? 'non-negative' : 'positive'} number.`);
  }
  const unit = record.transactionUnit || defaultUnit || baseUnit(item);
  const factor = unitFactor(item, unit);
  record.transactionUnit = unit;
  record.transactionQuantity = quantity;
  record.unitConversionFactor = factor;
  return quantity * factor;
}

function stockQuantity(row) {
  const quantity = Number(row.quantity ?? 0);
  if (!Number.isFinite(quantity) || quantity < 0) fail(`Invalid stored stock balance for ${row.item || row.itemId || 'an item'}.`);
  return quantity;
}

function balanceRows(data, item, location, batchNumber) {
  const rows = (data.stockBalances || []).filter(row =>
    itemMatches(row, item.id || item.code, item.name || item.code) &&
    locationMatches(row, location) &&
    (!batchNumber || (row.batchNumber || '') === batchNumber)
  );
  rows.forEach(stockQuantity);
  return rows;
}

export function getStockBalance(data, itemValue, locationValue = 'Main Store', batchNumber = '') {
  const items = [...(data.items || []), ...(data.products || [])];
  const item = items.find(row => row.id === itemValue || row.code === itemValue || row.name === itemValue);
  const locations = [
    ...(data.stores || []).map(row => ({ ...row })),
    ...(data.warehouses || []).map(row => ({ ...row }))
  ];
  const location = locations.find(row => row.id === locationValue || row.name === locationValue) || { name: locationValue };
  return balanceRows(data, item || { id: '', code: '', name: itemValue }, location, batchNumber)
    .reduce((sum, row) => sum + Number(row.quantity || 0), 0);
}

export function getTotalStockBalance(data, itemValue) {
  const items = [...(data.items || []), ...(data.products || [])];
  const item = items.find(row => row.id === itemValue || row.code === itemValue || row.name === itemValue);
  if (!item) return 0;
  return (data.stockBalances || [])
    .filter(row => itemMatches(row, item.id || item.code, item.name || item.code))
    .reduce((sum, row) => sum + stockQuantity(row), 0);
}

function setBalance(data, item, location, batchNumber, delta, expiryDate = '', receivedAt = '') {
  const balances = data.stockBalances || (data.stockBalances = []);
  const itemId = item.id || item.code;
  const itemName = item.name || item.code;
  const matchingIndexes = balances.flatMap((row, index) =>
    itemMatches(row, itemId, itemName) &&
    locationMatches(row, location) &&
    (row.batchNumber || '') === (batchNumber || '')
      ? [index]
      : []
  );
  if (matchingIndexes.length > 1) {
    fail(`Duplicate stock balance records exist for ${itemName} at ${location.name}${batchNumber ? `, batch ${batchNumber}` : ''}.`);
  }
  const index = matchingIndexes[0] ?? -1;
  const before = index < 0 ? 0 : stockQuantity(balances[index]);
  const after = before + delta;
  if (after < 0) fail(`Insufficient stock at ${location.name}${batchNumber ? `, batch ${batchNumber}` : ''}.`);
  const nextRow = {
    ...(index < 0 ? {} : balances[index]),
    id: index < 0 ? makeId('BAL') : balances[index].id,
    itemId,
    item: itemName,
    locationId: location.id,
    locationType: location.type,
    location: location.name,
    storeId: location.type === 'store' ? location.id : '',
    store: location.type === 'store' ? location.name : '',
    warehouseId: location.type === 'warehouse' ? location.id : '',
    warehouse: location.type === 'warehouse' ? location.name : '',
    batchNumber: batchNumber || '',
    expiryDate: expiryDate || (index < 0 ? '' : balances[index].expiryDate || ''),
    firstReceivedAt: delta > 0 && (index < 0 || before === 0)
      ? receivedAt || new Date().toISOString().slice(0, 10)
      : index < 0 ? '' : balances[index].firstReceivedAt || '',
    quantity: after
  };
  if (index < 0) balances.push(nextRow);
  else balances[index] = nextRow;
  return { before, after };
}

function recordMovement(data, record, item, location, batchNumber, delta, before, after, transactionType, reference, transactionId = record.id) {
  const session = (() => {
    try { return JSON.parse(sessionStorage.getItem('nexora_session') || 'null'); } catch { return null; }
  })();
  data.stockMovements = [{
    id: makeId('MOV'),
    transactionId,
    reference,
    originalReference: record.reference,
    transactionType,
    itemId: item.id || item.code,
    item: item.name || item.code,
    storeId: location.type === 'store' ? location.id : '',
    store: location.type === 'store' ? location.name : '',
    warehouseId: location.type === 'warehouse' ? location.id : '',
    warehouse: location.type === 'warehouse' ? location.name : '',
    locationId: location.id,
    locationType: location.type,
    location: location.name,
    batchNumber: batchNumber || '',
    date: record.date || record.receivingDate || new Date().toISOString().slice(0, 10),
    received: Math.max(0, delta),
    issued: Math.max(0, -delta),
    signedQuantity: delta,
    balanceBefore: before,
    balanceAfter: after,
    balance: after,
    unitCost: Number(record.unitCost || record.cost || 0) / Number(record.unitConversionFactor || 1),
    transactionUnit: record.transactionUnit || baseUnit(item),
    transactionQuantity: Number(record.transactionQuantity || record.quantity || record.receivedQuantity || 0),
    unitConversionFactor: Number(record.unitConversionFactor || 1),
    expiryDate: record.expiryDate || '',
    reason: record.reversalReason || record.reason || '',
    createdBy: session?.employeeName || 'System Administrator',
    status: transactionType.startsWith('Reversal') ? 'Reversed' : 'Posted'
  }, ...(data.stockMovements || [])];
}

function movementFor(data, record, item, location, batchNumber, delta, type, reference, transactionId = record.id) {
  const { before, after } = setBalance(
    data,
    item,
    location,
    batchNumber,
    delta,
    record.expiryDate || '',
    record.date || record.receivingDate || record.transferDate || ''
  );
  recordMovement(data, record, item, location, batchNumber, delta, before, after, type, reference, transactionId);
}

function upsertBatch(data, record, item, location, receivedQuantity) {
  const batches = data.batches || (data.batches = []);
  const itemId = item.id || item.code;
  const existing = batches.find(batch =>
    batch.itemId === itemId &&
    batch.batchNumber === record.batchNumber &&
    batch.locationId === location.id
  );
  if (existing && existing.expiryDate && record.expiryDate && existing.expiryDate !== record.expiryDate) {
    fail(`Batch ${record.batchNumber} already has a different expiry date.`);
  }
  const grnReferences = [...new Set([...(existing?.grnReferences || []), ...(record.purchaseReference ? [record.reference] : [])])];
  const next = {
    ...(existing || {}),
    id: existing?.id || makeId('BATCH'),
    itemId,
    item: item.name || item.code,
    batchNumber: record.batchNumber,
    supplierId: record.supplierId || '',
    supplier: record.supplier || '',
    grnReference: existing?.grnReference || (record.purchaseReference ? record.reference : ''),
    openingReference: existing?.openingReference || (!record.purchaseReference ? record.reference : ''),
    grnReferences,
    receivingDate: existing?.receivingDate || record.receivingDate || record.date || new Date().toISOString().slice(0, 10),
    expiryDate: record.expiryDate || existing?.expiryDate || '',
    locationId: location.id,
    location: location.name,
    receivedQuantity: Number(existing?.receivedQuantity || 0) + receivedQuantity,
    status: 'Active'
  };
  if (existing) batches[batches.indexOf(existing)] = next;
  else batches.unshift(next);
  return next;
}

export function getBatchRecords(data) {
  return (data.batches || []).map(batch => {
    const availableQuantity = (data.stockBalances || [])
      .filter(balance => balance.itemId === batch.itemId &&
        balance.locationId === batch.locationId &&
        balance.batchNumber === batch.batchNumber)
      .reduce((sum, balance) => sum + stockQuantity(balance), 0);
    return { ...batch, availableQuantity };
  });
}

export function getExpiryAlerts(data, asOf = new Date()) {
  const inventory = [...(data.items || []), ...(data.products || [])];
  const tracked = new Map(inventory
    .filter(item => item.expiryTracked || ['expiry', 'batch-expiry'].includes(String(item.trackingMethod || '').toLowerCase()))
    .map(item => [item.id || item.code, item]));
  return (data.stockBalances || []).flatMap(balance => {
    const item = tracked.get(balance.itemId);
    if (!item || !balance.expiryDate || stockQuantity(balance) <= 0) return [];
    const expiry = new Date(`${balance.expiryDate}T23:59:59`);
    if (!Number.isFinite(expiry.getTime())) return [];
    const daysRemaining = Math.ceil((expiry.getTime() - asOf.getTime()) / 86400000);
    if (daysRemaining > 90) return [];
    return [{
      itemId: item.id || item.code,
      item: item.name || item.code,
      batchNumber: balance.batchNumber || '',
      quantity: stockQuantity(balance),
      expiryDate: balance.expiryDate,
      date: balance.expiryDate,
      daysRemaining,
      status: daysRemaining < 0 ? 'Expired' : daysRemaining <= 30 ? 'Within 30 days' : daysRemaining <= 60 ? 'Within 60 days' : 'Within 90 days',
      locationId: balance.locationId,
      location: balance.location || balance.store || balance.warehouse || ''
    }];
  });
}

export function getReorderRecommendations(data) {
  const locations = [
    ...(data.stores || []).filter(location => location.status !== 'Inactive' && location.state !== 'Inactive'),
    ...(data.warehouses || []).filter(location => location.status !== 'Inactive' && location.state !== 'Inactive')
  ];
  return [...(data.items || []), ...(data.products || [])].flatMap(item => {
    if (item.state === 'Inactive' || item.state === 'Archived' || item.status === 'Archived') return [];
    const reorderLevel = Math.max(0, Number(item.reorderLevel ?? item.minimumStock ?? 0));
    if (!Number.isFinite(reorderLevel) || reorderLevel <= 0) return [];
    return locations.flatMap(location => {
      const availableQuantity = getStockBalance(data, item.id || item.code, location.id);
      const shortageQuantity = Math.max(0, reorderLevel - availableQuantity);
      if (!shortageQuantity) return [];
      const maximumStock = Number(item.maximumStock || 0);
      return [{
        itemId: item.id || item.code,
        item: item.name || item.code,
        code: item.code || '',
        locationId: location.id,
        store: location.name,
        availableQuantity,
        reorderLevel,
        shortageQuantity,
        suggestedQuantity: maximumStock > reorderLevel ? Math.max(shortageQuantity, maximumStock - availableQuantity) : shortageQuantity
      }];
    });
  });
}

function serialList(value) {
  const serials = (Array.isArray(value) ? value : String(value || '').split(/[\n,;]+/))
    .map(serial => String(serial).trim())
    .filter(Boolean);
  const unique = new Set(serials.map(serial => serial.toLowerCase()));
  if (unique.size !== serials.length) fail('Serial numbers must be unique within the transaction.');
  return serials;
}

function registerSerials(data, record, item, location, quantity) {
  if (!Number.isInteger(quantity)) fail('Serial-tracked quantities must be whole base units.');
  const serials = serialList(record.serialNumbers);
  if (serials.length !== quantity) fail(`Enter exactly ${quantity} serial number(s) for this transaction.`);
  const rows = data.serialNumbers || (data.serialNumbers = []);
  const itemId = item.id || item.code;
  const duplicate = serials.find(serial => rows.some(row =>
    row.itemId === itemId && String(row.serialNumber).toLowerCase() === serial.toLowerCase()
  ));
  if (duplicate) fail(`Serial number ${duplicate} is already registered for this item.`);
  const registered = serials.map(serialNumber => ({
    id: makeId('SER'),
    itemId,
    item: item.name || item.code,
    serialNumber,
    batchNumber: record.batchNumber || '',
    receivingReference: record.purchaseReference ? record.reference : '',
    openingReference: record.stockEffect === 'opening' ? record.reference : '',
    adjustmentReference: record.stockEffect === 'adjust' ? record.reference : '',
    locationId: location.id,
    location: location.name,
    status: 'In Stock',
    lastTransactionReference: record.reference
  }));
  data.serialNumbers = [...registered, ...rows];
  return registered;
}

function selectSerials(data, record, item, location, quantity, status, expectedReference = '') {
  if (!Number.isInteger(quantity)) fail('Serial-tracked quantities must be whole base units.');
  const serials = serialList(record.serialNumbers);
  if (serials.length !== quantity) fail(`Enter exactly ${quantity} serial number(s) for this transaction.`);
  const rows = data.serialNumbers || [];
  const itemId = item.id || item.code;
  const selected = serials.map(serial => {
    const row = rows.find(candidate =>
      candidate.itemId === itemId && String(candidate.serialNumber).toLowerCase() === serial.toLowerCase()
    );
    if (!row) fail(`Serial number ${serial} is not registered for this item.`);
    if (row.status !== status) fail(`Serial number ${serial} is not available in status ${status}.`);
    if (row.locationId !== location.id) fail(`Serial number ${serial} is not at ${location.name}.`);
    if (record.batchNumber && row.batchNumber !== record.batchNumber) fail(`Serial number ${serial} does not belong to batch ${record.batchNumber}.`);
    if (expectedReference && row.lastTransactionReference !== expectedReference) fail(`Serial number ${serial} does not match the referenced transaction.`);
    return row;
  });
  return selected;
}

function saveSerialState(record, rows) {
  record.serialPreviousStates = rows.map(row => ({
    serialNumber: row.serialNumber,
    status: row.status,
    locationId: row.locationId,
    location: row.location,
    batchNumber: row.batchNumber,
    lastTransactionReference: row.lastTransactionReference
  }));
}

function updateSerialRows(data, rows, patch) {
  const selected = new Set(rows.map(row => row.id));
  data.serialNumbers = (data.serialNumbers || []).map(row => selected.has(row.id) ? { ...row, ...patch } : row);
}

function restoreSerialState(data, states) {
  if (!Array.isArray(states)) return;
  data.serialNumbers = (data.serialNumbers || []).map(row => {
    const previous = states.find(state => state.serialNumber === row.serialNumber);
    return previous ? { ...row, ...previous } : row;
  });
}

function postOutbound(data, record, item, location, quantity, type, reference) {
  const currentRows = balanceRows(data, item, location, '');
  const rotation = String(item.stockRotationMethod || 'FIFO').toUpperCase();
  const tracking = String(item.trackingMethod || 'none').toLowerCase();
  const tracksLots = ['batch', 'lot', 'expiry', 'batch-expiry', 'serial'].includes(tracking);
  if (tracking === 'serial') {
    const serials = selectSerials(data, record, item, location, quantity, 'In Stock');
    saveSerialState(record, serials);
    const groups = new Map();
    serials.forEach(serial => {
      const batchNumber = serial.batchNumber || '';
      groups.set(batchNumber, [...(groups.get(batchNumber) || []), serial]);
    });
    const allocations = [...groups.entries()].map(([batchNumber, group]) => ({
      batchNumber,
      quantity: group.length,
      expiryDate: currentRows.find(row => row.batchNumber === batchNumber)?.expiryDate || '',
      serials: group
    }));
    allocations.forEach(allocation => movementFor(data, record, item, location, allocation.batchNumber, -allocation.quantity, type, reference));
    if (type !== 'transfer') {
      const status = type === 'sale' ? 'Sold' : type === 'issue' ? 'Issued' : type === 'consume' ? 'Consumed' : 'Returned to Supplier';
      updateSerialRows(data, serials, { status, lastTransactionReference: record.reference });
    }
    return allocations;
  }
  const batches = currentRows
    .filter(row => Number(row.quantity || 0) > 0 && row.batchNumber)
    .sort((a, b) => {
      if (tracksLots && rotation === 'FEFO') {
        const expiryOrder = String(a.expiryDate || '9999-12-31').localeCompare(String(b.expiryDate || '9999-12-31'));
        if (expiryOrder) return expiryOrder;
      }
      return String(a.firstReceivedAt || '').localeCompare(String(b.firstReceivedAt || '')) ||
        String(a.batchNumber).localeCompare(String(b.batchNumber));
    });
  const total = currentRows.reduce((sum, row) => sum + stockQuantity(row), 0);
  if (total < quantity) fail(`Insufficient stock at ${location.name}. Available: ${total}.`);
  let remaining = quantity;
  if (record.batchNumber) {
    const batchRows = balanceRows(data, item, location, record.batchNumber);
    const batchBalance = batchRows.reduce((sum, row) => sum + stockQuantity(row), 0);
    if (batchBalance < quantity) fail(`Insufficient stock in batch ${record.batchNumber}. Available: ${batchBalance}.`);
    movementFor(data, record, item, location, record.batchNumber, -quantity, type, reference);
    return [{ batchNumber: record.batchNumber, quantity, expiryDate: batchRows[0]?.expiryDate || '' }];
  }
  const allocations = [];
  for (const row of batches) {
    if (remaining <= 0) break;
    const quantityFromBatch = Math.min(remaining, stockQuantity(row));
    movementFor(data, record, item, location, row.batchNumber, -quantityFromBatch, type, reference);
    allocations.push({ batchNumber: row.batchNumber, quantity: quantityFromBatch, expiryDate: row.expiryDate || '' });
    remaining -= quantityFromBatch;
  }
  if (remaining > 0) {
    movementFor(data, record, item, location, '', -remaining, type, reference);
    allocations.push({ batchNumber: '', quantity: remaining, expiryDate: '' });
  }
  return allocations;
}

function hasPosting(data, record) {
  const transactionId = normalizeDuplicateKey(record.id);
  const reference = normalizeDuplicateKey(record.reference);
  return !!record.postedAt || (data.stockMovements || []).some(row =>
    (transactionId && normalizeDuplicateKey(row.transactionId) === transactionId) ||
    (reference && normalizeDuplicateKey(row.reference) === reference)
  );
}

function matchesReference(row, reference) {
  const key = normalizeDuplicateKey(reference);
  return key && (normalizeDuplicateKey(row.reference) === key || normalizeDuplicateKey(row.id) === key);
}

function validatePurchaseReceipt(data, record, item, quantity) {
  if (!record.purchaseReference) fail('Purchase order reference is required for goods receiving.');
  const order = (data.purchaseOrders || []).find(row => matchesReference(row, record.purchaseReference));
  if (!order) fail('Select an existing purchase order.');
  if (order.status === 'Cancelled') fail('Cannot receive goods against a cancelled purchase order.');
  if (!['Confirmed', 'Ordered', 'Received', 'Posted'].includes(order.status)) fail('Purchase order must be confirmed before receiving goods.');
  if ((order.supplierId && record.supplierId && order.supplierId !== record.supplierId) ||
      (!order.supplierId && order.supplier && record.supplier && order.supplier !== record.supplier)) {
    fail('Receiving supplier does not match the purchase order.');
  }
  const orderedItem = findItem(data, order.itemId, order.item);
  if ((orderedItem.id || orderedItem.code) !== (item.id || item.code)) fail('Received item does not match the purchase order.');
  if (!Number(record.unitCost)) record.unitCost = Number(order.unitCost || item.cost || item.costPrice || 0);
  const orderReferences = new Set([order.id, order.reference]);
  const previouslyReceived = (data.goodsReceipts || [])
    .filter(row => row.id !== record.id && orderReferences.has(row.purchaseReference) &&
      (row.status === 'Posted' || (row.status !== 'Reversed' && hasPosting(data, row))))
    .reduce((sum, row) => sum + Number(row.baseReceivedQuantity ?? quantityInBase(item, row, row.receivedQuantity || 0)), 0);
  const ordered = Number(order.baseQuantity ?? quantityInBase(orderedItem, order, toQuantity(order.quantity, 'Ordered quantity')));
  if (quantity > ordered - previouslyReceived) fail(`Receiving exceeds remaining ordered quantity (${Math.max(0, ordered - previouslyReceived)}).`);
}

function validateSalesReturn(data, record, item, quantity) {
  if (!record.salesReference) fail('Original sales reference is required.');
  const original = [...(data.sales || []), ...(data.creditSales || [])]
    .find(row => matchesReference(row, record.salesReference));
  if (!original) fail('Select an existing sale.');
  if (original.status !== 'Posted' && !hasPosting(data, original)) fail('Returns can only be posted against a posted sale.');
  const originalItem = findItem(data, original.itemId, original.item);
  if ((originalItem.id || originalItem.code) !== (item.id || item.code)) fail('Returned item does not match the original sale.');
  if (original.batchNumber && record.batchNumber && original.batchNumber !== record.batchNumber) fail('Returned batch does not match the original sale.');
  if (original.batchNumber && !record.batchNumber) record.batchNumber = original.batchNumber;
  const previouslyReturned = (data.salesReturns || [])
    .filter(row => row.id !== record.id && row.salesReference === record.salesReference &&
      (row.status === 'Posted' || (row.status !== 'Reversed' && hasPosting(data, row))))
    .reduce((sum, row) => sum + Number(row.baseQuantity ?? quantityInBase(item, row, row.quantity || 0)), 0);
  const sold = Number(original.baseQuantity ?? quantityInBase(originalItem, original, toQuantity(original.quantity, 'Original sale quantity')));
  if (quantity > sold - previouslyReturned) fail(`Return exceeds remaining sold quantity (${Math.max(0, sold - previouslyReturned)}).`);
}

function validateStoreReturn(data, record, item, quantity) {
  if (!record.issueReference) fail('Original store issue reference is required.');
  const issue = (data.storeIssues || []).find(row => matchesReference(row, record.issueReference));
  if (!issue) fail('Select an existing store issue.');
  if (issue.status !== 'Posted' && !hasPosting(data, issue)) fail('Returns can only be posted against a posted store issue.');
  const issuedItem = findItem(data, issue.itemId, issue.item);
  if ((issuedItem.id || issuedItem.code) !== (item.id || item.code)) fail('Returned item does not match the original issue.');
  if (issue.batchNumber && record.batchNumber && issue.batchNumber !== record.batchNumber) fail('Returned batch does not match the original issue.');
  if (issue.batchNumber && !record.batchNumber) record.batchNumber = issue.batchNumber;
  const previouslyReturned = (data.storeReturns || [])
    .filter(row => row.id !== record.id && row.issueReference === record.issueReference &&
      (row.status === 'Posted' || (row.status !== 'Reversed' && hasPosting(data, row))))
    .reduce((sum, row) => sum + Number(row.baseQuantity ?? quantityInBase(item, row, row.quantity || 0)), 0);
  const issued = Number(issue.baseQuantity ?? quantityInBase(issuedItem, issue, toQuantity(issue.issuedQuantity || issue.quantity, 'Issued quantity')));
  if (quantity > issued - previouslyReturned) fail(`Return exceeds remaining issued quantity (${Math.max(0, issued - previouslyReturned)}).`);
}

function validateStoreIssue(data, record, item, quantity) {
  if (!record.requestReference) return;
  const request = (data.storeRequests || []).find(row => matchesReference(row, record.requestReference));
  if (!request) fail('Select an existing store request.');
  if (request.status !== 'Approved') fail('The store request must be approved before issuing stock.');
  const requestedItem = findItem(data, request.itemId, request.item);
  if ((requestedItem.id || requestedItem.code) !== (item.id || item.code)) fail('Issued item does not match the store request.');
  const previouslyIssued = (data.storeIssues || [])
    .filter(row => row.id !== record.id && row.requestReference === record.requestReference &&
      (row.status === 'Posted' || (row.status !== 'Reversed' && hasPosting(data, row))))
    .reduce((sum, row) => sum + Number(row.baseQuantity ?? quantityInBase(item, row, row.issuedQuantity || row.quantity || 0)), 0);
  const requested = Number(request.baseQuantity ?? quantityInBase(requestedItem, request, toQuantity(request.quantity, 'Requested quantity')));
  if (quantity > requested - previouslyIssued) fail(`Issue exceeds remaining requested quantity (${Math.max(0, requested - previouslyIssued)}).`);
}

function normalizeRecord(data, record, effect, allowInactive = false) {
  const item = findItem(data, record.itemId, record.item, allowInactive);
  if (effect === 'transfer') {
    const source = findLocation(data, record.sourceStoreId || record.sourceLocationId, record.sourceStore || record.sourceLocation, allowInactive);
    const destination = findLocation(data, record.destinationStoreId || record.destinationLocationId, record.destinationStore || record.destinationLocation, allowInactive);
    if (source.id === destination.id || source.name === destination.name) fail('Source and destination must be different locations.');
    record.sourceStore = source.name;
    record.sourceStoreId = source.id;
    record.sourceLocationType = source.type;
    record.sourceLocation = source.name;
    record.destinationStore = destination.name;
    record.destinationStoreId = destination.id;
    record.destinationLocationType = destination.type;
    record.destinationLocation = destination.name;
    record.itemId = item.id || item.code;
    record.item = item.name || item.code;
    record.locationId = source.id;
    record.location = source.name;
    record.locationType = source.type;
    return { item, location: source, source, destination };
  }
  const locationValue = record.store || record.issuingStore || record.warehouse || record.location || 'Main Store';
  const locationId = record.storeId || record.issuingStoreId || record.warehouseId || record.locationId || record.issuingStore;
  const location = findLocation(data, locationId, locationValue, allowInactive);
  record.itemId = item.id || item.code;
  record.item = item.name || item.code;
  record.locationId = location.id;
  record.locationType = location.type;
  record.location = location.name;
  record.store = location.type === 'store' ? location.name : '';
  record.warehouse = location.type === 'warehouse' ? location.name : '';
  record.storeId = location.type === 'store' ? location.id : '';
  record.warehouseId = location.type === 'warehouse' ? location.id : '';
  return { item, location };
}

function applyEffect(data, record, effect, type, reference) {
  const { item, location, source, destination } = normalizeRecord(data, record, effect);
  record.stockEffect = effect;
  const tracking = String(item.trackingMethod || '').toLowerCase();
  if (tracking === 'none' && (record.batchNumber || record.expiryDate)) {
    fail('Batch and expiry values are not accepted for an item that is not configured for tracking.');
  }
  const defaultUnit = effect === 'receive' ? item.purchaseUnit : effect === 'sale' || effect === 'sales-return' ? item.salesUnit : baseUnit(item);
  const transactionUnit = record.transactionUnit || defaultUnit || baseUnit(item);
  const conversionFactor = unitFactor(item, transactionUnit);
  if (record.unitCost === '' || record.unitCost === undefined || record.unitCost === null) {
    const purchaseOrder = effect === 'receive'
      ? (data.purchaseOrders || []).find(order => matchesReference(order, record.purchaseReference))
      : null;
    record.unitCost = purchaseOrder?.unitCost !== undefined && purchaseOrder.unitCost !== ''
      ? Number(purchaseOrder.unitCost)
      : Number(item.cost ?? item.costPrice ?? 0) * conversionFactor;
  }
  const unitCost = Number(record.unitCost);
  if (!Number.isFinite(unitCost) || unitCost < 0) fail('Unit cost must be a non-negative number.');
  record.unitCost = unitCost;
  const received = effect === 'receive' ? toBaseQuantity(item, record, record.receivedQuantity, 'Received quantity', item.purchaseUnit) : 0;
  const damaged = effect === 'receive' ? Number(record.damagedQuantity || 0) : 0;
  const damagedBase = effect === 'receive' ? damaged * Number(record.unitConversionFactor || 1) : 0;
  if (!Number.isFinite(damaged) || damaged < 0 || damagedBase > received) fail('Damaged quantity must be between zero and received quantity.');

  if (effect === 'receive') validatePurchaseReceipt(data, record, item, received);
  if (effect === 'sale' || effect === 'issue' || effect === 'consume' || effect === 'supplier-return') {
    const rawQuantity = toQuantity(effect === 'issue' ? record.issuedQuantity || record.quantity : record.quantity, 'Quantity');
    const quantity = toBaseQuantity(item, record, rawQuantity, 'Quantity', effect === 'sale' ? item.salesUnit : baseUnit(item));
    record.baseQuantity = quantity;
    if (effect === 'issue') validateStoreIssue(data, record, item, quantity);
    postOutbound(data, record, item, location, quantity, type, reference);
  } else if (effect === 'receive') {
    record.baseReceivedQuantity = received;
    record.baseDamagedQuantity = damagedBase;
    record.acceptedQuantity = Number(record.receivedQuantity) - damaged;
    record.baseAcceptedQuantity = received - damagedBase;
    const tracking = String(item.trackingMethod || 'none').toLowerCase();
    const requiresBatch = ['batch', 'lot', 'expiry', 'batch-expiry'].includes(tracking);
    if (requiresBatch && !record.batchNumber) fail('Batch number is required for this tracking method.');
    if (['expiry', 'batch-expiry'].includes(tracking) && !record.expiryDate) fail('Expiry date is required for this tracking method.');
    if (record.batchNumber && ['batch', 'lot', 'expiry', 'batch-expiry', 'serial'].includes(tracking)) {
      upsertBatch(data, record, item, location, received);
    }
    if (tracking === 'serial') registerSerials(data, record, item, location, record.baseAcceptedQuantity);
    if (record.baseAcceptedQuantity > 0) movementFor(data, record, item, location, record.batchNumber || '', record.baseAcceptedQuantity, type, reference);
  } else if (effect === 'opening') {
    const quantity = toBaseQuantity(item, record, record.quantity, 'Opening quantity', baseUnit(item));
    record.baseQuantity = quantity;
    const tracking = String(item.trackingMethod || '').toLowerCase();
    const requiresBatch = ['batch', 'lot', 'expiry', 'batch-expiry'].includes(tracking);
    if (requiresBatch && !record.batchNumber) fail('Batch number is required for this tracking method.');
    if (['expiry', 'batch-expiry'].includes(tracking) && !record.expiryDate) fail('Expiry date is required for this tracking method.');
    if (record.batchNumber && requiresBatch) upsertBatch(data, record, item, location, quantity);
    if (tracking === 'serial') registerSerials(data, record, item, location, quantity);
    movementFor(data, record, item, location, record.batchNumber || '', quantity, type, reference);
  } else if (effect === 'return') {
    const quantity = toBaseQuantity(item, record, record.quantity, 'Returned quantity', baseUnit(item));
    record.baseQuantity = quantity;
    validateStoreReturn(data, record, item, quantity);
    if (String(item.trackingMethod || '').toLowerCase() === 'serial') {
      const issue = (data.storeIssues || []).find(row => matchesReference(row, record.issueReference));
      const serials = selectSerials(data, record, item, location, quantity, 'Issued', issue?.reference || issue?.id || record.issueReference);
      saveSerialState(record, serials);
      updateSerialRows(data, serials, {
        status: record.condition === 'Good' ? 'In Stock' : record.condition === 'Lost' ? 'Lost' : 'Damaged',
        locationId: location.id,
        location: location.name,
        lastTransactionReference: record.reference
      });
    }
    if (record.condition === 'Good') movementFor(data, record, item, location, record.batchNumber || '', quantity, type, reference);
  } else if (effect === 'sales-return') {
    const quantity = toBaseQuantity(item, record, record.quantity, 'Returned quantity', item.salesUnit);
    record.baseQuantity = quantity;
    validateSalesReturn(data, record, item, quantity);
    if (String(item.trackingMethod || '').toLowerCase() === 'serial') {
      const sale = [...(data.sales || []), ...(data.creditSales || [])].find(row => matchesReference(row, record.salesReference));
      const serials = selectSerials(data, record, item, location, quantity, 'Sold', sale?.reference || sale?.id || record.salesReference);
      saveSerialState(record, serials);
      updateSerialRows(data, serials, {
        status: record.condition === 'Good' ? 'In Stock' : 'Damaged',
        locationId: location.id,
        location: location.name,
        lastTransactionReference: record.reference
      });
    }
    if (record.condition === 'Good') movementFor(data, record, item, location, record.batchNumber || '', quantity, type, reference);
  } else if (effect === 'transfer') {
    const quantity = toBaseQuantity(item, record, record.quantity, 'Transfer quantity', baseUnit(item));
    record.baseQuantity = quantity;
    const allocations = postOutbound(data, record, item, source, quantity, type, reference);
    allocations.forEach(allocation => movementFor(
      data,
      { ...record, expiryDate: allocation.expiryDate || record.expiryDate || '' },
      item,
      destination,
      allocation.batchNumber,
      allocation.quantity,
      type,
      reference
    ));
    if (String(item.trackingMethod || '').toLowerCase() === 'serial') {
      updateSerialRows(data, allocations.flatMap(allocation => allocation.serials || []), {
        status: 'In Stock',
        locationId: destination.id,
        location: destination.name,
        lastTransactionReference: record.reference
      });
    }
  } else if (effect === 'adjust') {
    if (!String(record.reason || '').trim()) fail('Adjustment reason is required.');
    const physical = toBaseQuantity(item, record, record.physicalQuantity, 'Physical quantity', baseUnit(item), true);
    const system = getStockBalance(data, item.id || item.code, location.id, record.batchNumber || '');
    record.systemQuantity = system;
    record.physicalBaseQuantity = physical;
    record.difference = physical - system;
    const requiresBatch = ['batch', 'lot', 'expiry', 'batch-expiry'].includes(tracking);
    if (requiresBatch && !record.batchNumber) fail('Batch number is required for this tracked adjustment.');
    if (tracking === 'serial' && record.difference > 0) registerSerials(data, record, item, location, record.difference);
    if (tracking === 'serial' && record.difference < 0) {
      const serials = selectSerials(data, record, item, location, Math.abs(record.difference), 'In Stock');
      saveSerialState(record, serials);
      updateSerialRows(data, serials, { status: 'Adjusted Out', lastTransactionReference: record.reference });
    }
    if (record.difference !== 0) movementFor(data, record, item, location, record.batchNumber || '', record.difference, type, reference);
  }
  record.stockEffect = effect;
}

function saveInventoryTransactionMutable(data, section, input, effect = '') {
  const rows = data[section] || [];
  const current = rows.find(row => row.id === input.id);
  const transactionSections = [
    'sales', 'creditSales', 'salesAdjustments', 'salesReturns', 'supplierReturns', 'purchaseOrders',
    'goodsReceipts', 'storeRequests', 'storeIssues', 'storeTransfers', 'storeReturns',
    'stockAdjustments', 'consumptions', 'openingBalances'
  ];
  const allTransactions = transactionSections.flatMap(name => (data[name] || []).map(row => ({ section: name, row })));
  const record = { ...input };
  if (!record.id) fail('Transaction ID is required.');
  const status = record.status || 'Draft';
  if (!['Draft', 'Pending', 'In Progress', 'Confirmed', 'Approved', 'Accepted', 'Rejected', 'Ordered', 'Received', 'Completed', 'Outstanding', 'Paid', 'Cancelled', 'Posted', 'Reversed'].includes(status)) {
    fail(`Invalid transaction status: ${status}.`);
  }
  if (current && (FINAL_STATUSES.has(current.status) || hasPosting(data, current))) {
    fail('Posted or final transactions cannot be edited. Reverse the transaction and create a correction instead.');
  }
  if (current && section === 'purchaseOrders' && !['Draft', 'Pending'].includes(current.status)) {
    fail('Confirmed purchase orders cannot be edited.');
  }
  if (current?.status && current.status !== status) {
    const transitions = {
      Draft: new Set(['Pending', 'Confirmed', 'Approved', 'Accepted', 'Rejected', 'Cancelled']),
      Pending: new Set(['Confirmed', 'Approved', 'Accepted', 'Rejected', 'Cancelled']),
      'In Progress': new Set(['Confirmed', 'Approved', 'Accepted', 'Rejected', 'Cancelled']),
      Ordered: new Set(['Received', 'Cancelled']),
      Received: new Set(),
      Confirmed: new Set(),
      Approved: new Set(),
      Accepted: new Set(),
      Rejected: new Set(),
      Paid: new Set(),
      Outstanding: new Set()
    };
    if (!transitions[current.status]?.has(status)) fail(`Invalid status transition: ${current.status} to ${status}.`);
  }
  if (status === 'Cancelled' && current?.status && !['Draft', 'Pending'].includes(current.status)) {
    fail('Only draft or pending transactions can be cancelled.');
  }
  record.id = String(record.id || '').trim();
  record.reference = String(record.reference || '').trim();
  if (!record.id) fail('Transaction ID is required.');
  if (!record.reference) fail('Transaction reference is required.');
  const idKey = normalizeDuplicateKey(record.id);
  const referenceKey = normalizeDuplicateKey(record.reference);
  const duplicateId = allTransactions.some(entry => normalizeDuplicateKey(entry.row.id) === idKey &&
    !(entry.section === section && entry.row === current));
  if (duplicateId) fail('Duplicate transaction ID.');
  const duplicateReference = allTransactions.some(entry => normalizeDuplicateKey(entry.row.reference) === referenceKey &&
    !(entry.section === section && entry.row === current));
  if (duplicateReference) fail('Duplicate transaction reference.');
  if (status === 'Posted' || status === 'Reversed') fail(`${status} is assigned by the posting engine.`);
  if (record.item) {
    const item = findItem(data, record.itemId, record.item);
    record.itemId = item.id || item.code;
    record.item = item.name || item.code;
    if (section === 'purchaseOrders') {
      record.baseQuantity = toBaseQuantity(item, record, record.quantity, 'Ordered quantity', item.purchaseUnit);
    } else if (section === 'storeRequests') {
      record.baseQuantity = toBaseQuantity(item, record, record.quantity, 'Requested quantity', baseUnit(item));
    }
  } else if (['purchaseOrders', 'goodsReceipts', 'storeRequests', 'storeIssues', 'storeTransfers', 'storeReturns', 'stockAdjustments', 'consumptions', 'openingBalances', 'supplierReturns'].includes(section)) {
    fail('Item or product is required.');
  }
  if (['purchaseOrders', 'storeRequests'].includes(section)) toQuantity(record.quantity, 'Quantity');
  if (['purchaseOrders', 'supplierReturns'].includes(section) && !record.supplier) fail('Supplier is required.');
  if (['purchaseOrders', 'goodsReceipts', 'supplierReturns'].includes(section)) normalizeSupplier(data, record);

  record.status = status;
  if (effect && POSTABLE_STATUSES.has(status)) {
    if (effect === 'adjust' && status !== 'Approved') fail('Stock adjustments must be approved before posting.');
    if (effect === 'sales-return' && !['Accepted', 'Approved'].includes(status)) fail('Sales returns must be accepted before posting.');
    const itemValue = record.item;
    const itemId = record.itemId;
    const item = findItem(data, itemId, itemValue);
    const ref = record.reference;
    applyEffect(data, record, effect, effect, ref);
    record.status = 'Posted';
    record.approvalStatus = status;
    record.postedAt = new Date().toISOString();
    record.postedBy = (() => {
      try { return JSON.parse(sessionStorage.getItem('nexora_session') || 'null')?.employeeName || 'System Administrator'; } catch { return 'System Administrator'; }
    })();
    record.transactionId = record.id;
    if (!record.itemId) record.itemId = item.id || item.code;
    if (!record.item) record.item = item.name || item.code;
  }
  data[section] = current
    ? rows.map(row => row.id === record.id ? record : row)
    : [record, ...rows];
  return record;
}

export function saveInventoryTransaction(data, section, input, effect = '') {
  const working = JSON.parse(JSON.stringify(data));
  const record = saveInventoryTransactionMutable(working, section, input, effect);
  Object.assign(data, working);
  return record;
}

function reverseEffect(data, record, reason, reference) {
  const effect = record.stockEffect;
  record.reversalReason = reason;
  const { item, location, source, destination } = normalizeRecord(data, record, effect, true);
  const type = `Reversal: ${effect}`;
  const originalMovements = (data.stockMovements || []).filter(movement =>
    movement.transactionId === record.id && Number.isFinite(Number(movement.signedQuantity))
  );
  if (originalMovements.length) {
    originalMovements.forEach(movement => {
      const movementLocation = findLocation(
        data,
        movement.locationId || movement.storeId || movement.warehouseId,
        movement.location || movement.store || movement.warehouse,
        true
      );
      movementFor(data, record, item, movementLocation, movement.batchNumber || '', -Number(movement.signedQuantity), type, reference, reference);
    });
    if (record.serialPreviousStates) restoreSerialState(data, record.serialPreviousStates);
    else if (['receive', 'opening'].includes(effect) && String(item.trackingMethod || '').toLowerCase() === 'serial') {
      const serials = serialList(record.serialNumbers).map(serial => serial.toLowerCase());
      const registered = (data.serialNumbers || []).filter(row =>
        row.itemId === (item.id || item.code) &&
        (row.receivingReference === record.reference || row.openingReference === record.reference) &&
        serials.includes(String(row.serialNumber).toLowerCase())
      );
      updateSerialRows(data, registered, { status: 'Reversed', lastTransactionReference: reference });
    } else if (effect === 'adjust' && String(item.trackingMethod || '').toLowerCase() === 'serial') {
      const serials = serialList(record.serialNumbers).map(serial => serial.toLowerCase());
      const registered = (data.serialNumbers || []).filter(row =>
        row.itemId === (item.id || item.code) &&
        row.adjustmentReference === record.reference &&
        serials.includes(String(row.serialNumber).toLowerCase())
      );
      updateSerialRows(data, registered, { status: 'Reversed', lastTransactionReference: reference });
    }
    return;
  }
  const signed = (quantity, at) => movementFor(data, record, item, at, record.batchNumber || '', quantity, type, reference, reference);
  if (effect === 'receive' || effect === 'opening' || effect === 'return' || effect === 'sales-return') {
    let quantity = effect === 'receive' ? Number(record.acceptedQuantity ?? (Number(record.receivedQuantity || 0) - Number(record.damagedQuantity || 0)))
      : effect === 'opening' ? Number(record.quantity || 0)
        : Number(record.quantity || 0);
    if ((effect === 'return' || effect === 'sales-return') && record.condition && record.condition !== 'Good') quantity = 0;
    if (quantity) movementFor(data, record, item, location, record.batchNumber || '', -quantity, type, reference, reference);
  } else if (effect === 'sale' || effect === 'issue' || effect === 'consume' || effect === 'supplier-return') {
    const quantity = Number(record.quantity || record.issuedQuantity || 0);
    if (quantity) movementFor(data, record, item, location, record.batchNumber || '', quantity, type, reference, reference);
  } else if (effect === 'transfer') {
    const quantity = Number(record.quantity || 0);
    if (quantity) {
      movementFor(data, record, item, source, record.batchNumber || '', quantity, type, reference, reference);
      movementFor(data, record, item, destination, record.batchNumber || '', -quantity, type, reference, reference);
    }
  } else if (effect === 'adjust') {
    const delta = Number(record.difference || 0);
    if (delta) signed(-delta, location);
  }
  if (record.serialPreviousStates) restoreSerialState(data, record.serialPreviousStates);
}

function reverseInventoryTransactionMutable(data, section, id, reason, fallbackEffect = '') {
  if (!String(reason || '').trim()) fail('A reversal reason is required.');
  const rows = data[section] || [];
  const record = rows.find(row => row.id === id);
  if (!record || record.status === 'Reversed' || !hasPosting(data, record)) {
    fail('Only posted transactions can be reversed.');
  }
  record.stockEffect = record.stockEffect || fallbackEffect;
  if (!record.stockEffect) fail('This transaction has no stock movement to reverse.');
  const reference = makeId('REV');
  reverseEffect(data, record, reason.trim(), reference);
  record.status = 'Reversed';
  record.reversedAt = new Date().toISOString();
  record.reversalReference = reference;
  data[section] = rows.map(row => row.id === id ? record : row);
  return record;
}

export function reverseInventoryTransaction(data, section, id, reason, fallbackEffect = '') {
  const working = JSON.parse(JSON.stringify(data));
  const record = reverseInventoryTransactionMutable(working, section, id, reason, fallbackEffect);
  Object.assign(data, working);
  return record;
}
