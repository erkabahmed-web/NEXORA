import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { TradeElementSelector, getTradeElementKey, getTradeElementName } from './TradeElements';

function numberValue(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function quantityText(value) {
  return numberValue(value).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3
  });
}

export default function VoucherItemEntry({
  items,
  lines,
  onChangeLines,
  moduleKey,
  lineConfig,
  data,
  editing,
  disabled = false,
  stockFor,
  formatCurrency,
  notify
}) {
  const blank = useMemo(() => ({
    id: '',
    itemKey: '',
    item: '',
    uom: '',
    quantity: 1,
    unitPrice: 0,
    discount: 0,
    tax: 0
  }), []);
  const [draft, setDraft] = useState(blank);
  const [editingId, setEditingId] = useState('');

  useEffect(() => {
    setDraft(blank);
    setEditingId('');
  }, [moduleKey, blank]);

  const quantityKey = lineConfig?.quantityKey || 'quantity';
  const unitPriceKey = lineConfig?.unitPriceKey;
  const discountKey = lineConfig?.discountKey;
  const taxKey = lineConfig?.taxKey;

  const sourceStore = editing?.sourceStore || editing?.issuingStore || editing?.store || 'Main Store';
  const destinationStore = editing?.destinationStore || '';
  const stockStore = moduleKey === 'store-transfer' ? sourceStore : sourceStore;

  const stockContext = useMemo(() => {
    if (!draft.item) return { current: 0, projected: 0, destination: 0 };
    const current = numberValue(stockFor(draft.item, stockStore));
    const quantity = numberValue(draft[quantityKey] ?? draft.quantity);
    let reservedDecrease = 0;
    let reservedIncrease = 0;
    lines.forEach(line => {
      if (editingId && line.id === editingId) return;
      if (line.item !== draft.item) return;
      const lineQuantity = numberValue(line[quantityKey] ?? line.quantity);
      if (['cash-sales', 'credit-sales', 'sale', 'store-issue', 'issue', 'store-transfer', 'transfer', 'purchase-return'].includes(moduleKey)) reservedDecrease += lineQuantity;
      if (['goods-receiving', 'receive', 'opening-balance', 'opening', 'store-return', 'return', 'sales-return'].includes(moduleKey)) reservedIncrease += lineQuantity;
    });
    const increaseEffects = ['goods-receiving', 'sales-return', 'store-return', 'opening-balance'];
    const decreaseEffects = ['cash-sales', 'credit-sales', 'store-issue', 'store-transfer', 'purchase-order'];
    let projected = current - reservedDecrease + reservedIncrease;
    let destination = destinationStore ? numberValue(stockFor(draft.item, destinationStore)) : 0;

    if (increaseEffects.includes(moduleKey)) projected += quantity;
    if (moduleKey === 'goods-receiving') projected += Math.max(0, quantity - numberValue(draft.damagedQuantity));
    if (decreaseEffects.includes(moduleKey)) projected -= quantity;
    if (moduleKey === 'purchase-order') projected = current;
    if (moduleKey === 'stock-adjustment') projected = numberValue(draft.physicalQuantity);
    if (moduleKey === 'store-transfer') {
      projected = current - reservedDecrease - quantity;
      destination = destination ? destination + reservedIncrease + quantity : quantity;
    }
    return { current, projected, destination };
  }, [draft, lines, editingId, quantityKey, stockFor, stockStore, destinationStore, moduleKey]);

  const selectItem = item => {
    if (!item) {
      setDraft({ ...blank, [quantityKey]: 1 });
      return;
    }
    const name = getTradeElementName(item);
    const listedPrice = moduleKey === 'purchase-order'
      ? numberValue(item.costPrice ?? item.cost ?? item.sellingPrice ?? item.price)
      : numberValue(item.sellingPrice ?? item.price ?? item.costPrice ?? item.cost);
    const taxMatch = String(item.tax || '').match(/\d+(?:\.\d+)?/);
    setDraft(current => ({
      ...current,
      id: editingId,
      itemKey: getTradeElementKey(item),
      item: name,
      uom: item.uom || item.unit || (item.type === 'Service' ? 'Service' : ''),
      [quantityKey]: numberValue(current[quantityKey] || 1) || 1,
      ...(unitPriceKey ? { [unitPriceKey]: listedPrice } : {}),
      ...(taxKey ? { [taxKey]: taxMatch ? numberValue(taxMatch[0]) : 0 } : {})
    }));
  };

  const updateDraft = (key, value) => {
    setDraft(current => ({ ...current, [key]: value }));
  };

  const lineQuantity = line => numberValue(line[quantityKey] ?? line.quantity);
  const lineUnitPrice = line => numberValue(line[unitPriceKey]);
  const lineDiscount = line => numberValue(line[discountKey]);
  const lineTax = line => numberValue(line[taxKey]);
  const lineTaxAmount = line => {
    const gross = lineQuantity(line) * lineUnitPrice(line);
    const taxable = Math.max(0, gross - lineDiscount(line));
    return Math.max(0, taxable * lineTax(line) / 100);
  };
  const lineTotal = line => {
    const gross = lineQuantity(line) * lineUnitPrice(line);
    if (moduleKey === 'cash-sales' || moduleKey === 'credit-sales' || moduleKey === 'purchase-order') {
      return Math.max(0, gross - lineDiscount(line) + lineTaxAmount(line));
    }
    return gross;
  };

  const projectedForLine = line => {
    if (!line.item) return null;
    const quantity = lineQuantity(line);
    const current = numberValue(stockFor(line.item, line.store || stockStore));
    if (moduleKey === 'store-transfer') {
      return current - quantity;
    }
    if (['cash-sales', 'credit-sales', 'store-issue', 'purchase-order'].includes(moduleKey)) return current - quantity;
    if (['goods-receiving', 'sales-return', 'store-return', 'opening-balance'].includes(moduleKey)) return current + quantity;
    if (moduleKey === 'stock-adjustment') return numberValue(line.physicalQuantity);
    return current;
  };

  const addDraft = () => {
    if (!draft.item) {
      notify?.('Select a trade element before adding.');
      return;
    }
    const quantity = numberValue(draft[quantityKey] ?? draft.quantity);
    if (quantity <= 0) {
      notify?.(`${lineConfig.quantityLabel || 'Quantity'} must be greater than zero.`);
      return;
    }
    if (unitPriceKey && (!Number.isFinite(numberValue(draft[unitPriceKey])) || numberValue(draft[unitPriceKey]) < 0)) {
      notify?.('Unit price must be zero or greater.');
      return;
    }

    if (editingId) {
      onChangeLines(lines.map(line => line.id === editingId ? {
        ...line,
        ...draft,
        quantity,
        [quantityKey]: quantity,
        ...(unitPriceKey ? { [unitPriceKey]: numberValue(draft[unitPriceKey]) } : {}),
        ...(discountKey ? { [discountKey]: numberValue(draft[discountKey]) } : {}),
        ...(taxKey ? { [taxKey]: numberValue(draft[taxKey]) } : {})
      } : line));
    } else {
      const existing = lines.find(line =>
        line.itemKey === draft.itemKey
        && (line.uom || '') === (draft.uom || '')
        && (line.store || '') === (draft.store || stockStore)
      );
      if (existing) {
        const samePrice = !unitPriceKey || numberValue(existing[unitPriceKey]) === numberValue(draft[unitPriceKey]);
        const sameDiscount = !discountKey || numberValue(existing[discountKey]) === numberValue(draft[discountKey]);
        const sameTax = !taxKey || numberValue(existing[taxKey]) === numberValue(draft[taxKey]);
        if (!samePrice || !sameDiscount || !sameTax) {
          notify?.('This product already exists with different price, discount, or tax settings. Edit the existing line or use matching settings.');
          return;
        }
        onChangeLines(lines.map(line => line.id === existing.id ? {
          ...line,
          quantity: numberValue(line[quantityKey] ?? line.quantity) + quantity,
          [quantityKey]: numberValue(line[quantityKey] ?? line.quantity) + quantity
        } : line));
      } else {
        onChangeLines([...lines, {
          ...draft,
          id: draft.id || `line-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          quantity,
          [quantityKey]: quantity,
          store: stockStore,
          ...(unitPriceKey ? { [unitPriceKey]: numberValue(draft[unitPriceKey]) } : {}),
          ...(discountKey ? { [discountKey]: numberValue(draft[discountKey]) } : {}),
          ...(taxKey ? { [taxKey]: numberValue(draft[taxKey]) } : {})
        }]);
      }
    }
    setDraft(blank);
    setEditingId('');
  };

  const editLine = line => {
    setEditingId(line.id);
    setDraft({
      ...blank,
      ...line,
      quantity: lineQuantity(line),
      [quantityKey]: lineQuantity(line)
    });
  };

  const removeLine = line => {
    onChangeLines(lines.filter(row => row.id !== line.id));
    if (editingId === line.id) {
      setDraft(blank);
      setEditingId('');
    }
  };

  return (
    <section className="voucher-item-entry">
      <div className="voucher-store-stock">
        <div>
          <span>Selected Store / Warehouse</span>
          <strong>{moduleKey === 'store-transfer' ? sourceStore : sourceStore}</strong>
        </div>
        <div className="voucher-stock-balance">
          <span>Available Stock</span>
          <strong>{quantityText(stockContext.current)} {draft.uom || ''}</strong>
        </div>
      </div>

      {moduleKey === 'store-transfer' && <div className="voucher-transfer-balance">
        <div><span>Source Balance</span><strong>{quantityText(stockContext.projected)} {draft.uom || ''}</strong></div>
        <div><span>Destination Balance</span><strong>{quantityText(stockContext.destination)} {draft.uom || ''}</strong></div>
      </div>}

      <div className="voucher-item-entry-grid">
        <div className="voucher-entry-product">
          <span>Trade Element Finder</span>
          <TradeElementSelector
            items={items}
            value={draft.itemKey || ''}
            ariaLabel="Trade Element Finder"
            placeholder="Search and select product..."
            disabled={disabled}
            onSelect={selectItem}
          />
        </div>
        <label><span>UOM</span><input value={draft.uom || ''} readOnly /></label>
        <label><span>{lineConfig.quantityLabel || 'Quantity'}</span><input type="number" min="0.001" step="any" value={draft[quantityKey] ?? draft.quantity ?? 1}
          disabled={disabled} onChange={event => updateDraft(quantityKey, event.target.value)} /></label>
        {unitPriceKey && <label><span>{unitPriceKey === 'unitCost' ? 'Unit Cost' : 'Unit Price'}</span><input type="number" min="0" step="any" value={draft[unitPriceKey] ?? 0}
          disabled={disabled} onChange={event => updateDraft(unitPriceKey, event.target.value)} /></label>}
        {discountKey && <label><span>Discount</span><input type="number" min="0" step="any" value={draft[discountKey] ?? 0}
          disabled={disabled} onChange={event => updateDraft(discountKey, event.target.value)} /></label>}
        {taxKey && <label><span>Tax Rate (%)</span><input type="number" min="0" max="100" step="any" value={draft[taxKey] ?? 0}
          disabled={disabled} onChange={event => updateDraft(taxKey, event.target.value)} /></label>}
        {(lineConfig.extraFields || []).map(([key, label]) => <label key={key}><span>{label}</span><input type="number" min="0" step="any" value={draft[key] ?? 0}
          disabled={disabled} onChange={event => updateDraft(key, event.target.value)} /></label>)}
        <div className="voucher-entry-calculation"><span>Line Total</span><strong>{formatCurrency(lineTotal(draft))}</strong></div>
        {moduleKey !== 'store-transfer' && <div className="voucher-entry-projected"><span>Projected Balance</span><strong>{quantityText(stockContext.projected)} {draft.uom || ''}</strong></div>}
        <button type="button" className="voucher-entry-add" disabled={disabled} onClick={addDraft}>{editingId ? 'Update' : '+ Add'}</button>
      </div>

      <div className="table-wrap voucher-added-items-wrap">
        <table className="sales-voucher-lines voucher-added-items">
          <thead><tr>
            <th>Trade Element</th><th>UOM</th><th>{lineConfig.quantityLabel || 'Quantity'}</th>
            {unitPriceKey && <th>{unitPriceKey === 'unitCost' ? 'Unit Cost' : 'Unit Price'}</th>}
            {discountKey && <th>Discount</th>}
            {taxKey && <th>Tax Rate (%)</th>}
            {taxKey && <th>Tax Amount</th>}
            {(lineConfig.extraFields || []).map(([key, label]) => <th key={key}>{label}</th>)}
            {unitPriceKey && <th>Line Total</th>}
            <th>Balance After</th><th>Actions</th>
          </tr></thead>
          <tbody>{lines.map(line => <tr key={line.id}>
            <td>{line.item}</td><td>{line.uom || '—'}</td><td className="numeric-cell">{quantityText(lineQuantity(line))}</td>
            {unitPriceKey && <td className="numeric-cell">{formatCurrency(lineUnitPrice(line))}</td>}
            {discountKey && <td className="numeric-cell">{formatCurrency(lineDiscount(line))}</td>}
            {taxKey && <td className="numeric-cell">{formatCurrency(lineTax(line))}</td>}
            {taxKey && <td className="numeric-cell">{formatCurrency(lineTaxAmount(line))}</td>}
            {(lineConfig.extraFields || []).map(([key]) => <td key={key} className="numeric-cell">{quantityText(line[key])}</td>)}
            {unitPriceKey && <td className="numeric-cell">{formatCurrency(lineTotal(line))}</td>}
            <td className="numeric-cell">{projectedForLine(line) === null ? '—' : `${quantityText(projectedForLine(line))} ${line.uom || ''}`}</td>
            <td><div className="voucher-line-actions">
              <button type="button" disabled={disabled} onClick={() => editLine(line)} aria-label={`Edit ${line.item}`}><Pencil aria-hidden="true" /></button>
              <button type="button" disabled={disabled} onClick={() => removeLine(line)} aria-label={`Remove ${line.item}`}><Trash2 aria-hidden="true" /></button>
            </div></td>
          </tr>)}</tbody>
        </table>
        {!lines.length && <div className="empty">No items added. Use the item entry form above.</div>}
      </div>
    </section>
  );
}
