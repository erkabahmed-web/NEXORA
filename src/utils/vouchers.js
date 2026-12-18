import { getData, getSession, getCompanyCode as getAuthenticatedCompanyCode } from '../services/storage.js';

export const VOUCHER_PREFIXES = {
  'sales-vouchers': 'PV',
  'cash-sales': 'CS',
  'credit-sales': 'CRS',
  'sales-adjustment': 'SAD',
  'sales-return': 'SRT',
  'purchase-order': 'POV',
  'goods-receiving': 'GRV',
  'store-request': 'SRV',
  'store-issue': 'SIV',
  'store-transfer': 'STV',
  'store-return': 'SRT',
  'stock-adjustment': 'SAD',
  'item-consumption': 'ICV'
};

const VOUCHER_SEQUENCES_KEY = 'nexora_voucher_sequences';

const RECORD_SECTIONS = {
  'sales-vouchers': 'salesVouchers',
  'cash-sales': 'sales',
  'credit-sales': 'creditSales',
  'sales-adjustment': 'salesAdjustments',
  'sales-return': 'salesReturns',
  'purchase-order': 'purchaseOrders',
  'goods-receiving': 'goodsReceipts',
  'store-request': 'storeRequests',
  'store-issue': 'storeIssues',
  'store-transfer': 'storeTransfers',
  'store-return': 'storeReturns',
  'stock-adjustment': 'stockAdjustments',
  'item-consumption': 'consumptions'
};

export const getCompanyCode = (data = getData(), session = getSession()) =>
  getAuthenticatedCompanyCode(data, session);

export function getLoggedInEmployee(data = getData(), session = getSession()) {
  const employee = (data.employees || []).find(candidate =>
    String(candidate.username || '').toLowerCase() === String(session?.username || '').toLowerCase()
  );
  return {
    id: employee?.id || employee?.code || session?.username || '',
    name: employee?.fullName || employee?.name || session?.employeeName || session?.username || ''
  };
}

function readSequences() {
  const raw = localStorage.getItem(VOUCHER_SEQUENCES_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Voucher sequence data has an invalid format.');
    }
    return parsed;
  } catch (error) {
    throw new Error(`Voucher sequence data could not be read: ${error.message}`);
  }
}

function existingSequence(data, operation, companyCode, prefix) {
  const section = RECORD_SECTIONS[operation];
  const pattern = new RegExp(`^${prefix}-${companyCode}-(\\d{5,})$`);
  return (data[section] || []).reduce((maximum, record) => {
    const match = String(record.voucherNumber || record.reference || '').match(pattern);
    return match ? Math.max(maximum, Number(match[1])) : maximum;
  }, 0);
}

export function generateVoucherNumber(operation, options = {}) {
  const prefix = VOUCHER_PREFIXES[operation];
  if (!prefix) throw new Error(`No voucher prefix is configured for "${operation}".`);

  const data = options.data || getData();
  const companyCode = options.companyCode || getCompanyCode(data, options.session || getSession());
  const sequences = readSequences();
  const sequenceKey = `${companyCode}:${operation}`;
  const previous = Number(sequences[sequenceKey] || 1);
  const next = Math.max(
    Number.isSafeInteger(previous) && previous > 0 ? previous : 1,
    existingSequence(data, operation, companyCode, prefix) + 1
  );

  if (!Number.isSafeInteger(next) || next > 99999) {
    throw new Error(`The voucher sequence for ${operation} and ${companyCode} has exceeded five digits.`);
  }

  sequences[sequenceKey] = next + 1;
  localStorage.setItem(VOUCHER_SEQUENCES_KEY, JSON.stringify(sequences));
  return `${prefix}-${companyCode}-${String(next).padStart(5, '0')}`;
}

export const ETHIOPIAN_PAYMENT_METHODS = [
  'Cash',
  'Bank Transfer',
  'Bank Deposit',
  'Cheque',
  'Mobile Money',
  'Telebirr',
  'CBE Birr',
  'POS',
  'Other'
];

export function calculateOperationTotals(operation, lines, lineConfig = {}) {
  const quantityKey = lineConfig.quantityKey || 'quantity';
  const unitPriceKey = lineConfig.unitPriceKey;
  const discountKey = lineConfig.discountKey;
  const taxKey = lineConfig.taxKey;

  if (['stock-transfer', 'store-transfer', 'stock-adjustment', 'goods-receiving',
    'store-request', 'store-issue', 'store-return', 'item-consumption'].includes(operation)) {
    const quantity = (lines || []).reduce((sum, line) =>
      sum + Math.max(0, Number(line[quantityKey] ?? line.quantity ?? 0)), 0);
    const difference = operation === 'stock-adjustment'
      ? (lines || []).reduce((sum, line) =>
          sum + Number(line.physicalQuantity ?? 0) - Number(line.systemQuantity ?? 0), 0)
      : 0;
    return { quantity, difference };
  }

  const totals = (lines || []).reduce((result, line) => {
    const quantity = Math.max(0, Number(line[quantityKey] ?? line.quantity ?? 0));
    const unitPrice = unitPriceKey ? Math.max(0, Number(line[unitPriceKey] ?? 0)) : 0;
    const discount = discountKey ? Math.max(0, Number(line[discountKey] ?? 0)) : 0;
    const tax = taxKey ? Math.max(0, Number(line[taxKey] ?? 0)) : 0;
    const gross = quantity * unitPrice;
    const taxable = Math.max(0, gross - discount);

    if (['sales-return', 'store-return', 'sales-adjustment'].includes(operation)) {
      result.subtotal += taxable;
      result.discount += discount;
      result.tax += tax;
      result.total += taxable + tax;
      return result;
    }

    result.subtotal += gross;
    result.discount += discount;
    result.tax += tax;
    result.total += taxable + tax;
    return result;
  }, { subtotal: 0, discount: 0, tax: 0, total: 0 });

  return totals;
}
