import React, { useEffect, useMemo, useState } from 'react';
import { generateReferenceNumber, getData, logActivity, saveData } from '../services/storage';

const activeStates = ['Active', 'Inactive'];
const fieldsForReference = (noun = 'Name') => [
  { key: 'code', label: `${noun} Code`, required: true },
  { key: 'name', label: `${noun} Name`, required: true },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'status', label: 'Status', type: 'select', options: activeStates, required: true }
];

const libraryDefinitions = {
  'misc-accounting-period': {
    title: 'Accounting Period', section: 'accountingPeriods', prefix: 'PERIOD',
    fields: [
      { key: 'code', label: 'Period ID', required: true },
      { key: 'name', label: 'Period Name', required: true },
      { key: 'fiscalYear', label: 'Fiscal Year', type: 'number', required: true },
      { key: 'startDate', label: 'Start Date', type: 'date', required: true },
      { key: 'endDate', label: 'End Date', type: 'date', required: true },
      { key: 'status', label: 'Period Status', type: 'select', options: ['Open', 'Closed', 'Suspended'], required: true },
      { key: 'description', label: 'Description', type: 'textarea' }
    ],
    uniqueFields: ['code', 'name'],
    statuses: ['Open', 'Closed', 'Suspended'],
    allowClose: true
  },
  'misc-cart': {
    title: 'Cart', section: 'carts', prefix: 'CART',
    fields: [
      { key: 'code', label: 'Cart ID', required: true },
      { key: 'name', label: 'Cart Name', required: true },
      { key: 'cartType', label: 'Cart Type', required: true },
      { key: 'description', label: 'Description', type: 'textarea' },
      { key: 'status', label: 'Status', type: 'select', options: activeStates, required: true }
    ],
    uniqueFields: ['code', 'name']
  },
  'misc-countries-languages': {
    title: 'Countries and Languages', section: 'countriesLanguages', prefix: 'COUNTRY',
    fields: [
      { key: 'code', label: 'Country ID', required: true },
      { key: 'name', label: 'Country Name', required: true },
      { key: 'countryCode', label: 'Country Code (ISO)', required: true, pattern: '[A-Za-z]{2,3}', maxLength: 3 },
      { key: 'dialingCode', label: 'International Dialing Code' },
      { key: 'officialLanguage', label: 'Official Language', required: true },
      { key: 'additionalLanguages', label: 'Additional Languages (comma-separated)', type: 'textarea' },
      { key: 'nationality', label: 'Nationality' },
      { key: 'status', label: 'Status', type: 'select', options: activeStates, required: true }
    ],
    uniqueFields: ['code', 'name', 'countryCode']
  },
  'misc-currency': {
    title: 'Currency', section: 'currencies', prefix: 'CUR',
    fields: [
      { key: 'code', label: 'Currency Code', required: true, pattern: '[A-Za-z]{3}', maxLength: 3 },
      { key: 'name', label: 'Currency Name', required: true },
      { key: 'symbol', label: 'Currency Symbol', required: true },
      { key: 'decimalPlaces', label: 'Decimal Places', type: 'number', required: true, min: 0, max: 6 },
      { key: 'country', label: 'Country' },
      { key: 'isBaseCurrency', label: 'Base Currency', type: 'checkbox' },
      { key: 'status', label: 'Status', type: 'select', options: activeStates, required: true }
    ],
    uniqueFields: ['code', 'name']
  },
  'misc-inquiry-gender': { title: 'Gender', section: 'inquiryGender', prefix: 'GENDER', fields: fieldsForReference('Gender'), uniqueFields: ['code', 'name'] },
  'misc-inquiry-employee-identification': { title: 'Employee Identification', section: 'employeeIdentification', prefix: 'EMP-ID', fields: fieldsForReference('Identification'), uniqueFields: ['code', 'name'] },
  'misc-inquiry-personal-identification-type': { title: 'Personal Identification Type', section: 'personalIdentificationTypes', prefix: 'PERSON-ID', fields: fieldsForReference('Identification Type'), uniqueFields: ['code', 'name'] },
  'misc-inquiry-religion': { title: 'Religion', section: 'inquiryReligion', prefix: 'RELIGION', fields: fieldsForReference('Religion'), uniqueFields: ['code', 'name'] },
  'misc-inquiry-business-type': { title: 'Business Type', section: 'businessTypes', prefix: 'BUS-TYPE', fields: fieldsForReference('Business Type'), uniqueFields: ['code', 'name'] },
  'misc-inquiry-organization-identification-type': { title: 'Organization Identification Type', section: 'organizationIdentificationTypes', prefix: 'ORG-ID', fields: fieldsForReference('Identification Type'), uniqueFields: ['code', 'name'] },
  'misc-inquiry-organization-unit-type': { title: 'Organization Unit Type', section: 'organizationUnitTypes', prefix: 'ORG-UNIT', fields: fieldsForReference('Unit Type'), uniqueFields: ['code', 'name'] },
  'misc-unit-of-measurement': {
    title: 'Unit of Measurement', section: 'unitsOfMeasurement', prefix: 'UOM',
    fields: [
      { key: 'code', label: 'Unit Code', required: true },
      { key: 'name', label: 'Unit Name', required: true },
      { key: 'category', label: 'Category', type: 'select', options: ['Quantity and Packaging', 'Weight', 'Length and Area', 'Volume', 'Transportation and Containers', 'Time and Service', 'Accounting Methods', 'Adjustment Types'], required: true },
      { key: 'symbol', label: 'Unit Symbol' },
      { key: 'baseUnit', label: 'Base Unit (if convertible)' },
      { key: 'conversionFactor', label: 'Conversion Factor (if applicable)', type: 'number', min: 0.000001, step: 'any' },
      { key: 'status', label: 'Status', type: 'select', options: activeStates, required: true }
    ],
    uniqueFields: ['code', 'name']
  },
  'misc-voucher': {
    title: 'Voucher', section: 'vouchers', prefix: 'VOUCHER',
    fields: [
      { key: 'code', label: 'Voucher Code', required: true },
      { key: 'name', label: 'Voucher Name', required: true },
      { key: 'voucherType', label: 'Voucher Type', required: true },
      { key: 'description', label: 'Description', type: 'textarea' },
      { key: 'status', label: 'Status', type: 'select', options: activeStates, required: true }
    ],
    uniqueFields: ['code', 'name']
  },
  'misc-activity': {
    title: 'Activity', section: 'activities', prefix: 'ACT',
    fields: [
      { key: 'code', label: 'Activity Code', required: true },
      { key: 'name', label: 'Activity Name', required: true },
      { key: 'category', label: 'Activity Category', required: true },
      { key: 'description', label: 'Description', type: 'textarea' },
      { key: 'status', label: 'Status', type: 'select', options: activeStates, required: true }
    ],
    uniqueFields: ['code', 'name']
  },
  'misc-payment-methods': {
    title: 'Payment Methods', section: 'paymentMethods', prefix: 'PAYMENT',
    fields: [
      { key: 'code', label: 'Payment Method Code', required: true },
      { key: 'name', label: 'Payment Method Name', required: true },
      { key: 'category', label: 'Payment Category', type: 'select', options: ['Cash Payments', 'Bank Payments', 'Card Payments', 'Digital Payments', 'Credit Payments', 'Allowances and Other Payments'], required: true },
      { key: 'description', label: 'Description', type: 'textarea' },
      { key: 'status', label: 'Status', type: 'select', options: activeStates, required: true }
    ],
    uniqueFields: ['code', 'name']
  }
};

function readRecords(section) {
  return getData().miscLibraries?.[section] || [];
}

function displayValue(value) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value == null || value === '' ? '—' : String(value);
}

export default function MiscLibrary({ moduleKey }) {
  const definition = libraryDefinitions[moduleKey];
  const [records, setRecords] = useState(() => definition ? readRecords(definition.section) : []);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [message, setMessage] = useState(null);
  const pageSize = 10;

  useEffect(() => {
    if (!definition) return;
    setRecords(readRecords(definition.section));
    setSearch('');
    setStatusFilter('');
    setPage(1);
    setEditing(null);
    setViewing(null);
    setMessage(null);
  }, [moduleKey]);

  const filteredRecords = useMemo(() => records.filter(record => {
    const matchesSearch = !search || JSON.stringify(record).toLowerCase().includes(search.toLowerCase());
    const matchesStatus = !statusFilter || String(record.status || '').toLowerCase() === statusFilter.toLowerCase();
    return matchesSearch && matchesStatus;
  }), [records, search, statusFilter]);
  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleRecords = filteredRecords.slice((safePage - 1) * pageSize, safePage * pageSize);
  const breadcrumb = ['misc-activity', 'misc-payment-methods'].includes(moduleKey)
    ? 'Business Libraries / Miscellaneous / Inquiry / Voucher'
    : moduleKey.startsWith('misc-inquiry-')
      || ['misc-unit-of-measurement', 'misc-voucher'].includes(moduleKey)
      ? 'Business Libraries / Miscellaneous / Inquiry'
      : 'Business Libraries / Miscellaneous';

  if (!definition) return <div className="panel"><div className="empty">Library not found</div></div>;

  const persistRecords = nextRecords => {
    const data = getData();
    data.miscLibraries = { ...(data.miscLibraries || {}), [definition.section]: nextRecords };
    saveData(data);
    setRecords(nextRecords);
  };

  const openNew = () => {
    const defaults = { status: definition.statuses?.[0] || 'Active' };
    if (definition.fields.some(field => field.key === 'decimalPlaces')) defaults.decimalPlaces = 2;
    setEditing(defaults);
    setMessage(null);
  };

  const saveRecord = event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    const record = {
      ...editing,
      ...form,
      id: editing.id || generateReferenceNumber(definition.prefix),
      status: form.status || 'Active',
      isBaseCurrency: moduleKey === 'misc-currency' ? form.isBaseCurrency === 'on' : editing.isBaseCurrency
    };
    if (moduleKey === 'misc-currency') record.code = String(record.code || '').toUpperCase();
    if (moduleKey === 'misc-countries-languages') record.countryCode = String(record.countryCode || '').toUpperCase();
    if (definition.fields.some(field => field.required && !String(record[field.key] ?? '').trim())) {
      setMessage({ type: 'error', text: 'Complete all required fields before saving.' });
      return;
    }
    if (record.startDate && record.endDate) {
      if (record.startDate > record.endDate) {
        setMessage({ type: 'error', text: 'The end date must be on or after the start date.' });
        return;
      }
      const overlaps = records.some(existing => existing.id !== record.id
        && record.startDate <= existing.endDate
        && record.endDate >= existing.startDate);
      if (overlaps) {
        setMessage({ type: 'error', text: 'This accounting period overlaps an existing period.' });
        return;
      }
    }
    const duplicate = records.some(existing => existing.id !== record.id && definition.uniqueFields?.some(key =>
      String(existing[key] || '').trim().toLowerCase() === String(record[key] || '').trim().toLowerCase()
      && String(record[key] || '').trim()
    ));
    if (duplicate) {
      setMessage({ type: 'error', text: 'A record with the same code or name already exists.' });
      return;
    }
    definition.fields.filter(field => field.type === 'number' && record[field.key] !== '').forEach(field => {
      record[field.key] = Number(record[field.key]);
    });
    if (moduleKey === 'misc-currency' && record.isBaseCurrency) {
      record.isBaseCurrency = true;
      const next = records.map(existing => ({ ...existing, isBaseCurrency: false }));
      persistRecords([record, ...next.filter(existing => existing.id !== record.id)]);
    } else {
      persistRecords(record.id === editing.id
        ? records.map(existing => existing.id === record.id ? record : existing)
        : [record, ...records]);
    }
    logActivity(`${editing.id ? 'Updated' : 'Created'} ${definition.title} record`, definition.title, editing.id ? 'Update' : 'Create', record.code);
    setEditing(null);
    setMessage({ type: 'success', text: `${definition.title} saved successfully.` });
  };

  const deleteRecord = record => {
    if (!window.confirm(`Delete "${record.name || record.code}"? This cannot be undone.`)) return;
    persistRecords(records.filter(existing => existing.id !== record.id));
    logActivity(`Deleted ${definition.title} record`, definition.title, 'Delete', record.code);
    setMessage({ type: 'success', text: `${definition.title} deleted successfully.` });
  };

  const changeStatus = record => {
    const nextStatus = record.status === 'Active' ? 'Inactive' : 'Active';
    persistRecords(records.map(existing => existing.id === record.id ? { ...existing, status: nextStatus } : existing));
    logActivity(`${nextStatus === 'Active' ? 'Activated' : 'Deactivated'} ${definition.title} record`, definition.title, 'Update', record.code);
    setMessage({ type: 'success', text: `${definition.title} ${nextStatus.toLowerCase()}.` });
  };

  const closePeriod = record => {
    if (!window.confirm(`Close accounting period "${record.name}"?`)) return;
    persistRecords(records.map(existing => existing.id === record.id ? { ...existing, status: 'Closed' } : existing));
    logActivity('Closed Accounting Period', definition.title, 'Update', record.code);
    setMessage({ type: 'success', text: 'Accounting period closed.' });
  };

  return <div className="misc-library">
    <div className="page-heading">
      <div><p>{breadcrumb}</p><h1>{definition.title}</h1></div>
      <button type="button" className="primary misc-add-button" onClick={openNew}>＋ Add {definition.title}</button>
    </div>
    {message && <div className={`${message.type}-banner`} role="status">{message.text}</div>}
    <section className="panel misc-library-panel">
      <div className="filter-bar misc-filter-bar">
        <input aria-label={`Search ${definition.title}`} placeholder={`Search ${definition.title.toLowerCase()}...`} value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
        <select aria-label="Filter by status" value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {(definition.statuses || activeStates).map(status => <option key={status} value={status}>{status}</option>)}
        </select>
      </div>
      <div className="table-wrap">
        <table className="misc-library-table">
          <thead><tr>{definition.fields.filter(field => field.type !== 'textarea').map(field => <th key={field.key}>{field.label.replace(/\s*\(.*\)$/, '')}</th>)}<th>Actions</th></tr></thead>
          <tbody>{visibleRecords.map(record => <tr key={record.id}>
            {definition.fields.filter(field => field.type !== 'textarea').map(field => (
              <td key={field.key} className={field.type === 'number' ? 'numeric-cell' : field.type === 'date' ? 'date-cell' : undefined}>{field.key === 'status'
                ? <span className={`misc-status ${String(record.status || '').toLowerCase()}`}>{displayValue(record.status)}</span>
                : displayValue(record[field.key])}</td>
            ))}
            <td className="misc-row-actions">
              <button type="button" onClick={() => setViewing(record)}>View</button>
              <button type="button" onClick={() => { setEditing(record); setMessage(null); }}>Edit</button>
              {record.status === 'Active' || record.status === 'Inactive'
                ? <button type="button" onClick={() => changeStatus(record)}>{record.status === 'Active' ? 'Deactivate' : 'Activate'}</button>
                : null}
              {definition.allowClose && record.status === 'Open' && <button type="button" onClick={() => closePeriod(record)}>Close Period</button>}
              <button type="button" className="danger" onClick={() => deleteRecord(record)}>Delete</button>
            </td>
          </tr>)}</tbody>
        </table>
        {!visibleRecords.length && <div className="empty">{search || statusFilter ? 'No matching records found.' : `No ${definition.title.toLowerCase()} records yet.`}</div>}
      </div>
      <div className="misc-library-pagination">
        <span>{filteredRecords.length} record{filteredRecords.length === 1 ? '' : 's'}</span>
        <div className="pagination">
          <button type="button" disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>Previous</button>
          <span>Page {safePage} of {pageCount}</span>
          <button type="button" disabled={safePage === pageCount} onClick={() => setPage(safePage + 1)}>Next</button>
        </div>
      </div>
    </section>
    {editing && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setEditing(null); }}>
      <form className="modal wide misc-record-form" onSubmit={saveRecord} role="dialog" aria-modal="true" aria-labelledby="misc-record-title">
        <div className="modal-head"><div><h2 id="misc-record-title">{editing.id ? 'Edit' : 'Add'} {definition.title}</h2><p>Fields marked with * are required.</p></div><button type="button" aria-label="Close form" onClick={() => setEditing(null)}>×</button></div>
        <div className="form-grid">
          {definition.fields.map(field => <label key={field.key} className={field.type === 'checkbox' ? 'misc-checkbox-field' : ''}>
            {field.type === 'checkbox' ? <><input type="checkbox" name={field.key} defaultChecked={Boolean(editing[field.key])} />{field.label}</> : <>{field.label}{field.required && <span aria-hidden="true"> *</span>}
              {field.type === 'textarea'
                ? <textarea name={field.key} defaultValue={editing[field.key] || ''} />
                : field.type === 'select'
                  ? <select name={field.key} defaultValue={editing[field.key] || ''} required={field.required}><option value="">Select {field.label.toLowerCase()}</option>{field.options.map(option => <option key={option} value={option}>{option}</option>)}</select>
                  : <input name={field.key} type={field.type || 'text'} defaultValue={editing[field.key] ?? ''} required={field.required} min={field.min} max={field.max} maxLength={field.maxLength} pattern={field.pattern} step={field.step} />}</>}
          </label>)}
        </div>
        {message?.type === 'error' && <div className="error-banner" role="alert">{message.text}</div>}
        <div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancel</button><button type="submit" className="primary">Save {definition.title}</button></div>
      </form>
    </div>}
    {viewing && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setViewing(null); }}>
      <section className="modal wide misc-record-details" role="dialog" aria-modal="true" aria-labelledby="misc-detail-title">
        <div className="modal-head"><div><h2 id="misc-detail-title">{definition.title} Details</h2><p>{displayValue(viewing.code)}</p></div><button type="button" aria-label="Close details" onClick={() => setViewing(null)}>×</button></div>
        <dl>{definition.fields.map(field => <div key={field.key}><dt>{field.label}</dt><dd>{displayValue(viewing[field.key])}</dd></div>)}</dl>
        <div className="form-actions"><button type="button" onClick={() => setViewing(null)}>Close</button><button type="button" className="primary" onClick={() => { setEditing(viewing); setViewing(null); }}>Edit Record</button></div>
      </section>
    </div>}
  </div>;
}
