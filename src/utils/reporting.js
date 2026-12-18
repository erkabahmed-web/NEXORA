export const REPORTS = [
  { id: 'report-executive-dashboard', category: 'Management', title: 'Executive Dashboard', layout: 'dashboard' },
  { id: 'report-consolidated-business-performance', category: 'Management', title: 'Consolidated Business Performance', layout: 'dashboard' },
  { id: 'report-financial-position', category: 'Financial', title: 'Financial Position Report', layout: 'financial' },
  { id: 'report-inventory-stock', category: 'Inventory', title: 'Inventory & Stock Report', layout: 'analytical' }
];

export function reportById(id) {
  return REPORTS.find(report => report.id === id) || REPORTS[0];
}

export function numberValue(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function quantityValue(value, decimalPlaces = 3) {
  const number = numberValue(value);
  return number.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimalPlaces
  });
}

export function moneyValue(value, data, fallbackDecimals = 2) {
  const decimals = fallbackDecimals;
  const formatted = numberValue(value).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
  return `ETB ${formatted}`;
}

export function dateValue(row) {
  return String(
    row?.date || row?.voucherDate || row?.salesDate || row?.orderDate ||
    row?.receivingDate || row?.issueDate || row?.transferDate || row?.returnDate ||
    row?.adjustmentDate || row?.consumptionDate || row?.transactionDate || ''
  ).slice(0, 10);
}

export function inDateRange(row, from, to) {
  const date = dateValue(row);
  return (!from || (date && date >= from)) && (!to || (date && date <= to));
}

export function presetDates(preset) {
  const now = new Date();
  const local = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  if (preset === 'today') return [local(now), local(now)];
  if (preset === 'yesterday') {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return [local(yesterday), local(yesterday)];
  }
  if (preset === 'this-week') {
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay());
    return [local(start), local(now)];
  }
  if (preset === 'this-month') return [local(new Date(now.getFullYear(), now.getMonth(), 1)), local(now)];
  if (preset === 'this-year') return [local(new Date(now.getFullYear(), 0, 1)), local(now)];
  return ['', ''];
}

export function allSales(data) {
  const combined = [
    ...(data.salesVouchers || []).map(row => ({
      ...row,
      voucherNumber: row.voucherNumber || row.voucherNo || row.id,
      date: dateValue(row),
      customer: row.customer || row.customerName || 'Walk-in',
      salesType: /credit|direct bill/i.test(row.paymentMethod || '') ? 'Credit' : 'Cash',
      paymentMethod: row.paymentMethod || 'Cash',
      subtotal: numberValue(row.subtotal),
      discount: numberValue(row.discount),
      tax: numberValue(row.tax),
      grandTotal: numberValue(row.grandTotal),
      amountPaid: numberValue(row.amountPaid),
      outstanding: Math.max(0, numberValue(row.grandTotal) - numberValue(row.amountPaid))
    })),
    ...(data.sales || []).map(row => ({ ...row, voucherNumber: row.voucherId || row.reference || row.id, date: dateValue(row), customer: row.customer || 'Walk-in', salesType: 'Cash', grandTotal: numberValue(row.grandTotal || row.totalAmount), amountPaid: numberValue(row.amountPaid), outstanding: numberValue(row.outstanding) })),
    ...(data.creditSales || []).map(row => ({ ...row, voucherNumber: row.voucherId || row.reference || row.id, date: dateValue(row), customer: row.customer || 'Walk-in', salesType: 'Credit', grandTotal: numberValue(row.grandTotal || row.totalAmount), amountPaid: numberValue(row.amountPaid), outstanding: Math.max(0, numberValue(row.grandTotal || row.totalAmount) - numberValue(row.amountPaid)) }))
  ].filter(row => !/(cancel|void|draft)/i.test(String(row.status || '')));
  const unique = new Map();
  combined.forEach(row => {
    const key = String(row.voucherNumber || row.id || `${row.customer}-${row.date}-${row.grandTotal}`);
    if (!unique.has(key)) unique.set(key, row);
  });
  return [...unique.values()];
}

export function allPurchases(data) {
  return (data.purchaseOrders || []).filter(row => !/(cancel|void|draft)/i.test(String(row.status || ''))).map(row => ({
    ...row,
    voucherNumber: row.reference || row.id,
    date: dateValue(row),
    supplier: row.supplier || 'Unknown Supplier',
    subtotal: numberValue(row.subtotal),
    discount: numberValue(row.discount),
    tax: numberValue(row.tax),
    grandTotal: numberValue(row.grandTotal || row.totalAmount),
    amountPaid: numberValue(row.amountPaid),
    outstanding: numberValue(row.outstanding) || Math.max(0, numberValue(row.grandTotal || row.totalAmount) - numberValue(row.amountPaid))
  }));
}

export function stockCost(data, itemName) {
  const item = [...(data.items || []), ...(data.products || []), ...(data.services || [])]
    .find(row => row.name === itemName || row.code === itemName);
  return numberValue(item?.cost ?? item?.unitCost);
}

export function customerOutstanding(data, customerName) {
  return allSales(data)
    .filter(row => row.salesType === 'Credit' && (!customerName || row.customer === customerName))
    .reduce((sum, row) => sum + row.outstanding, 0);
}
