import React, { useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from 'recharts';
import ProfessionalReportPreview from '../components/ProfessionalReportPreview';
import { getData, getSession } from '../services/storage';
import {
  allPurchases, allSales, dateValue, inDateRange, moneyValue, numberValue,
  presetDates, quantityValue, reportById, stockCost
} from '../utils/reporting';

function isPosted(row) {
  return !/(draft|cancel|void|rejected)/i.test(String(row?.status || ''));
}

function Field({ label, children }) {
  return <label className="erp-report-field"><span>{label}</span>{children}</label>;
}

function formatMoney(value, data) {
  return moneyValue(value, data);
}

function previousPeriod(from, to) {
  if (!from || !to) return ['', ''];
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) return ['', ''];
  const length = Math.floor((end - start) / 86400000) + 1;
  const previousEnd = new Date(start);
  previousEnd.setDate(previousEnd.getDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setDate(previousStart.getDate() - length + 1);
  const local = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return [local(previousStart), local(previousEnd)];
}

function safeRows(rows, search, sortKey, sortDir) {
  let result = rows;
  if (search) {
    const needle = search.toLowerCase();
    result = result.filter(row => JSON.stringify(row).toLowerCase().includes(needle));
  }
  if (!sortKey) return result;
  return [...result].sort((a, b) => {
    const left = a[sortKey];
    const right = b[sortKey];
    const comparison = typeof left === 'number' && typeof right === 'number'
      ? left - right
      : String(left ?? '').localeCompare(String(right ?? ''));
    return sortDir === 'asc' ? comparison : -comparison;
  });
}

function salesReturnValue(data, from, to) {
  return (data.salesReturns || [])
    .filter(row => isPosted(row) && inDateRange(row, from, to))
    .reduce((sum, row) => sum + numberValue(row.refundAmount || row.amount), 0);
}

function purchaseReturnValue(data, from, to) {
  return (data.storeReturns || [])
    .filter(row => isPosted(row) && inDateRange(row, from, to))
    .reduce((sum, row) => {
      const quantity = numberValue(row.quantity || row.returnedQuantity);
      const itemCost = stockCost(data, row.item);
      return sum + numberValue(row.refundAmount || row.value || quantity * itemCost);
    }, 0);
}

function performanceValues(data, from, to, branch = '') {
  const sales = allSales(data).filter(row => inDateRange(row, from, to)
    && (!branch || !row.branch || row.branch === branch));
  const purchases = allPurchases(data).filter(row => inDateRange(row, from, to)
    && (!branch || !row.branch || row.branch === branch));
  const grossSales = sales.reduce((sum, row) => sum + row.grandTotal, 0);
  const cashSales = sales.filter(row => row.salesType === 'Cash').reduce((sum, row) => sum + row.grandTotal, 0);
  const creditSales = sales.filter(row => row.salesType === 'Credit').reduce((sum, row) => sum + row.grandTotal, 0);
  const salesReturns = salesReturnValue(data, from, to);
  const netSales = Math.max(0, grossSales - salesReturns);
  const grossPurchases = purchases.reduce((sum, row) => sum + row.grandTotal, 0);
  const cashPurchases = purchases.filter(row => /cash/i.test(row.paymentMethod || '')).reduce((sum, row) => sum + row.grandTotal, 0);
  const creditPurchases = purchases.filter(row => /credit/i.test(row.paymentMethod || '')).reduce((sum, row) => sum + row.grandTotal, 0);
  const purchaseReturns = purchaseReturnValue(data, from, to);
  const netPurchases = Math.max(0, grossPurchases - purchaseReturns);
  const operatingExpenses = numberValue(data.expensesTotal);
  const otherExpenses = numberValue(data.otherExpensesTotal);
  const totalExpenses = operatingExpenses + otherExpenses;
  const grossProfit = netSales - netPurchases;
  const netProfit = grossProfit - totalExpenses;
  return {
    grossSales, cashSales, creditSales, salesReturns, netSales,
    grossPurchases, cashPurchases, creditPurchases, purchaseReturns, netPurchases,
    operatingExpenses, otherExpenses, totalExpenses, grossProfit, netProfit,
    grossMargin: netSales ? (grossProfit / netSales) * 100 : 0,
    netMargin: netSales ? (netProfit / netSales) * 100 : 0
  };
}

function inferColumns(rows, data, reportId) {
  if (!rows.length) return [];
  const quantityKeys = new Set([
    'quantity', 'openingStock', 'stockIn', 'stockOut', 'adjustments', 'closingStock',
    'returns', 'lowStockItems', 'outOfStockItems', 'totalProducts'
  ]);
  const monetaryKeys = new Set([
    'currentPeriod', 'previousPeriod', 'difference', 'unitCost', 'totalValue',
    'revenue', 'expenses', 'profit', 'debit', 'credit', 'balance', 'total'
  ]);
  return Object.keys(rows[0]).slice(0, 14).map(key => {
    const quantity = quantityKeys.has(key) || /stock|quantity|adjustment/i.test(key);
    const percentage = key === 'percentageChange';
    const monetary = !quantity && (monetaryKeys.has(key) || /(total|amount|paid|outstanding|cost|value|sales|purchases|debit|credit|receivable|payable)/i.test(key));
    return {
      key,
      label: key.replace(/([A-Z])/g, ' $1').replace(/^./, character => character.toUpperCase()),
      numeric: quantity || monetary,
      quantity,
      monetary,
      percentage,
      render: quantity
        ? row => quantityValue(row[key])
        : percentage
          ? row => row[key] === null ? 'N/A' : `${numberValue(row[key]).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}%`
        : monetary
          ? row => formatMoney(row[key], data)
          : undefined
    };
  });
}

function buildInventoryRows(data, from, to, category, product, branch) {
  const itemRecords = [...(data.items || []), ...(data.products || [])];
  const normalize = value => String(value ?? '').trim().toLowerCase();
  const findItem = row => itemRecords.find(candidate =>
    (row.itemId && candidate.id === row.itemId)
    || [candidate.id, candidate.code, candidate.name].some(value =>
      value && normalize(value) === normalize(row.item)
    )
  );
  const storeFor = value => (data.stores || []).find(store =>
    [store.id, store.code, store.name].some(identity => identity && normalize(identity) === normalize(value))
  );
  const locationMatches = row => {
    if (!branch) return true;
    const selectedStore = storeFor(branch);
    if (selectedStore) {
      return [selectedStore.id, selectedStore.code, selectedStore.name]
        .some(identity => identity && [row.storeId, row.store, row.branch].some(value => normalize(value) === normalize(identity)));
    }
    return [row.branch, row.store, row.storeId].some(value => normalize(value) === normalize(branch));
  };
  const displayName = row => findItem(row)?.name || row.item || '';
  const names = [...new Set([
    ...itemRecords.map(row => row.name).filter(Boolean),
    ...(data.stockBalances || []).map(displayName).filter(Boolean),
    ...(data.openingBalances || []).map(displayName).filter(Boolean),
    ...(data.stockMovements || []).map(displayName).filter(Boolean)
  ])];

  return names.map(name => {
    const item = itemRecords.find(record => normalize(record.name) === normalize(name))
      || itemRecords.find(record => normalize(record.code) === normalize(name));
    const matchesItem = row => item
      ? (row.itemId && row.itemId === item.id)
        || [item.id, item.code, item.name].some(value => value && normalize(value) === normalize(row.item))
      : normalize(row.item) === normalize(name);
    const currentBalances = (data.stockBalances || []).filter(row =>
      matchesItem(row) && locationMatches(row)
    );
    const closing = currentBalances.reduce((sum, row) => sum + numberValue(row.quantity), 0);
    const openingBalanceRows = (data.openingBalances || [])
      .filter(row => matchesItem(row) && (!from || dateValue(row) <= from) && locationMatches(row));
    const openingFromBalances = openingBalanceRows.reduce((sum, row) => sum + numberValue(row.quantity || row.beginningQuantity), 0);
    const openingReferences = new Set(openingBalanceRows.flatMap(row => [row.id, row.reference].filter(Boolean).map(String)));
    const isOpeningMovement = row => openingReferences.has(String(row.reference || ''))
      || /^\s*(beginning|opening) balance/i.test(String(row.description || ''));
    const beforePeriodMovements = (data.stockMovements || []).filter(row =>
      matchesItem(row) && from && dateValue(row) < from
      && locationMatches(row)
      && !isOpeningMovement(row)
      && !/(cancellation|cancelled|void)/i.test(row.description || '')
    );
    const openingMovementDelta = beforePeriodMovements
      .reduce((sum, row) => sum + numberValue(row.received) - numberValue(row.issued), 0);
    const openingAdjustments = (data.stockAdjustments || [])
      .filter(row => matchesItem(row) && isPosted(row) && (!from || dateValue(row) < from) && locationMatches(row))
      .reduce((sum, row) => sum + numberValue(row.physicalQuantity) - numberValue(row.systemQuantity), 0);

    const periodMovements = (data.stockMovements || []).filter(row =>
      matchesItem(row) && inDateRange(row, from, to)
      && locationMatches(row)
      && !isOpeningMovement(row)
    );
    const movementStockIn = periodMovements
      .filter(row => !/(cancellation|cancelled|void)/i.test(row.description || ''))
      .reduce((sum, row) => sum + numberValue(row.received), 0);
    const movementStockOut = periodMovements
      .filter(row => !/(cancellation|cancelled|void)/i.test(row.description || ''))
      .reduce((sum, row) => sum + numberValue(row.issued), 0);

    const adjustments = (data.stockAdjustments || [])
      .filter(row => matchesItem(row) && isPosted(row) && inDateRange(row, from, to) && locationMatches(row))
      .reduce((sum, row) => sum + numberValue(row.physicalQuantity) - numberValue(row.systemQuantity), 0);
    const returns = (data.storeReturns || [])
      .filter(row => matchesItem(row) && isPosted(row) && inDateRange(row, from, to) && locationMatches(row))
      .reduce((sum, row) => sum + numberValue(row.quantity), 0);
    const stockIn = movementStockIn + Math.max(0, adjustments);
    const stockOut = movementStockOut + Math.max(0, -adjustments);
    let openingStock = openingFromBalances + openingMovementDelta + openingAdjustments;
    let closingStock = openingStock + stockIn - stockOut;
    const today = new Date().toISOString().slice(0, 10);
    if (currentBalances.length && (!to || to >= today)) {
      closingStock = closing;
      openingStock = closingStock - stockIn + stockOut;
    }
    const currentValue = currentBalances.reduce((sum, row) =>
      sum + numberValue(row.totalCost ?? numberValue(row.quantity) * numberValue(row.unitCost || stockCost(data, name))), 0);
    const unitCost = currentBalances.length && closing !== 0
      ? currentValue / closing
      : numberValue(currentBalances[0]?.unitCost || stockCost(data, name));
    const minimum = numberValue(item?.minimumStock || item?.reorderLevel);
    const status = closingStock <= 0 ? 'Out of Stock' : closingStock <= minimum ? 'Low Stock' : 'Available';

    return {
      productName: name,
      category: item?.category || 'Uncategorized',
      openingStock,
      stockIn,
      stockOut,
      adjustments,
      closingStock,
      uom: item?.uom || item?.unit || currentBalances[0]?.uom || '',
      unitCost,
      totalValue: currentBalances.length && (!to || to >= today)
        ? currentValue
        : closingStock * unitCost,
      returns,
      status
    };
  }).filter(row =>
    (!category || row.category === category)
    && (!product || row.productName === product)
  );
}

export default function ProfessionalReports({ reportId }) {
  const [dataVersion, setDataVersion] = useState(0);
  const data = getData();
  const report = reportById(reportId);
  const [preset, setPreset] = useState('this-year');
  const initialPreset = presetDates('this-year');
  const [from, setFrom] = useState(initialPreset[0]);
  const [to, setTo] = useState(initialPreset[1]);
  const [branch, setBranch] = useState(reportId === 'report-inventory-stock' ? '' : data.company?.branch || '');
  const [business, setBusiness] = useState('');
  const [category, setCategory] = useState('');
  const [product, setProduct] = useState('');
  const [comparison, setComparison] = useState('');
  const [comparisonFrom, setComparisonFrom] = useState('');
  const [comparisonTo, setComparisonTo] = useState('');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const pageSize = 20;

  const applyPreset = value => {
    setPreset(value);
    const dates = presetDates(value);
    setFrom(dates[0]);
    setTo(dates[1]);
  };

  const comparisonPeriod = useMemo(() => {
    if (comparisonFrom && comparisonTo) return [comparisonFrom, comparisonTo];
    if (comparison) return comparison.split('|');
    return previousPeriod(from, to);
  }, [comparison, comparisonFrom, comparisonTo, from, to]);

  const rows = useMemo(() => {
    if (report.id === 'report-executive-dashboard') {
      const sales = allSales(data).filter(row => inDateRange(row, from, to)
        && (!branch || !row.branch || row.branch === branch));
      const purchases = allPurchases(data).filter(row => inDateRange(row, from, to)
        && (!branch || !row.branch || row.branch === branch));
      const months = new Map();
      sales.forEach(row => {
        const month = dateValue(row).slice(0, 7) || 'Undated';
        const item = months.get(month) || { month, revenue: 0, expenses: 0 };
        item.revenue += row.grandTotal;
        months.set(month, item);
      });
      purchases.forEach(row => {
        const month = dateValue(row).slice(0, 7) || 'Undated';
        const item = months.get(month) || { month, revenue: 0, expenses: 0 };
        item.expenses += row.grandTotal;
        months.set(month, item);
      });
      return [...months.values()]
        .sort((a, b) => a.month.localeCompare(b.month))
        .map(row => ({ ...row, profit: row.revenue - row.expenses }));
    }

    if (report.id === 'report-consolidated-business-performance') {
      const current = performanceValues(data, from, to, branch);
      const previous = performanceValues(data, comparisonPeriod[0], comparisonPeriod[1], branch);
      const metric = (section, name, currentValue, previousValue, isPercent = false) => {
        const difference = currentValue - previousValue;
        const percentageChange = previousValue ? (difference / Math.abs(previousValue)) * 100 : null;
        return {
          section, metric: name, currentPeriod: currentValue, previousPeriod: previousValue,
          difference, percentageChange
        };
      };
      return [
        metric('Sales Performance', 'Total Sales', current.grossSales, previous.grossSales),
        metric('Sales Performance', 'Cash Sales', current.cashSales, previous.cashSales),
        metric('Sales Performance', 'Credit Sales', current.creditSales, previous.creditSales),
        metric('Sales Performance', 'Sales Returns', current.salesReturns, previous.salesReturns),
        metric('Sales Performance', 'Net Sales', current.netSales, previous.netSales),
        metric('Purchase Performance', 'Total Purchases', current.grossPurchases, previous.grossPurchases),
        metric('Purchase Performance', 'Cash Purchases', current.cashPurchases, previous.cashPurchases),
        metric('Purchase Performance', 'Credit Purchases', current.creditPurchases, previous.creditPurchases),
        metric('Purchase Performance', 'Purchase Returns', current.purchaseReturns, previous.purchaseReturns),
        metric('Purchase Performance', 'Net Purchases', current.netPurchases, previous.netPurchases),
        metric('Expense Performance', 'Operating Expenses', current.operatingExpenses, previous.operatingExpenses),
        metric('Expense Performance', 'Other Expenses', current.otherExpenses, previous.otherExpenses),
        metric('Expense Performance', 'Total Expenses', current.totalExpenses, previous.totalExpenses),
        metric('Profitability', 'Gross Profit', current.grossProfit, previous.grossProfit),
        metric('Profitability', 'Net Profit', current.netProfit, previous.netProfit),
        metric('Profitability', 'Gross Profit Margin', current.grossMargin, previous.grossMargin, true),
        metric('Profitability', 'Net Profit Margin', current.netMargin, previous.netMargin, true)
      ];
    }

    if (report.id === 'report-financial-position') {
      const inventory = (data.stockBalances || []).reduce((sum, row) => sum + numberValue(row.quantity) * numberValue(row.unitCost || stockCost(data, row.item)), 0);
      const receivables = allSales(data).reduce((sum, row) => sum + (row.salesType === 'Credit' ? row.outstanding : 0), 0);
      const payables = allPurchases(data).reduce((sum, row) => sum + row.outstanding, 0);
      const currentAssets = inventory + receivables;
      return [
        { section: 'Assets', account: 'Current Assets', balance: currentAssets, status: 'Derived: inventory + accounts receivable' },
        { section: 'Assets', account: 'Non-current Assets', balance: null, status: 'Unavailable: posted fixed asset ledger required' },
        { section: 'Assets', account: 'Total Assets', balance: currentAssets, status: 'Partial: cash, bank and non-current assets unavailable' },
        { section: 'Liabilities', account: 'Current Liabilities', balance: payables, status: 'Derived from outstanding purchases' },
        { section: 'Liabilities', account: 'Long-term Liabilities', balance: null, status: 'Unavailable: posted liability ledger required' },
        { section: 'Liabilities', account: 'Total Liabilities', balance: payables, status: 'Partial: complete liability ledger unavailable' },
        { section: 'Equity', account: "Owner's Capital", balance: null, status: 'Unavailable: posted equity ledger required' },
        { section: 'Equity', account: 'Retained Earnings', balance: null, status: 'Unavailable: posted retained earnings ledger required' },
        { section: 'Equity', account: 'Total Equity', balance: null, status: 'Unavailable: accounting equation cannot be completed' },
        { section: 'Financial Balances', account: 'Cash and Bank', balance: null, status: 'Unavailable: cash and bank ledger required' },
        { section: 'Financial Balances', account: 'Accounts Receivable', balance: receivables, status: 'Derived from credit sales' },
        { section: 'Financial Balances', account: 'Accounts Payable', balance: payables, status: 'Derived from purchase balances' }
      ];
    }

    return buildInventoryRows(data, from, to, category, product, branch);
  }, [report.id, data, dataVersion, from, to, comparisonPeriod, category, product, branch]);

  const searchedRows = useMemo(
    () => safeRows(rows, search, sortKey, sortDir),
    [rows, search, sortKey, sortDir]
  );
  const pageCount = Math.max(1, Math.ceil(searchedRows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleRows = searchedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const sales = allSales(data).filter(row => inDateRange(row, from, to)
    && (!branch || !row.branch || row.branch === branch));
  const purchases = allPurchases(data).filter(row => inDateRange(row, from, to)
    && (!branch || !row.branch || row.branch === branch));
  const inventoryValue = (data.stockBalances || []).reduce((sum, row) => sum + numberValue(row.quantity) * numberValue(row.unitCost || stockCost(data, row.item)), 0);
  const revenue = sales.reduce((sum, row) => sum + row.grandTotal, 0);
  const expenses = purchases.reduce((sum, row) => sum + row.grandTotal, 0);
  const receivables = sales.reduce((sum, row) => sum + (row.salesType === 'Credit' ? row.outstanding : 0), 0);
  const payables = purchases.reduce((sum, row) => sum + row.outstanding, 0);
  const performance = performanceValues(data, from, to, branch);

  const kpis = useMemo(() => {
    if (report.id === 'report-executive-dashboard') {
      return [
        ['Total Revenue', revenue], ['Total Expenses', expenses],
        ['Gross Profit', revenue - expenses], ['Net Profit', revenue - expenses],
        ['Cash & Bank Balance', null], ['Accounts Receivable', receivables],
        ['Accounts Payable', payables], ['Inventory Value', inventoryValue]
      ].map(([label, value]) => ({ label, value }));
    }
    if (report.id === 'report-consolidated-business-performance') {
      return [
        ['Net Sales', performance.netSales], ['Net Purchases', performance.netPurchases],
        ['Total Expenses', performance.totalExpenses], ['Gross Profit', performance.grossProfit],
        ['Net Profit', performance.netProfit]
      ].map(([label, value]) => ({ label, value }));
    }
    if (report.id === 'report-financial-position') {
      return [
        ['Total Assets', inventoryValue + receivables],
        ['Total Liabilities', payables],
        ['Total Equity', null],
        ['Accounts Receivable', receivables]
      ].map(([label, value]) => ({ label, value }));
    }
    const stockIn = searchedRows.reduce((sum, row) => sum + numberValue(row.stockIn), 0);
    const stockOut = searchedRows.reduce((sum, row) => sum + numberValue(row.stockOut), 0);
    const opening = searchedRows.reduce((sum, row) => sum + numberValue(row.openingStock), 0);
    const closing = searchedRows.reduce((sum, row) => sum + numberValue(row.closingStock), 0);
    const stockValue = searchedRows.reduce((sum, row) => sum + numberValue(row.totalValue), 0);
    return [
      ['Total Products', searchedRows.length],
      ['Total Stock In', stockIn],
      ['Total Stock Out', stockOut],
      ['Opening Stock', opening],
      ['Closing Stock', closing],
      ['Total Inventory Value', stockValue],
      ['Low Stock Items', searchedRows.filter(row => row.status === 'Low Stock').length],
      ['Out-of-Stock Items', searchedRows.filter(row => row.status === 'Out of Stock').length]
    ].map(([label, value]) => ({ label, value }));
  }, [report.id, revenue, expenses, receivables, payables, inventoryValue, performance, searchedRows]);

  const topProducts = useMemo(() => {
    const totals = new Map();
    sales.forEach(row => {
      if (row.item) totals.set(row.item, (totals.get(row.item) || 0) + numberValue(row.quantity));
    });
    (data.salesVouchers || []).forEach(voucher => {
      if (!isPosted(voucher) || !inDateRange(voucher, from, to)) return;
      (voucher.lines || []).forEach(line => {
        if (line.itemName) totals.set(line.itemName, (totals.get(line.itemName) || 0) + numberValue(line.quantity));
      });
    });
    return [...totals].map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity).slice(0, 5);
  }, [data, sales, from, to]);

  const categoryOptions = [...new Set([...(data.items || []), ...(data.products || [])].map(row => row.category).filter(Boolean))];
  const productOptions = [...new Set([
    ...(data.items || []).map(row => row.name),
    ...(data.products || []).map(row => row.name)
  ].filter(Boolean))];
  const branchOptions = report.id === 'report-inventory-stock'
    ? [...new Set((data.stores || []).map(row => row.name).filter(Boolean))]
    : [...new Set([data.company?.branch, ...(data.stores || []).map(row => row.name)].filter(Boolean))];

  const columns = inferColumns(searchedRows, data, report.id);

  const clearFilters = () => {
    setPreset('custom');
    setFrom('');
    setTo('');
    setBranch(report.id === 'report-inventory-stock' ? '' : data.company?.branch || '');
    setBusiness('');
    setCategory('');
    setProduct('');
    setComparison('');
    setComparisonFrom('');
    setComparisonTo('');
    setSearch('');
    setSortKey('');
    setSortDir('asc');
    setPage(1);
  };

  const refresh = () => {
    setRefreshing(true);
    setDataVersion(version => version + 1);
    window.setTimeout(() => setRefreshing(false), 350);
  };

  const exportExcel = async () => {
    const XLSX = await import('xlsx');
    const workbook = XLSX.utils.book_new();
    const summary = [
      ['Company', data.company?.name || 'NEXORA'],
      ['Branch', branch || 'All'],
      ['Report', report.title],
      ['Period', `${from || 'All dates'} - ${to || 'All dates'}`],
      ['Generated', new Date().toLocaleString()],
      ['Currency', 'ETB'],
      [],
      ...kpis.map(item => [item.label, item.value])
    ];
    const summarySheet = XLSX.utils.aoa_to_sheet(summary);
    summarySheet['!cols'] = [{ wch: 28 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

    const details = [
      columns.map(column => column.label),
      ...searchedRows.map(row => columns.map(column => numberValue(row[column.key]) !== 0 || typeof row[column.key] === 'number'
        ? row[column.key]
        : String(row[column.key] ?? '')))
    ];
    const detailSheet = XLSX.utils.aoa_to_sheet(details);
    detailSheet['!cols'] = columns.map(column => ({
      wch: Math.max(14, Math.min(32, column.label.length + 4))
    }));
    XLSX.utils.book_append_sheet(workbook, detailSheet, 'Details');
    XLSX.writeFile(workbook, `${report.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.xlsx`);
  };

  const exportPdf = async () => {
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'), import('jspdf-autotable')
    ]);
    const landscape = report.layout !== 'statement';
    const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
    doc.setProperties({ title: report.title, author: data.company?.name || 'NEXORA' });
    doc.setFontSize(16);
    doc.text(data.company?.name || 'NEXORA', 14, 14);
    doc.setFontSize(9);
    doc.text([data.company?.branch, data.company?.address].filter(Boolean).join(' | ') || 'Currency: ETB', 14, 20);
    doc.setFontSize(14);
    doc.text(report.title, 14, 30);
    doc.setFontSize(8);
    doc.text(`Period: ${from || 'All dates'} - ${to || 'All dates'} | Generated: ${new Date().toLocaleString()} | Currency: ETB`, 14, 36);

    kpis.slice(0, 8).forEach((item, index) => {
      const x = 14 + (index % 4) * 70;
      const y = 46 + Math.floor(index / 4) * 16;
      doc.setFontSize(7);
      doc.setTextColor(100, 112, 125);
      doc.text(item.label, x, y);
      doc.setFontSize(9);
      doc.setTextColor(25, 38, 52);
      doc.text(item.value === null ? 'N/A' : (typeof item.value === 'number'
        ? formatMoney(item.value, data)
        : String(item.value)), x, y + 5);
    });

    const startY = kpis.length ? 78 : 42;
    autoTable(doc, {
      startY,
      head: [columns.map(column => column.label)],
      body: searchedRows.map(row => columns.map(column => column.quantity
        ? quantityValue(row[column.key])
        : column.monetary
          ? formatMoney(row[column.key], data)
          : String(row[column.key] ?? ''))),
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [23, 40, 59], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [247, 249, 252] },
      margin: { left: 12, right: 12 },
      showHead: 'everyPage',
      didDrawPage: pageData => {
        doc.setFontSize(8);
        doc.text(`Page ${pageData.pageNumber}`, doc.internal.pageSize.getWidth() - 20, doc.internal.pageSize.getHeight() - 8, { align: 'right' });
      }
    });
    doc.save(`${report.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`);
  };

  const sortBy = key => {
    setSortDir(current => sortKey === key && current === 'asc' ? 'desc' : 'asc');
    setSortKey(key);
  };

  const formatKpi = item => {
    if (item.value === null) return 'N/A';
    if (report.id === 'report-inventory-stock' && ['Total Products', 'Low Stock Items', 'Out-of-Stock Items'].includes(item.label)) {
      return quantityValue(item.value);
    }
    if (report.id === 'report-inventory-stock' && ['Total Stock In', 'Total Stock Out', 'Opening Stock', 'Closing Stock'].includes(item.label)) {
      return quantityValue(item.value);
    }
    return formatMoney(item.value, data);
  };

  return (
    <div className={`erp-report-page erp-layout-${report.layout}`}>
      <div className="page-heading report-page-heading">
        <div>
          <p>{report.category} Report</p>
          <h1>{report.title}</h1>
        </div>
        <div className="button-row report-actions">
          <button type="button" onClick={() => setPreviewOpen(true)}>Preview</button>
          <button type="button" onClick={exportPdf}>PDF</button>
          <button type="button" onClick={exportExcel}>Excel</button>
          <button type="button" onClick={() => window.print()}>Print</button>
        </div>
      </div>

      <section className="erp-report-filters" aria-label="Report filters">
        <div className="erp-report-filter-grid">
          <Field label="Date preset">
            <select value={preset} onChange={event => applyPreset(event.target.value)}>
              <option value="today">Today</option><option value="yesterday">Yesterday</option>
              <option value="this-week">This Week</option><option value="this-month">This Month</option>
              <option value="this-year">This Year</option><option value="custom">Custom Range</option>
            </select>
          </Field>
          <Field label="Date from"><input type="date" value={from} onChange={event => { setPreset('custom'); setFrom(event.target.value); setPage(1); }} /></Field>
          <Field label="Date to"><input type="date" value={to} onChange={event => { setPreset('custom'); setTo(event.target.value); setPage(1); }} /></Field>
          <Field label={report.id === 'report-inventory-stock' ? 'Warehouse' : 'Branch / Store'}>
            <select value={branch} onChange={event => setBranch(event.target.value)}>
              <option value="">All branches</option>{branchOptions.map(value => <option key={value}>{value}</option>)}
            </select>
          </Field>
          {report.id === 'report-inventory-stock' && <Field label="Category">
            <select value={category} onChange={event => { setCategory(event.target.value); setPage(1); }}>
              <option value="">All categories</option>{categoryOptions.map(value => <option key={value}>{value}</option>)}
            </select>
          </Field>}
          {report.id === 'report-inventory-stock' && <Field label="Product">
            <select value={product} onChange={event => { setProduct(event.target.value); setPage(1); }}>
              <option value="">All products</option>{productOptions.map(value => <option key={value}>{value}</option>)}
            </select>
          </Field>}
          {report.id === 'report-consolidated-business-performance' && <Field label="Comparison Period">
            <select value={comparison} onChange={event => setComparison(event.target.value)}>
              <option value="">Previous equal period</option>
              <option value={`${presetDates('this-month')[0]}|${presetDates('this-month')[1]}`}>This month</option>
            </select>
          </Field>}
          {report.id === 'report-consolidated-business-performance' && <Field label="Comparison From">
            <input type="date" value={comparisonFrom} onChange={event => { setComparisonFrom(event.target.value); setComparison(''); }} />
          </Field>}
          {report.id === 'report-consolidated-business-performance' && <Field label="Comparison To">
            <input type="date" value={comparisonTo} onChange={event => { setComparisonTo(event.target.value); setComparison(''); }} />
          </Field>}
        </div>
        <div className="erp-report-filter-actions">
          <input className="erp-report-search" placeholder="Search report..." value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
          <button type="button" className="primary" onClick={() => { setPage(1); refresh(); }}>Apply Filters</button>
          <button type="button" onClick={clearFilters}>Clear Filters</button>
          <button type="button" onClick={refresh} disabled={refreshing}>{refreshing ? 'Refreshing...' : 'Refresh'}</button>
        </div>
      </section>

      {refreshing && <div className="erp-report-loading" role="status">Refreshing report data...</div>}

      <section className="erp-report-kpis" aria-label="Report summary">
        {kpis.map(item => <div key={item.label} className={item.value === null ? 'erp-kpi-unavailable' : ''}>
          <span>{item.label}</span>
          <strong>{formatKpi(item)}</strong>
        </div>)}
      </section>

      {report.id === 'report-executive-dashboard' && rows.length > 0 && <section className="erp-report-charts">
        <div className="erp-report-chart-card">
          <h2>Revenue vs Expenses</h2>
          <div className="erp-report-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows}>
                <CartesianGrid stroke="#edf1f5" strokeDasharray="3 3" />
                <XAxis dataKey="month" /><YAxis tickFormatter={value => `ETB ${value.toLocaleString()}`} />
                <Tooltip formatter={value => formatMoney(value, data)} />
                <Legend /><Bar dataKey="revenue" name="Revenue" fill="#1d3557" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#9aa9b8" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="erp-report-chart-card">
          <h2>Monthly Profit Trend</h2>
          <div className="erp-report-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows}>
                <CartesianGrid stroke="#edf1f5" strokeDasharray="3 3" />
                <XAxis dataKey="month" /><YAxis tickFormatter={value => `ETB ${value.toLocaleString()}`} />
                <Tooltip formatter={value => formatMoney(value, data)} />
                <Line type="monotone" dataKey="profit" name="Profit" stroke="#477db5" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="erp-report-chart-card">
          <h2>Sales Trend</h2>
          <div className="erp-report-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows}>
                <CartesianGrid stroke="#edf1f5" strokeDasharray="3 3" />
                <XAxis dataKey="month" /><YAxis tickFormatter={value => `ETB ${value.toLocaleString()}`} />
                <Tooltip formatter={value => formatMoney(value, data)} />
                <Line type="monotone" dataKey="revenue" name="Sales" stroke="#3c8b58" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="erp-report-chart-card">
          <h2>Top 5 Selling Products</h2>
          <div className="erp-report-chart">
            {topProducts.length
              ? <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topProducts} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid stroke="#edf1f5" strokeDasharray="3 3" />
                    <XAxis type="number" /><YAxis type="category" dataKey="name" width={110} />
                    <Tooltip /><Bar dataKey="quantity" name="Quantity" fill="#6d8296" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              : <div className="erp-report-empty-chart">No product quantities available for the selected period.</div>}
          </div>
        </div>
      </section>}

      {report.id === 'report-consolidated-business-performance' && rows.length > 0 && <section className="erp-report-charts erp-report-charts-performance">
        <div className="erp-report-chart-card"><h2>Sales vs Purchases</h2><div className="erp-report-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows.filter(row => ['Total Sales', 'Net Sales', 'Total Purchases', 'Net Purchases'].includes(row.metric))}>
              <CartesianGrid stroke="#edf1f5" strokeDasharray="3 3" /><XAxis dataKey="metric" /><YAxis tickFormatter={value => `ETB ${value.toLocaleString()}`} />
              <Tooltip formatter={value => formatMoney(value, data)} /><Legend />
              <Bar dataKey="currentPeriod" name="Current" fill="#1d3557" radius={[3, 3, 0, 0]} />
              <Bar dataKey="previousPeriod" name="Previous" fill="#aab6c2" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div></div>
      </section>}

      <section className="panel erp-report-table-panel">
        <div className="erp-report-table-wrap">
          <table className="erp-report-table">
            <thead><tr>{columns.map(column => <th key={column.key}>
              <button type="button" onClick={() => sortBy(column.key)}>
                {column.label}{sortKey === column.key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
              </button>
            </th>)}</tr></thead>
            <tbody>{visibleRows.map((row, index) => <tr
              key={row.id || row.voucher || row.productName || row.account || row.metric || row.month || index}
              className={report.id === 'report-inventory-stock' ? 'erp-drillable-row' : ''}
              onClick={() => report.id === 'report-inventory-stock' ? setSelectedRow(selectedRow?.productName === row.productName ? null : row) : setSelectedRow(selectedRow === row ? null : row)}
            >
              {columns.map(column => <td key={column.key} className={column.numeric ? 'numeric-cell' : ''}>
                {column.render ? column.render(row) : row[column.key] === null ? 'N/A' : String(row[column.key] ?? '—')}
              </td>)}
            </tr>)}</tbody>
          </table>
          {!searchedRows.length && <div className="empty">No report data available for the selected filters.</div>}
        </div>

        {selectedRow && report.id === 'report-inventory-stock' && <div className="erp-drilldown">
          <button type="button" onClick={() => setSelectedRow(null)}>Close details</button>
          <h2>{selectedRow.productName} — Movement details</h2>
          <div className="erp-drilldown-grid">
            <div><span>Opening</span><strong>{quantityValue(selectedRow.openingStock)} {selectedRow.uom}</strong></div>
            <div><span>Stock In</span><strong>{quantityValue(selectedRow.stockIn)} {selectedRow.uom}</strong></div>
            <div><span>Stock Out</span><strong>{quantityValue(selectedRow.stockOut)} {selectedRow.uom}</strong></div>
            <div><span>Adjustments</span><strong>{quantityValue(selectedRow.adjustments)} {selectedRow.uom}</strong></div>
            <div><span>Returns</span><strong>{quantityValue(selectedRow.returns)} {selectedRow.uom}</strong></div>
            <div><span>Closing</span><strong>{quantityValue(selectedRow.closingStock)} {selectedRow.uom}</strong></div>
          </div>
        </div>}

        {selectedRow && report.id === 'report-financial-position' && <div className="erp-drilldown">
          <button type="button" onClick={() => setSelectedRow(null)}>Close details</button>
          <h2>{selectedRow.account}</h2>
          <p>{selectedRow.status}</p>
        </div>}

        {selectedRow && report.id === 'report-consolidated-business-performance' && <div className="erp-drilldown">
          <button type="button" onClick={() => setSelectedRow(null)}>Close details</button>
          <h2>{selectedRow.section} — {selectedRow.metric}</h2>
          <p>Current period: {formatMoney(selectedRow.currentPeriod, data)} | Previous period: {formatMoney(selectedRow.previousPeriod, data)}</p>
        </div>}

        <div className="erp-report-footer">
          <span>{searchedRows.length} report row{searchedRows.length === 1 ? '' : 's'}</span>
          <div className="pagination">
            <button disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>Previous</button>
            <span>Page {safePage} of {pageCount}</span>
            <button disabled={safePage === pageCount} onClick={() => setPage(safePage + 1)}>Next</button>
          </div>
        </div>
      </section>

      <ProfessionalReportPreview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={report.title}
        data={data}
        period={`${from || 'All dates'} — ${to || 'All dates'}`}
        filters={[
          { label: 'Branch', value: branch },
          { label: 'Business', value: business },
          { label: 'Category', value: category },
          { label: 'Product', value: product },
          { label: 'Search', value: search }
        ]}
        kpis={kpis.map(item => ({ ...item, format: () => formatKpi(item) }))}
        columns={columns}
        rows={searchedRows}
        preparedBy={getSession()?.employeeName}
        landscape={report.layout !== 'statement'}
      />
    </div>
  );
}
