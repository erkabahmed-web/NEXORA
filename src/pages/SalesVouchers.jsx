import React, { useMemo, useState } from 'react';
import { Check, Eye, Pencil, Plus, X } from 'lucide-react';
import { generateReferenceNumber, getData, getSession, hasPermission, logActivity, saveData } from '../services/storage';
import TradeElements, { getTradeElementKey, TradeElementSelector } from '../components/TradeElements';
import VoucherPreview from '../components/VoucherPreview';
import { ETHIOPIAN_PAYMENT_METHODS, generateVoucherNumber, getLoggedInEmployee } from '../utils/vouchers';

function recordName(record) {
  return record.name || record.fullName || record.organizationName || record.tradeName || record.code || '';
}

function isActive(record) {
  return String(record.state || record.status || 'Active').toLowerCase() !== 'inactive';
}

function recordKey(record) {
  return String(record.id || record.code || record.name || '');
}

function localDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function taxRate(value) {
  const match = String(value || '').match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function roundAmount(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function calculateLine(line, decimals) {
  const quantity = Number(line.quantity || 0);
  const unitPrice = Number(line.unitPrice || 0);
  const discount = roundAmount(Number(line.discount || 0), decimals);
  const rate = Number(line.taxRate || 0);
  const gross = roundAmount(quantity * unitPrice, decimals);
  const taxable = roundAmount(Math.max(0, gross - discount), decimals);
  const taxAmount = roundAmount(taxable * rate / 100, decimals);
  return { gross, taxable, taxAmount, total: roundAmount(taxable + taxAmount, decimals) };
}

function newLine() {
  return {
    id: generateReferenceNumber('VLI'),
    itemKey: '',
    itemType: '',
    itemName: '',
    barcode: '',
    description: '',
    uom: '',
    quantity: 1,
    unitPrice: 0,
    discount: 0,
    taxRate: 0
  };
}

function newVoucher(data) {
  const employee = getLoggedInEmployee(data);
  const id = generateVoucherNumber('sales-vouchers', { data });
  return {
    id,
    voucherNumber: id,
    date: localDate(),
    customerId: '',
    customer: '',
    salespersonId: employee.id,
    salesperson: employee.name,
    preparedBy: employee.name,
    paymentMethod: 'Cash',
    amountPaid: 0,
    remarks: '',
    status: 'Draft',
    lines: [newLine()]
  };
}

function totalsFor(lines, decimals) {
  return lines.reduce((totals, line) => {
    const amounts = calculateLine(line, decimals);
    totals.subtotal += amounts.gross;
    totals.discount += roundAmount(Number(line.discount || 0), decimals);
    totals.tax += amounts.taxAmount;
    totals.total += amounts.total;
    return totals;
  }, { subtotal: 0, discount: 0, tax: 0, total: 0 });
}

export default function SalesVouchers() {
  const username = getSession()?.username;
  const canCreate = hasPermission(username, 'sales-vouchers', 'create');
  const canEdit = hasPermission(username, 'sales-vouchers', 'edit');
  const canApprove = hasPermission(username, 'sales-vouchers', 'approve');
  const canReject = hasPermission(username, 'sales-vouchers', 'reject') || hasPermission(username, 'sales-vouchers', 'delete');
  const canPrint = hasPermission(username, 'sales-vouchers', 'print');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [editing, setEditing] = useState(null);
  const [preview, setPreview] = useState(null);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState(null);
  const data = useMemo(() => getData(), [refreshVersion]);
  const customers = (data.customers || []).filter(isActive);
  const employees = (data.employees || []).filter(isActive);
  const catalog = [
    ...(data.items || []).filter(isActive).map(record => ({ ...record, itemType: 'item' })),
    ...(data.products || []).filter(isActive).map(record => ({ ...record, itemType: 'product' })),
    ...(data.services || []).filter(isActive).map(record => ({ ...record, itemType: 'service' }))
  ];
  const currency = (data.miscLibraries?.currencies || []).find(item => item.isBaseCurrency && item.status !== 'Inactive')
    || (data.miscLibraries?.currencies || [])[0];
  const decimals = Number.isInteger(Number(currency?.decimalPlaces)) && Number(currency.decimalPlaces) >= 0 && Number(currency.decimalPlaces) <= 6
    ? Number(currency.decimalPlaces)
    : 2;
  const configuredPaymentMethods = (data.miscLibraries?.paymentMethods || [])
    .filter(isActive)
    .map(method => method.name)
    .filter(Boolean);
  const methods = [...new Set([...ETHIOPIAN_PAYMENT_METHODS, ...configuredPaymentMethods])];
  const vouchers = (data.salesVouchers || []).filter(voucher => {
    const query = search.trim().toLowerCase();
    return !query || [voucher.voucherNumber, voucher.customer, voucher.salesperson, voucher.status]
      .some(value => String(value || '').toLowerCase().includes(query));
  });

  const formatCurrency = amount => {
    const value = Number(amount || 0).toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
    if (currency?.symbol) return `${currency.symbol}${currency.symbol.length === 1 ? '' : ' '}${value}`;
    return currency?.code ? `${currency.code} ${value}` : value;
  };
  const showMessage = (text, type = 'error') => setMessage({ text, type });

  const beginNew = () => {
    if (!canCreate) { showMessage('You do not have Create permission for sales vouchers.'); return; }
    setMessage(null);
    setEditing(newVoucher(data));
  };

  const updateHeader = (key, value) => {
    setEditing(current => ({ ...current, [key]: value }));
    setMessage(null);
  };

  const updateLine = (lineId, patch) => {
    setEditing(current => ({
      ...current,
      lines: current.lines.map(line => line.id === lineId ? { ...line, ...patch } : line)
    }));
    setMessage(null);
  };

  const selectCatalogItem = (lineId, item) => {
    if (!item) {
      updateLine(lineId, { itemKey: '', itemType: '', itemName: '', barcode: '', description: '', uom: '', unitPrice: 0, taxRate: 0 });
      return;
    }
    const itemKey = getTradeElementKey(item);
    const rate = taxRate(item.tax);
    const listedPrice = Number(item.sellingPrice ?? item.price ?? 0);
    const priceIncludesTax = (item.priceType || 'After VAT') === 'After VAT' && rate > 0;
    updateLine(lineId, {
      itemKey,
      itemType: item.itemType,
      itemName: recordName(item),
      barcode: item.barcode || '',
      description: item.description || '',
      uom: item.uom || item.unit || (item.itemType === 'service' ? 'Service' : ''),
      unitPrice: roundAmount(priceIncludesTax ? listedPrice / (1 + rate / 100) : listedPrice, 6),
      taxRate: rate
    });
  };

  const validateVoucher = (voucher, latestData) => {
    if (!voucher.date) return 'Enter a voucher date.';
    const customer = (latestData.customers || []).find(row => recordKey(row) === voucher.customerId && isActive(row));
    if (!customer) return 'Select an active customer.';
    if (!voucher.lines?.length) return 'Add at least one voucher line.';
    const activeCatalog = [
      ...(latestData.items || []).filter(isActive).map(record => ({ ...record, itemType: 'item' })),
      ...(latestData.products || []).filter(isActive).map(record => ({ ...record, itemType: 'product' })),
      ...(latestData.services || []).filter(isActive).map(record => ({ ...record, itemType: 'service' }))
    ];
    for (const line of voucher.lines) {
      const selectedItem = activeCatalog.find(item => `${item.itemType}:${recordKey(item)}` === line.itemKey);
      if (!selectedItem) return 'Choose an active item, product, or service for every line.';
      const registeredUnit = (latestData.miscLibraries?.unitsOfMeasurement || []).find(unit =>
        [unit.name, unit.code, unit.symbol].filter(Boolean).includes(line.uom)
      );
      if (registeredUnit && !isActive(registeredUnit)) return 'The selected item uses an inactive unit of measurement.';
      if (!Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0) return 'Each line quantity must be greater than zero.';
      if (!Number.isFinite(Number(line.unitPrice)) || Number(line.unitPrice) < 0) return 'Each unit price must be zero or greater.';
      const gross = Number(line.quantity) * Number(line.unitPrice);
      if (!Number.isFinite(Number(line.discount)) || Number(line.discount) < 0 || Number(line.discount) > gross) {
        return 'Each line discount must be between zero and its gross amount.';
      }
      if (!Number.isFinite(Number(line.taxRate)) || Number(line.taxRate) < 0 || Number(line.taxRate) > 100) {
        return 'Tax rates must be between zero and 100 percent.';
      }
    }
    if (!Number.isFinite(Number(voucher.amountPaid)) || Number(voucher.amountPaid) < 0) {
      return 'Amount Paid must be zero or greater.';
    }
    return '';
  };

  const persistVoucher = status => {
    const requiredAction = status === 'Confirmed' ? 'approve' : editing?.id ? 'edit' : 'create';
    if (!hasPermission(username, 'sales-vouchers', requiredAction)) {
      showMessage(`You do not have ${requiredAction.toUpperCase()} permission for sales vouchers.`);
      return;
    }
    const latestData = getData();
    const existing = (latestData.salesVouchers || []).find(voucher => voucher.id === editing.id);
    if (existing && existing.status !== 'Draft') {
      showMessage('Only draft vouchers can be edited or confirmed.');
      return;
    }
    const validationError = validateVoucher(editing, latestData);
    if (validationError) {
      showMessage(validationError);
      return;
    }
    const selectedCustomer = customers.find(row => recordKey(row) === editing.customerId)
      || (latestData.customers || []).find(row => recordKey(row) === editing.customerId);
    const selectedEmployee = employees.find(row => recordKey(row) === editing.salespersonId)
      || (latestData.employees || []).find(row => recordKey(row) === editing.salespersonId);
    const lines = editing.lines.map(line => {
      const amounts = calculateLine(line, decimals);
      return {
        ...line,
        quantity: Number(line.quantity),
        unitPrice: Number(line.unitPrice),
        discount: roundAmount(Number(line.discount), decimals),
        taxRate: Number(line.taxRate),
        grossAmount: amounts.gross,
        taxAmount: amounts.taxAmount,
        lineTotal: amounts.total
      };
    });
    const totals = totalsFor(lines, decimals);
    const voucher = {
      ...editing,
      customer: recordName(selectedCustomer),
      salesperson: selectedEmployee ? recordName(selectedEmployee) : getLoggedInEmployee(latestData).name,
      preparedBy: getLoggedInEmployee(latestData).name,
      paymentMethod: editing.paymentMethod || methods[0] || 'Cash',
      status,
      lines,
      subtotal: roundAmount(totals.subtotal, decimals),
      discountTotal: roundAmount(totals.discount, decimals),
      taxTotal: roundAmount(totals.tax, decimals),
      grandTotal: roundAmount(totals.total, decimals),
      amountPaid: roundAmount(Math.max(0, Number(editing.amountPaid || 0)), decimals),
      exchangeAmount: roundAmount(Math.max(0, Number(editing.amountPaid || 0) - totals.total), decimals),
      ...(status === 'Confirmed' ? { confirmedAt: new Date().toISOString(), inventoryPosted: true } : {})
    };

    if (status === 'Confirmed') {
      const hasExistingSale = [...(latestData.sales || []), ...(latestData.creditSales || [])]
        .some(sale => sale.voucherId === voucher.id);
      if (hasExistingSale) {
        showMessage('This voucher already has sales records. It was not posted again.');
        return;
      }
      const stockBalances = [...(latestData.stockBalances || [])].map(balance => ({ ...balance }));
      const stockMovements = [...(latestData.stockMovements || [])];
      const store = (latestData.stores || []).find(row => row.name === 'Main Store' && isActive(row))?.name
        || (latestData.stores || []).find(isActive)?.name
        || 'Main Store';
      const requiredStock = new Map();
      lines.filter(line => line.itemType !== 'service').forEach(line => {
        requiredStock.set(line.itemName, (requiredStock.get(line.itemName) || 0) + line.quantity);
      });
      for (const [itemName, quantity] of requiredStock) {
        const available = stockBalances
          .filter(balance => balance.item === itemName && balance.store === store)
          .reduce((sum, balance) => sum + Math.max(0, Number(balance.quantity || 0)), 0);
        if (available < quantity) {
          showMessage(`Insufficient stock for ${itemName} at ${store}. Available: ${available}; required: ${quantity}.`);
          return;
        }
      }
      for (const [itemName, quantity] of requiredStock) {
        let remaining = quantity;
        const matchingBalances = stockBalances.filter(row => row.item === itemName && row.store === store);
        for (const balance of matchingBalances) {
          const available = Math.max(0, Number(balance.quantity || 0));
          const deducted = Math.min(available, remaining);
          balance.quantity = Number(balance.quantity || 0) - deducted;
          remaining -= deducted;
          if (remaining <= 0) break;
        }
        if (remaining > 0) {
          setMessage({ text: `Insufficient stock for ${itemName} at ${store}. The voucher was not posted.`, type: 'error' });
          return;
        }
        const balance = stockBalances
          .filter(row => row.item === itemName && row.store === store)
          .reduce((sum, row) => sum + Number(row.quantity || 0), 0);
        stockMovements.unshift({
          id: generateReferenceNumber('MOV'),
          date: voucher.date,
          reference: voucher.voucherNumber,
          item: itemName,
          uom: lines.find(line => line.itemName === itemName)?.uom || '',
          store,
          description: `Sale voucher ${voucher.voucherNumber}`,
          received: 0,
          issued: quantity,
          balance
        });
      }
      const saleRows = lines.map(line => ({
        id: `${voucher.id}:${line.id}`,
        voucherId: voucher.id,
        voucherNumber: voucher.voucherNumber,
        reference: voucher.voucherNumber,
        date: voucher.date,
        customer: voucher.customer,
        salesperson: voucher.salesperson,
        paymentMethod: voucher.paymentMethod,
        item: line.itemName,
        itemType: line.itemType,
        barcode: line.barcode,
        description: line.description,
        uom: line.uom,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        discount: line.discount,
        tax: line.taxAmount,
        taxRate: line.taxRate,
        subtotal: line.grossAmount - line.discount,
        grandTotal: line.lineTotal,
        totalAmount: line.lineTotal,
        status: 'Confirmed',
        ...( /credit|direct bill/i.test(voucher.paymentMethod)
          ? { creditStatus: 'Outstanding', outstandingBalance: line.lineTotal, amountPaid: 0 }
          : { amountPaid: line.lineTotal })
      }));
      const salesSection = /credit|direct bill/i.test(voucher.paymentMethod) ? 'creditSales' : 'sales';
      latestData[salesSection] = [...saleRows, ...(latestData[salesSection] || [])];
      latestData.stockBalances = stockBalances;
      latestData.stockMovements = stockMovements;
    }

    latestData.salesVouchers = existing
      ? (latestData.salesVouchers || []).map(row => row.id === voucher.id ? voucher : row)
      : [voucher, ...(latestData.salesVouchers || [])];
    saveData(latestData);
    logActivity(`${status === 'Confirmed' ? 'Confirmed' : 'Saved'} sales voucher`, 'Sales Vouchers', status === 'Confirmed' ? 'Confirm' : 'Create', voucher.voucherNumber);
    setEditing(null);
    showMessage(`Voucher ${voucher.voucherNumber} ${status === 'Confirmed' ? 'confirmed' : 'saved as draft'}.`, 'success');
    setRefreshVersion(version => version + 1);
  };

  const cancelVoucher = voucher => {
    if (!canReject) {
      showMessage('You do not have Reject or Delete permission for sales vouchers.');
      return;
    }
    if (voucher.status === 'Cancelled') return;
    const reason = window.prompt('Enter a reason for cancelling this voucher:');
    if (!reason?.trim()) {
      showMessage('A cancellation reason is required.');
      return;
    }
    if (!window.confirm(`Cancel voucher ${voucher.voucherNumber}?`)) return;
    const latestData = getData();
    const current = (latestData.salesVouchers || []).find(row => row.id === voucher.id);
    if (!current || current.status === 'Cancelled') {
      showMessage('This voucher is already cancelled or no longer exists.');
      return;
    }
    if (current.status === 'Confirmed' && current.inventoryPosted) {
      const stockBalances = [...(latestData.stockBalances || [])].map(balance => ({ ...balance }));
      const stockMovements = [...(latestData.stockMovements || [])];
      const store = (latestData.stores || []).find(row => row.name === 'Main Store' && isActive(row))?.name
        || (latestData.stores || []).find(isActive)?.name
        || 'Main Store';
      current.lines.filter(line => line.itemType !== 'service').forEach(line => {
        let balance = stockBalances.find(row => row.item === line.itemName && row.store === store);
        if (!balance) {
          balance = { id: generateReferenceNumber('BAL'), item: line.itemName, store, quantity: 0 };
          stockBalances.push(balance);
        }
        balance.quantity = Number(balance.quantity || 0) + Number(line.quantity || 0);
        stockMovements.unshift({
          id: generateReferenceNumber('MOV'),
          date: localDate(),
          reference: current.voucherNumber,
          item: line.itemName,
          uom: line.uom || '',
          store,
          description: `Cancellation reversal: ${current.voucherNumber}`,
          received: Number(line.quantity || 0),
          issued: 0,
          balance: balance.quantity
        });
      });
      latestData.stockBalances = stockBalances;
      latestData.stockMovements = stockMovements;
      latestData.sales = (latestData.sales || []).map(row => row.voucherId === current.id ? { ...row, status: 'Cancelled' } : row);
      latestData.creditSales = (latestData.creditSales || []).map(row => row.voucherId === current.id ? { ...row, status: 'Cancelled', creditStatus: 'Cancelled' } : row);
    }
    const cancelled = {
      ...current,
      status: 'Cancelled',
      cancelledAt: new Date().toISOString(),
      cancelledBy: getSession()?.username || '',
      cancellationReason: reason.trim()
    };
    latestData.salesVouchers = (latestData.salesVouchers || []).map(row => row.id === current.id ? cancelled : row);
    saveData(latestData);
    logActivity('Cancelled sales voucher', 'Sales Vouchers', 'Cancel', current.voucherNumber);
    showMessage(`Voucher ${current.voucherNumber} cancelled.`, 'success');
    setRefreshVersion(version => version + 1);
  };

  const editDraft = voucher => {
    if (!canEdit) { showMessage('You do not have Edit permission for sales vouchers.'); return; }
    if (voucher.status !== 'Draft') return;
    setMessage(null);
    setEditing({ ...voucher, lines: voucher.lines?.length ? voucher.lines : [newLine()] });
  };

  const displayTotals = editing ? totalsFor(editing.lines, decimals) : null;
  const displayExchangeAmount = editing
    ? Math.max(0, Number(editing.amountPaid || 0) - Number(displayTotals?.total || 0))
    : 0;

  return (
    <div className={`sales-vouchers${editing ? ' voucher-preparation-page' : ''}`}>
      <div className="page-heading">
        <div><p>Sales</p><h1>Prepare Vouchers</h1></div>
        {!editing && <button className="primary" disabled={!canCreate} onClick={beginNew}><Plus aria-hidden="true" /> New Voucher</button>}
      </div>
      {message && <div className={`sales-voucher-message ${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>{message.text}</div>}

      {editing ? (
        <section className="panel sales-voucher-editor">
          <div className="sales-voucher-editor-toolbar">
            <button type="button" onClick={() => { setEditing(null); setMessage(null); }} aria-label="Close voucher editor"><X aria-hidden="true" /></button>
          </div>
          <div className="form-grid sales-voucher-header transaction-header-grid cash-sales-voucher-header">
            <label>Voucher Number<input value={editing.voucherNumber} readOnly /></label>
            <label>Voucher Date<input type="date" value={editing.date || ''} onChange={event => updateHeader('date', event.target.value)} required /></label>
            <label>Customer<select value={editing.customerId || ''} onChange={event => updateHeader('customerId', event.target.value)} required>
              <option value="">Select customer...</option>
              {customers.map(customer => <option key={recordKey(customer)} value={recordKey(customer)}>{recordName(customer)}</option>)}
            </select></label>
            <label>Payment Method<select value={editing.paymentMethod || methods[0] || 'Cash'} onChange={event => updateHeader('paymentMethod', event.target.value)}>
              {methods.map(method => <option key={method} value={method}>{method}</option>)}
            </select></label>
            <label className="remarks-header">Remarks<input type="text" value={editing.remarks || ''} onChange={event => updateHeader('remarks', event.target.value)} /></label>
          </div>

          <TradeElements
            disabled={editing.id ? !canEdit : !canCreate}
            onAddLine={() => setEditing(current => ({ ...current, lines: [...current.lines, newLine()] }))}
          >
          <div className="table-wrap sales-voucher-lines-wrap">
            <table className="sales-voucher-lines">
              <thead><tr><th>Trade Elements</th><th>Barcode</th><th>Description</th><th>UOM</th><th>Quantity</th><th>Unit Price</th><th>Discount</th><th>Tax %</th><th>Line Total</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {editing.lines.map(line => {
                  const amounts = calculateLine(line, decimals);
                  return <tr key={line.id}>
                    <td><TradeElementSelector
                      items={catalog}
                      value={line.itemKey || ''}
                      ariaLabel="Item, product, or service"
                      onSelect={item => selectCatalogItem(line.id, item)}
                    /></td>
                    <td>{line.barcode || '—'}</td>
                    <td><input aria-label="Description" value={line.description || ''} onChange={event => updateLine(line.id, { description: event.target.value })} /></td>
                    <td>{line.uom || '—'}</td>
                    <td><input aria-label="Quantity" type="number" min="0.001" step="any" value={line.quantity} onChange={event => updateLine(line.id, { quantity: event.target.value })} required /></td>
                    <td><input aria-label="Unit price" type="number" min="0" step="any" value={line.unitPrice} onChange={event => updateLine(line.id, { unitPrice: event.target.value })} required /></td>
                    <td><input aria-label="Discount" type="number" min="0" step="any" value={line.discount} onChange={event => updateLine(line.id, { discount: event.target.value })} /></td>
                    <td><input aria-label="Tax rate" type="number" min="0" max="100" step="any" value={line.taxRate} onChange={event => updateLine(line.id, { taxRate: event.target.value })} /></td>
                    <td className="numeric-cell">{formatCurrency(amounts.total)}</td>
                    <td><button className="sales-voucher-remove-line" type="button" disabled={editing.id ? !canEdit : !canCreate} onClick={() => setEditing(current => ({ ...current, lines: current.lines.filter(row => row.id !== line.id) }))} aria-label={`Remove ${line.itemName || 'voucher'} line`}><X aria-hidden="true" /></button></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          </TradeElements>

          <div className="sales-voucher-footer">
            <div className="sales-voucher-actions">
              <button type="button" disabled={editing.id ? !canEdit : !canCreate} onClick={() => {
                const error = validateVoucher(editing, data);
                if (error) { showMessage(error); return; }
                const employee = getLoggedInEmployee(data);
                const customer = customers.find(row => recordKey(row) === editing.customerId);
                setPreview({
                  ...editing,
                  customer: recordName(customer),
                  preparedBy: employee.name,
                  lines: editing.lines.map(line => ({ ...line, ...calculateLine(line, decimals) })),
                  grandTotal: displayTotals.total
                });
              }}>See Preview</button>
              <button type="button" disabled={editing.id ? !canEdit : !canCreate} onClick={() => persistVoucher('Draft')}>Save Draft</button>
              <button className="primary" type="button" disabled={!canApprove} onClick={() => persistVoucher('Confirmed')}><Check aria-hidden="true" /> Submit / Confirm</button>
            </div>
            <dl className="sales-voucher-totals">
              <div><dt>Subtotal</dt><dd>{formatCurrency(displayTotals.subtotal)}</dd></div>
              <div><dt>Discount</dt><dd>{formatCurrency(displayTotals.discount)}</dd></div>
              <div><dt>Tax</dt><dd>{formatCurrency(displayTotals.tax)}</dd></div>
              <div className="total"><dt>Total</dt><dd>{formatCurrency(displayTotals.total)}</dd></div>
              <div className="amount-paid-row"><dt>Amount Paid</dt><dd><input aria-label="Amount Paid" type="number" min="0" step="any"
                value={editing.amountPaid ?? 0}
                onChange={event => updateHeader('amountPaid', Math.max(0, Number(event.target.value || 0)))}
              /></dd></div>
              <div className="exchange-amount-row"><dt>Exchange Amount</dt><dd>{formatCurrency(displayExchangeAmount)}</dd></div>
            </dl>
          </div>
        </section>
      ) : (
        <section className="panel">
          <div className="filter-bar sales-voucher-filter"><input placeholder="Search vouchers..." value={search} onChange={event => setSearch(event.target.value)} /></div>
          <div className="table-wrap">
            <table className="sales-voucher-list">
              <thead><tr><th>Voucher Number</th><th>Date</th><th>Customer</th><th>Salesperson</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {vouchers.map(voucher => <tr key={voucher.id}>
                  <td>{voucher.voucherNumber}</td><td>{voucher.date}</td><td>{voucher.customer}</td><td>{voucher.salesperson || '—'}</td>
                  <td className="numeric-cell">{formatCurrency(voucher.grandTotal)}</td>
                  <td><span className={`voucher-status ${(voucher.status || 'Draft').toLowerCase()}`}>{voucher.status || 'Draft'}</span></td>
                  <td className="sales-voucher-row-actions">
                    <button type="button" onClick={() => setPreview(voucher)} aria-label={`Preview ${voucher.voucherNumber}`}><Eye aria-hidden="true" /></button>
                    {voucher.status === 'Draft' && <button type="button" disabled={!canEdit} onClick={() => editDraft(voucher)} aria-label={`Edit ${voucher.voucherNumber}`}><Pencil aria-hidden="true" /></button>}
                    {voucher.status !== 'Cancelled' && <button type="button" className="danger" disabled={!canReject} onClick={() => cancelVoucher(voucher)} aria-label={`Cancel ${voucher.voucherNumber}`}>Cancel</button>}
                  </td>
                </tr>)}
              </tbody>
            </table>
            {!vouchers.length && <div className="empty">No vouchers found.</div>}
          </div>
        </section>
      )}

      {preview && <VoucherPreview
        title="Sales Voucher"
        voucherNumber={preview.voucherNumber}
        companyName={data.company?.name}
        company={data.company}
        preparedBy={preview.preparedBy}
        partyLabel="Customer"
        partyName={preview.customer}
        fields={[
          { label: 'Date', value: preview.date },
          { label: 'Customer', value: preview.customer },
          { label: 'Payment Method', value: preview.paymentMethod },
          { label: 'Remarks', value: preview.remarks }
        ]}
        columns={[
          { key: 'itemName', label: 'Trade Element' },
          { key: 'barcode', label: 'Barcode' },
          { key: 'uom', label: 'UOM' },
          { key: 'quantity', label: 'Qty' },
          { key: 'unitPrice', label: 'Unit Price', render: line => formatCurrency(line.unitPrice) },
          { key: 'discount', label: 'Discount', render: line => formatCurrency(line.discount) },
          { key: 'taxAmount', label: 'Tax', render: line => formatCurrency(line.taxAmount ?? calculateLine(line, decimals).taxAmount) },
          { key: 'lineTotal', label: 'Total', render: line => formatCurrency(line.lineTotal ?? calculateLine(line, decimals).total) }
        ]}
        lines={preview.lines || []}
        total={preview.grandTotal ?? totalsFor(preview.lines || [], decimals).total}
        summary={[
          { label: 'Subtotal', value: formatCurrency(preview.subtotal ?? totalsFor(preview.lines || [], decimals).subtotal) },
          { label: 'Discount', value: formatCurrency(preview.discountTotal ?? totalsFor(preview.lines || [], decimals).discount) },
          { label: 'Tax', value: formatCurrency(preview.taxTotal ?? totalsFor(preview.lines || [], decimals).tax) },
          { label: 'Total', value: formatCurrency(preview.grandTotal ?? totalsFor(preview.lines || [], decimals).total), emphasized: true },
          { label: 'Amount Paid', value: formatCurrency(preview.amountPaid ?? 0) },
          { label: 'Exchange Amount', value: formatCurrency(preview.exchangeAmount ?? Math.max(0, (preview.amountPaid ?? 0) - (preview.grandTotal ?? 0))), emphasized: true }
        ]}
        formatCurrency={formatCurrency}
        onClose={() => setPreview(null)}
        canPrint={canPrint}
      />}
    </div>
  );
}
