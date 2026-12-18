import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Pie, PieChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ProfessionalReportPreview from '../components/ProfessionalReportPreview';
import { getData, getSession } from '../services/storage';
import { allPurchases, allSales, dateValue, inDateRange, moneyValue, numberValue, presetDates, quantityValue, reportById, stockCost } from '../utils/reporting';

const COLORS = ['#1d3557', '#4f7cac', '#7a9eae', '#a3b18a', '#c18b6b', '#8c7aa9'];

function money(value, data) {
  return moneyValue(value, data);
}

function Field({ label, children }) {
  return <label className="erp-report-field"><span>{label}</span>{children}</label>;
}

function kpi(label, value, column = null) {
  return {
    label,
    value,
    quantity: column?.quantity === true,
    monetary: column?.monetary === true
  };
}

function buildRows(reportId, data, filters) {
  const sales = allSales(data).filter(row => inDateRange(row, filters.from, filters.to));
  const purchases = allPurchases(data).filter(row => inDateRange(row, filters.from, filters.to));
  const movements = (data.stockMovements || []).filter(row => inDateRange(row, filters.from, filters.to));
  const balances = data.stockBalances || [];
  const entities = [...(data.customers || []), ...(data.suppliers || [])];

  const customerAging = (data.customers || []).map(customer => {
    const name = customer.name || customer.organizationName || customer.fullName;
    const transactions = sales.filter(row => row.customer === name && row.salesType === 'Credit');
    const balance = transactions.reduce((sum, row) => sum + row.outstanding, 0);
    const today = new Date();
    const buckets = { current: 0, days30: 0, days60: 0, days90: 0, over90: 0 };
    transactions.forEach(row => {
      const date = row.date ? new Date(`${row.date}T00:00:00`) : today;
      const age = Number.isFinite(date.getTime()) ? Math.max(0, Math.floor((today - date) / 86400000)) : 0;
      if (age <= 30) buckets.current += row.outstanding;
      else if (age <= 60) buckets.days30 += row.outstanding;
      else if (age <= 90) buckets.days60 += row.outstanding;
      else if (age <= 120) buckets.days90 += row.outstanding;
      else buckets.over90 += row.outstanding;
    });
    return { code: customer.code || customer.id, customer: name, balance, collected: transactions.reduce((sum, row) => sum + row.amountPaid, 0), ...buckets };
  }).filter(row => !filters.entity || row.customer === filters.entity);

  if (reportId === 'report-sales-transactions') {
    return sales.map(row => ({
      voucher: row.voucherNumber,
      date: row.date,
      entity: row.customer,
      type: row.salesType,
      reference: row.reference || row.referenceNumber || '',
      payment: row.paymentMethod,
      subtotal: numberValue(row.subtotal),
      discount: numberValue(row.discount),
      tax: numberValue(row.tax),
      total: row.grandTotal,
      paid: row.amountPaid,
      outstanding: row.outstanding,
      status: row.status || (row.outstanding > 0 ? 'Outstanding' : 'Paid')
    }));
  }

  if (reportId === 'report-purchase-transactions') {
    return purchases.map(row => ({
      voucher: row.voucherNumber,
      date: row.date,
      entity: row.supplier,
      type: 'Purchase',
      reference: row.purchaseReference || row.reference || '',
      payment: row.paymentMethod || '',
      subtotal: row.subtotal,
      discount: row.discount,
      tax: row.tax,
      total: row.grandTotal,
      paid: row.amountPaid,
      outstanding: row.outstanding,
      status: row.status || (row.outstanding > 0 ? 'Outstanding' : 'Paid')
    }));
  }

  if (reportId === 'report-stock-movement') {
    return movements.map(row => ({
      date: dateValue(row),
      item: row.item || row.itemName || '',
      store: row.store || row.issuingStore || row.destinationStore || '',
      type: row.type || row.transactionType || 'Movement',
      reference: row.reference || row.id || '',
      received: numberValue(row.received || row.receivedQuantity),
      issued: numberValue(row.issued || row.issuedQuantity),
      balance: numberValue(row.balance || row.quantity),
      status: row.status || 'Recorded'
    }));
  }

  if (reportId === 'report-stock-position') {
    return balances.map(row => ({
      code: row.itemCode || row.code || '',
      item: row.item || row.itemName || '',
      store: row.store || '',
      quantity: numberValue(row.quantity),
      minimum: numberValue(row.minimumStock),
      status: numberValue(row.quantity) <= 0 ? 'Out of Stock' : numberValue(row.quantity) <= numberValue(row.minimumStock) ? 'Low Stock' : 'Available'
    }));
  }

  if (reportId === 'report-inventory-valuation') {
    return balances.map(row => {
      const quantity = numberValue(row.quantity);
      const unitCost = numberValue(row.unitCost || stockCost(data, row.item));
      return { code: row.itemCode || '', item: row.item || '', store: row.store || '', quantity, unitCost, value: quantity * unitCost };
    });
  }

  if (reportId === 'report-stock-control') {
    return (data.items || []).map(item => {
      const quantity = balances.filter(row => row.item === item.name).reduce((sum, row) => sum + numberValue(row.quantity), 0);
      const minimum = numberValue(item.minimumStock);
      const maximum = numberValue(item.maximumStock);
      return { code: item.code, item: item.name, category: item.category, quantity, minimum, maximum, status: quantity <= 0 ? 'Out of Stock' : quantity < minimum ? 'Reorder' : quantity > maximum ? 'Overstock' : 'Normal' };
    });
  }

  if (reportId === 'report-sales-receivables') return customerAging;
  if (reportId === 'report-supplier-payables') {
    return (data.suppliers || []).map(supplier => {
      const name = supplier.name || supplier.organizationName || supplier.fullName;
      const rows = purchases.filter(row => row.supplier === name);
      return { code: supplier.code || supplier.id, supplier: name, purchased: rows.reduce((sum, row) => sum + row.grandTotal, 0), paid: rows.reduce((sum, row) => sum + row.amountPaid, 0), outstanding: rows.reduce((sum, row) => sum + row.outstanding, 0) };
    }).filter(row => !filters.entity || row.supplier === filters.entity);
  }

  if (reportId === 'report-customer-statement') {
    const name = filters.entity || (data.customers?.[0] && (data.customers[0].name || data.customers[0].organizationName));
    const rows = sales.filter(row => row.customer === name).sort((a, b) => dateValue(a).localeCompare(dateValue(b)));
    let balance = 0;
    return rows.map(row => {
      const debit = row.outstanding > 0 ? row.grandTotal : 0;
      const credit = row.amountPaid;
      balance += debit - credit;
      return { date: row.date, voucher: row.voucherNumber, description: `${row.salesType} Sale`, debit, credit, balance };
    });
  }

  if (reportId === 'report-supplier-statement') {
    const name = filters.entity || (data.suppliers?.[0] && (data.suppliers[0].name || data.suppliers[0].organizationName));
    const rows = purchases.filter(row => row.supplier === name).sort((a, b) => dateValue(a).localeCompare(dateValue(b)));
    let balance = 0;
    return rows.map(row => {
      const debit = row.amountPaid;
      const credit = row.grandTotal;
      balance += credit - debit;
      return { date: row.date, voucher: row.voucherNumber, description: 'Supplier Purchase', debit, credit, balance };
    });
  }

  if (reportId === 'report-cash-bank') {
    const received = sales.reduce((sum, row) => sum + (/credit/i.test(row.salesType) ? 0 : row.amountPaid), 0);
    const paid = purchases.reduce((sum, row) => sum + row.amountPaid, 0);
    return [
      { account: 'Cash & Cash Equivalents', classification: 'Cash In', debit: received, credit: 0, balance: received },
      { account: 'Supplier Payments', classification: 'Cash Out', debit: 0, credit: paid, balance: -paid },
      { account: 'Net Cash Position', classification: 'Balance', debit: Math.max(0, received - paid), credit: Math.max(0, paid - received), balance: received - paid }
    ];
  }

  if (reportId === 'report-income-expense') {
    const salesTotal = sales.reduce((sum, row) => sum + row.grandTotal, 0);
    const purchaseTotal = purchases.reduce((sum, row) => sum + row.grandTotal, 0);
    return [
      { accountCode: '4001', account: 'Sales / Income', classification: 'Income', debit: 0, credit: salesTotal, balance: salesTotal },
      { accountCode: '5001', account: 'Purchase / Expense', classification: 'Expense', debit: purchaseTotal, credit: 0, balance: -purchaseTotal },
      { accountCode: '5999', account: 'Net Result', classification: 'Result', debit: Math.max(0, purchaseTotal - salesTotal), credit: Math.max(0, salesTotal - purchaseTotal), balance: salesTotal - purchaseTotal }
    ];
  }

  if (reportId === 'report-profit-loss') {
    const salesTotal = sales.reduce((sum, row) => sum + row.grandTotal, 0);
    const cost = purchases.reduce((sum, row) => sum + row.grandTotal, 0);
    const grossProfit = salesTotal - cost;
    return [
      { accountCode: '4001', account: 'Revenue', classification: 'Income', debit: 0, credit: salesTotal, balance: salesTotal },
      { accountCode: '5001', account: 'Cost of Goods / Purchases', classification: 'Direct Cost', debit: cost, credit: 0, balance: -cost },
      { accountCode: '5901', account: 'Gross Profit', classification: 'Subtotal', debit: 0, credit: grossProfit, balance: grossProfit }
    ];
  }

  if (reportId === 'report-balance-sheet') {
    const inventory = (data.stockBalances || []).reduce((sum, row) => sum + numberValue(row.quantity) * numberValue(row.unitCost || stockCost(data, row.item)), 0);
    const receivables = allSales(data).reduce((sum, row) => sum + (row.salesType === 'Credit' ? row.outstanding : 0), 0);
    const payables = purchases.reduce((sum, row) => sum + row.outstanding, 0);
    return [
      { accountCode: '1001', account: 'Inventory', classification: 'Asset', debit: inventory, credit: 0, balance: inventory },
      { accountCode: '1101', account: 'Trade Receivables', classification: 'Asset', debit: receivables, credit: 0, balance: receivables },
      { accountCode: '2101', account: 'Trade Payables', classification: 'Liability', debit: 0, credit: payables, balance: payables }
    ];
  }

  if (reportId === 'report-purchase-performance') {
    const bySupplier = new Map();
    purchases.forEach(row => bySupplier.set(row.supplier, (bySupplier.get(row.supplier) || 0) + row.grandTotal));
    return [...bySupplier].map(([supplier, total]) => ({ supplier, purchases: total }));
  }

  const grossSales = sales.reduce((sum, row) => sum + row.grandTotal, 0);
  if (reportId === 'report-sales-performance') {
    const byCustomer = new Map();
    sales.forEach(row => byCustomer.set(row.customer, (byCustomer.get(row.customer) || 0) + row.grandTotal));
    return [...byCustomer].map(([customer, total]) => ({ customer, sales: total }));
  }
  if (reportId === 'report-executive-dashboard' || reportId === 'report-consolidated-business-performance') {
    return [{ business: data.company?.name || 'NEXORA', sales: grossSales, purchases: purchases.reduce((sum, row) => sum + row.grandTotal, 0), receivables: sales.reduce((sum, row) => sum + row.outstanding, 0), payables: purchases.reduce((sum, row) => sum + row.outstanding, 0), stockValue: balances.reduce((sum, row) => sum + numberValue(row.quantity) * numberValue(row.unitCost || stockCost(data, row.item)), 0) }];
  }
  return entities.map(row => ({ code: row.code || row.id, name: row.name || row.organizationName || row.fullName, status: row.status || row.state || 'Active' }));
}

function inferColumns(rows, data, reportId) {
  if (!rows.length) return [];
  const quantityKeys = new Set([
    'quantity', 'currentQuantity', 'minimum', 'maximum', 'minimumStock', 'maximumStock',
    'reorderLevel', 'received', 'issued', 'shortageQuantity', 'qty', 'quantityConsumed'
  ]);
  const monetaryKeys = new Set([
    'total', 'subtotal', 'discount', 'tax', 'paid', 'amountPaid', 'outstanding', 'balance',
    'unitCost', 'cost', 'value', 'valuation', 'inventoryValue', 'sales', 'purchases',
    'purchased', 'debit', 'credit', 'collected', 'receivable', 'payable', 'payables',
    'receivables', 'stockValue', 'price', 'unitPrice', 'lineTotal', 'grandTotal'
  ]);
  return Object.keys(rows[0]).slice(0, 12).map(key => {
    const quantity = quantityKeys.has(key)
      || /^(received|issued|quantity|qty)/i.test(key)
      || (reportId === 'report-stock-movement' && key === 'balance');
    const monetary = !quantity && (monetaryKeys.has(key) || /(total|amount|paid|outstanding|balance|cost|value|sales|purchases|debit|credit|receivable|payable)/i.test(key));
    return {
      key,
      label: key.replace(/([A-Z])/g, ' $1').replace(/^./, character => character.toUpperCase()),
      numeric: quantity || monetary,
      quantity,
      monetary,
      render: quantity ? row => quantityValue(row[key]) : monetary ? row => moneyValue(row[key], data) : undefined
    };
  });
}

function formatCell(value, data, column) {
  if (typeof value === 'number') {
    if (column?.quantity) return quantityValue(value);
    if (column?.monetary) return moneyValue(value, data);
  }
  return String(value ?? '—');
}

export default function ProfessionalReports({ reportId }) {
  const data = getData();
  const report = reportById(reportId);
  const [preset, setPreset] = useState('this-year');
  const initialPreset = presetDates('this-year');
  const [from, setFrom] = useState(initialPreset[0]);
  const [to, setTo] = useState(initialPreset[1]);
  const [entity, setEntity] = useState('');
  const [branch, setBranch] = useState(data.company?.branch || '');
  const [transactionType, setTransactionType] = useState('');
  const [payment, setPayment] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [previewOpen, setPreviewOpen] = useState(false);
  const pageSize = 25;

  const applyPreset = value => {
    setPreset(value);
    const dates = presetDates(value);
    setFrom(dates[0]);
    setTo(dates[1]);
  };

  const rows = useMemo(() => {
    let base = buildRows(report.id, data, { from, to, entity, branch, transactionType, payment, status });
    if (transactionType) base = base.filter(row => String(row.type || '').toLowerCase() === transactionType.toLowerCase());
    if (payment) base = base.filter(row => String(row.payment || row.paymentMethod || '').toLowerCase() === payment.toLowerCase());
    if (status) base = base.filter(row => String(row.status || '').toLowerCase() === status.toLowerCase());
    const searched = search
      ? base.filter(row => JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))
      : base;
    if (!sortKey) return searched;
    return [...searched].sort((a, b) => {
      const left = a[sortKey];
      const right = b[sortKey];
      const comparison = typeof left === 'number' && typeof right === 'number'
        ? left - right
        : String(left ?? '').localeCompare(String(right ?? ''));
      return sortDir === 'asc' ? comparison : -comparison;
    });
  }, [report.id, data, from, to, entity, branch, transactionType, payment, status, search, sortKey, sortDir]);

  const columns = inferColumns(rows, data, report.id);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
  const entityOptions = [...(data.customers || []), ...(data.suppliers || [])].map(row => row.name || row.organizationName || row.fullName).filter(Boolean);
  const paymentOptions = [...new Set([...(data.miscLibraries?.paymentMethods || []).map(row => row.name), 'Cash', 'Credit'])].filter(Boolean);

  const kpis = useMemo(() => {
    if (!rows.length) return [];
    const result = [];
    const numericKeys = columns.filter(column => column.numeric).slice(0, 5);
    numericKeys.forEach(column => {
      result.push(kpi(column.label, rows.reduce((sum, row) => sum + numberValue(row[column.key]), 0), column));
    });
    if (!result.length) result.push(kpi('Report Rows', rows.length));
    return result.map(item => ({
      ...item,
      format: item.quantity
        ? value => quantityValue(value)
        : value => moneyValue(value, data)
    }));
  }, [rows, columns]);

  const chartData = useMemo(() => {
    if (!rows.length) return [];
    const firstKey = Object.keys(rows[0]).find(key => !/(code|name|status|date|voucher|reference|description|account|classification|business)/i.test(key));
    const labelKey = Object.keys(rows[0]).find(key => /customer|supplier|item|account|category|business|classification/i.test(key))
      || Object.keys(rows[0])[0];
    if (!firstKey) return [];
    const column = inferColumns(rows, data, report.id).find(entry => entry.key === firstKey);
    return rows.slice(0, 12).map(row => ({
      name: String(row[labelKey] ?? row.date ?? row.voucher ?? 'Row'),
      value: numberValue(row[firstKey]),
      quantity: column?.quantity === true
    }));
  }, [rows, data]);

  const clearFilters = () => {
    setPreset('custom');
    setFrom('');
    setTo('');
    setEntity('');
    setBranch(data.company?.branch || '');
    setTransactionType('');
    setPayment('');
    setStatus('');
    setSearch('');
    setPage(1);
  };

  const exportExcel = async () => {
    const XLSX = await import('xlsx');
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(workbook, sheet, report.title.slice(0, 31));
    XLSX.writeFile(workbook, `${report.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.xlsx`);
  };

  const exportCsv = () => {
    if (!rows.length) return;
    const headers = columns.map(column => column.label);
    const escape = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escape).join(','),
      ...rows.map(row => columns.map(column => escape(row[column.key])).join(','))
    ];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${report.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = async () => {
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const landscape = report.layout !== 'statement';
    const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
    doc.setProperties({ title: report.title, subject: `NEXORA ERP ${report.title}`, author: data.company?.name || 'NEXORA' });
    doc.setFontSize(16);
    doc.text(data.company?.name || 'NEXORA', 14, 14);
    doc.setFontSize(9);
    doc.text([data.company?.branch, data.company?.address, data.company?.phone, data.company?.email].filter(Boolean).join(' | '), 14, 20);
    doc.setFontSize(14);
    doc.text(report.title, 14, 30);
    doc.setFontSize(8);
    doc.text(`Period: ${from || 'All dates'} - ${to || 'All dates'} | Generated: ${new Date().toLocaleString()} | Prepared by: ${getSession()?.employeeName || '—'}`, 14, 36);
    const autoColumns = columns.map(column => ({ header: column.label, dataKey: column.key }));
    autoTable(doc, {
      startY: 42,
      columns: autoColumns,
      body: rows.map(row => Object.fromEntries(columns.map(column => [
        column.key,
        column.quantity
          ? quantityValue(row[column.key])
          : column.monetary
            ? moneyValue(row[column.key], data)
            : row[column.key]
      ]))),
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [29, 53, 87], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [247, 249, 252] },
      margin: { left: 12, right: 12 },
      showHead: 'everyPage'
    });
    doc.save(`${report.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`);
  };

  const sortBy = key => {
    setSortDir(current => sortKey === key && current === 'asc' ? 'desc' : 'asc');
    setSortKey(key);
  };

  return (
    <div className={`erp-report-page erp-layout-${report.layout}`}>
      <div className="page-heading">
        <div><p>{report.category} Reports</p><h1>{report.title}</h1></div>
        <div className="button-row">
          <button type="button" onClick={() => setPreviewOpen(true)}>Preview Report</button>
          <button type="button" onClick={exportPdf}>PDF</button>
          <button type="button" onClick={exportExcel}>Excel</button>
          <button type="button" onClick={exportCsv}>CSV</button>
          <button type="button" onClick={() => window.print()}>Print</button>
        </div>
      </div>

      <section className="erp-report-filters" aria-label="Report filters">
        <div className="erp-report-filter-grid">
          <Field label="Date preset"><select value={preset} onChange={event => applyPreset(event.target.value)}><option value="today">Today</option><option value="yesterday">Yesterday</option><option value="this-week">This Week</option><option value="this-month">This Month</option><option value="this-year">This Year</option><option value="custom">Custom Range</option></select></Field>
          <Field label="Date from"><input type="date" value={from} onChange={event => { setPreset('custom'); setFrom(event.target.value); setPage(1); }} /></Field>
          <Field label="Date to"><input type="date" value={to} onChange={event => { setPreset('custom'); setTo(event.target.value); setPage(1); }} /></Field>
          {(report.category === 'Sales' || report.category === 'Purchase' || report.category === 'Account Statements') && <Field label="Business entity"><select value={entity} onChange={event => { setEntity(event.target.value); setPage(1); }}><option value="">All entities</option>{entityOptions.map(name => <option key={name}>{name}</option>)}</select></Field>}
          {(data.company?.branch || branch) && <Field label="Branch"><input value={branch} onChange={event => { setBranch(event.target.value); setPage(1); }} /></Field>}
          {(report.category === 'Sales' || report.category === 'Purchase') && <Field label="Transaction type"><select value={transactionType} onChange={event => { setTransactionType(event.target.value); setPage(1); }}><option value="">All types</option><option>Cash</option><option>Credit</option><option>Purchase</option></select></Field>}
          {report.category === 'Sales' && <Field label="Payment method"><select value={payment} onChange={event => { setPayment(event.target.value); setPage(1); }}><option value="">All methods</option>{paymentOptions.map(name => <option key={name}>{name}</option>)}</select></Field>}
          {(report.category === 'Sales' || report.category === 'Purchase' || report.category === 'Inventory') && <Field label="Status"><select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{report.category === 'Inventory'
            ? <><option>Available</option><option>Low Stock</option><option>Out of Stock</option><option>Reorder</option><option>Overstock</option><option>Recorded</option></>
            : <><option>Paid</option><option>Outstanding</option><option>Pending</option><option>Approved</option><option>Cancelled</option></>}</select></Field>}
        </div>
        <div className="erp-report-filter-actions">
          <input className="erp-report-search" placeholder="Search report..." value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
          <button type="button" className="primary" onClick={() => setPage(1)}>Apply Filters</button>
          <button type="button" onClick={clearFilters}>Clear Filters</button>
        </div>
      </section>

      {kpis.length > 0 && <section className="erp-report-kpis">{kpis.map(item => <div key={item.label}><span>{item.label}</span><strong>{item.quantity ? quantityValue(item.value) : money(item.value, data)}</strong></div>)}</section>}

      {chartData.length > 0 && report.layout !== 'financial' && report.layout !== 'statement' && <section className="erp-report-charts">
        <div className="erp-report-chart-card"><h2>Breakdown</h2><div className="erp-report-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={chartData} dataKey="value" nameKey="name" innerRadius="52%" outerRadius="78%" paddingAngle={2}>{chartData.map((entry, index) => <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip formatter={(value, name, entry) => entry?.payload?.quantity ? quantityValue(value) : money(value, data)} /></PieChart></ResponsiveContainer></div></div>
        <div className="erp-report-chart-card"><h2>Comparison</h2><div className="erp-report-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData}><CartesianGrid stroke="#e6eaf0" strokeDasharray="3 3" /><XAxis dataKey="name" hide /><YAxis tickFormatter={value => chartData[0]?.quantity ? quantityValue(value) : money(value, data)} /><Tooltip formatter={(value, name, entry) => entry?.payload?.quantity ? quantityValue(value) : money(value, data)} /><Bar dataKey="value" fill="#1d3557" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div></div>
      </section>}

      <section className="panel erp-report-table-panel">
        <div className="erp-report-table-wrap"><table className="erp-report-table">
          <thead><tr>{columns.map(column => <th key={column.key}><button type="button" onClick={() => sortBy(column.key)}>{column.label}{sortKey === column.key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}</button></th>)}</tr></thead>
          <tbody>{visibleRows.map((row, index) => <tr key={row.id || row.voucher || row.code || index}>{columns.map(column => <td key={column.key} className={column.numeric ? 'numeric-cell' : ''}>{formatCell(row[column.key], data, column)}</td>)}</tr>)}</tbody>
        </table>{!rows.length && <div className="empty">No report data available for the selected filters.</div>}</div>
        <div className="erp-report-footer"><span>{rows.length} report row{rows.length === 1 ? '' : 's'}</span><div className="pagination"><button disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>Previous</button><span>Page {safePage} of {pageCount}</span><button disabled={safePage === pageCount} onClick={() => setPage(safePage + 1)}>Next</button></div></div>
      </section>

      <ProfessionalReportPreview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={report.title}
        data={data}
        period={`${from || 'All dates'} — ${to || 'All dates'}`}
        filters={[
          { label: 'Business', value: branch },
          { label: 'Entity', value: entity },
          { label: 'Transaction Type', value: transactionType },
          { label: 'Payment', value: payment },
          { label: 'Status', value: status },
          { label: 'Search', value: search }
        ]}
        kpis={kpis}
        columns={columns}
        rows={rows}
        formatValue={value => typeof value === 'number' ? money(value, data) : String(value ?? '')}
        preparedBy={getSession()?.employeeName}
        landscape={report.layout !== 'statement'}
      />
    </div>
  );
}
