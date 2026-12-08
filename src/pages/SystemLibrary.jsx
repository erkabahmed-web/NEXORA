import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScanBarcode } from 'lucide-react';
import { getData, generateReferenceNumber, logActivity, saveData, updateData } from '../services/storage';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

const libraryKeys = ['item', 'product', 'service', 'employee', 'customer', 'supplier'];

const moduleDefinitions = {
  item: { title: 'Item', section: 'items', party: false, prefix: 'ITEM', defaults: { code: '', barcode: '', name: '', uom: 'Piece', category: 'General', tax: 'VAT 15%', cost: '', sellingPrice: '', priceType: 'After VAT', state: 'Active', description: '' } },
  product: { title: 'Product', section: 'products', party: false, prefix: 'PROD', defaults: { code: '', barcode: '', name: '', uom: 'Piece', category: 'General', tax: 'VAT 15%', cost: '', sellingPrice: '', priceType: 'After VAT', state: 'Active', description: '' } },
  service: { title: 'Service', section: 'services', party: false, prefix: 'SERV', defaults: { code: '', localCode: '', internationalCode: '', name: '', uom: 'Service', category: 'General', tax: 'VAT 15%', cost: '', sellingPrice: '', priceType: 'After VAT', state: 'Active', description: '' } },
  employee: { title: 'Employee', section: 'employees', party: true, prefix: 'EMP', defaults: { code: '', title: 'Mr.', firstName: '', middleName: '', lastName: '', fullName: '', dateOfBirth: '', nationality: 'Ethiopian', maritalStatus: 'Single', identificationType: 'Ethiopian National ID (Fayda)', identificationNumber: '', state: 'Active', email: '', mobilePhone: '', department: '', position: '' } },
  customer: { title: 'Customer', section: 'customers', party: true, prefix: 'CUS', defaults: { code: '', partyType: 'Personal', title: 'Mr.', firstName: '', middleName: '', lastName: '', organizationName: '', tradeName: '', organizationType: 'Private Limited Company (PLC)', category: 'Regular Customer', name: '', mobilePhone: '', email: '', country: 'Ethiopia', city: '', tinNumber: '', state: 'Active' } },
  supplier: { title: 'Supplier', section: 'suppliers', party: true, prefix: 'SUP', defaults: { code: '', partyType: 'Personal', title: 'Mr.', firstName: '', middleName: '', lastName: '', organizationName: '', tradeName: '', organizationType: 'Private Limited Company (PLC)', category: 'Local Supplier', name: '', mobilePhone: '', email: '', country: 'Ethiopia', city: '', tinNumber: '', state: 'Active' } }
};

const documentColumns = {
  item: [
    { key: 'code', label: 'Item Code' }, { key: 'name', label: 'Item Name' },
    { key: 'category', label: 'Category' }, { key: 'uom', label: 'Unit' },
    { key: 'sellingPrice', label: 'Selling Price' }, { key: 'state', label: 'State' }
  ],
  product: [
    { key: 'code', label: 'Product Code' }, { key: 'name', label: 'Product Name' },
    { key: 'category', label: 'Category' }, { key: 'uom', label: 'Unit' },
    { key: 'sellingPrice', label: 'Selling Price' }, { key: 'state', label: 'State' }
  ],
  service: [
    { key: 'code', label: 'Service Code' }, { key: 'name', label: 'Service Name' },
    { key: 'category', label: 'Category' }, { key: 'sellingPrice', label: 'Price' },
    { key: 'state', label: 'State' }
  ],
  employee: [
    { key: 'code', label: 'Employee Code' }, { key: 'name', label: 'Employee Name' },
    { key: 'department', label: 'Department' }, { key: 'position', label: 'Position' },
    { key: 'mobilePhone', label: 'Phone' }, { key: 'state', label: 'State' }
  ],
  customer: [
    { key: 'code', label: 'Customer Code' }, { key: 'name', label: 'Customer Name' },
    { key: 'partyType', label: 'Type' }, { key: 'mobilePhone', label: 'Phone' },
    { key: 'email', label: 'Email' }, { key: 'state', label: 'State' }
  ],
  supplier: [
    { key: 'code', label: 'Supplier Code' }, { key: 'name', label: 'Supplier Name' },
    { key: 'partyType', label: 'Type' }, { key: 'mobilePhone', label: 'Phone' },
    { key: 'email', label: 'Email' }, { key: 'state', label: 'State' }
  ]
};

const defaultCategories = {
  item: ['General', 'Raw Material', 'Finished Goods', 'Consumables'],
  product: ['General', 'Manufactured', 'Resale', 'Packaged'],
  service: ['General', 'Professional', 'Maintenance', 'Subscription'],
  employee: ['Full-Time Employee', 'Part-Time Employee', 'Contract', 'Temporary', 'Permanent'],
  customer: ['Individual Customer', 'Corporate Customer', 'Wholesale Customer', 'Retail Customer', 'VIP Customer', 'Regular Customer'],
  supplier: ['Local Supplier', 'International Supplier', 'Manufacturer', 'Distributor', 'Wholesaler', 'Service Supplier']
};

const tabs = ['Property', 'ID Setting', 'Workflow', 'Category', 'Field Format'];

function makeId(prefix, setting) {
  const start = Number(setting?.startingNumber || 1);
  const digits = Number(setting?.digits || 5);
  const separator = setting?.separator ?? '-';
  return `${prefix}${separator}${String(start).padStart(digits, '0')}`;
}

export default function SystemLibrary({ moduleKey }) {
  if (!libraryKeys.includes(moduleKey)) return null;
  const definition = moduleDefinitions[moduleKey];
  const data = getData();
  const library = data.systemLibrary || {};
  const moduleData = library[moduleKey] || {};
  const [mainTab, setMainTab] = useState('Window');
  const [subTab, setSubTab] = useState('General');
  const [partyType, setPartyType] = useState('Personal');
  const [editing, setEditing] = useState(null);
  const [viewingRecord, setViewingRecord] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showGrid, setShowGrid] = useState(true);
  const [search, setSearch] = useState('');
  const [searchField, setSearchField] = useState('name');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortKey, setSortKey] = useState('code');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [message, setMessage] = useState('');
  const [balanceRows, setBalanceRows] = useState(moduleData.balances || []);
  const [attachments, setAttachments] = useState(moduleData.attachments || []);
  const fileInput = useRef(null);
  const property = moduleData.property || { allowDuplicateName: false, categoryDepth: 3, defaultState: 'Active', defaultTax: 'VAT 15%', maintainCase: 'Original', defaultDocument: 'Standard', defaultUOM: 'Piece', requiredFields: 'Name, Category, State' };
  const idSetting = moduleData.idSetting || { prefix: definition.prefix, startingNumber: 1, digits: 5, separator: '-', mode: 'Automatic' };
  const categories = moduleData.categories || defaultCategories[moduleKey].map((name, index) => ({ id: `${moduleKey}-CAT-${index + 1}`, code: `CAT-${index + 1}`, name, parent: '', description: '', state: 'Active', createdDate: new Date().toISOString().slice(0, 10) }));
  const workflow = moduleData.workflow || { user: 'SYSTEM ADMIN', role: 'System Administrator', view: true, create: true, edit: true, delete: true, approve: true, export: true, print: true };
  const fieldFormats = moduleData.fieldFormats || { code: { visible: true, width: 110, align: 'left', search: true, format: 'Text' }, name: { visible: true, width: 180, align: 'left', search: true, format: 'Text' }, category: { visible: true, width: 130, align: 'left', search: true, format: 'Text' }, state: { visible: true, width: 90, align: 'center', search: true, format: 'Text' } };

  const persistModule = (patch) => {
    const current = getData();
    const systemLibrary = current.systemLibrary || {};
    const existing = systemLibrary[moduleKey] || {};
    current.systemLibrary = { ...systemLibrary, [moduleKey]: { ...existing, ...patch } };
    saveData(current);
  };

  useEffect(() => {
    setEditing(null);
    setViewingRecord(null);
    setSelectedRecord(null);
    setMainTab('Window');
    setSubTab('General');
    setSearch('');
    setStatusFilter('');
    setPage(1);
    setShowGrid(true);
    setMessage('');
    setBalanceRows(moduleData.balances || []);
    setAttachments(moduleData.attachments || []);
  }, [moduleKey]);

  const records = useMemo(() => getData()[definition.section] || [], [definition.section, refreshVersion]);
  const newRecord = () => {
    if (idSetting.mode === 'Manual') {
      setEditing({ ...definition.defaults, code: '' });
    } else {
      setEditing({ ...definition.defaults, code: makeId(idSetting.prefix, idSetting) });
    }
  };
  const openNewRecord = () => {
    if (!workflow.create) { setMessage('You do not have permission to create records.'); return; }
    newRecord();
    setPartyType(definition.defaults.partyType || 'Personal');
    setSubTab('General');
    setMainTab('Entry');
    setMessage('');
  };

  const normalizedRecord = (record) => {
    const next = { ...record };
    if (moduleKey === 'employee') next.fullName = [next.title, next.firstName, next.middleName, next.lastName].filter(Boolean).join(' ').replace(/^(\S+)\s/, '$1 ');
    if (moduleKey === 'customer' || moduleKey === 'supplier') {
      next.name = next.partyType === 'Organizational' ? next.organizationName : [next.firstName, next.middleName, next.lastName].filter(Boolean).join(' ');
      next.phone = next.mobilePhone || next.phone || '';
      next.customerType = next.supplierType = next.partyType;
    }
    if (next.name && property.maintainCase === 'Uppercase') next.name = next.name.toUpperCase();
    if (next.name && property.maintainCase === 'Lowercase') next.name = next.name.toLowerCase();
    return next;
  };

  const saveRecord = (event) => {
    event.preventDefault();
    if (!workflow.create && !editing?.id) { setMessage('You do not have permission to create records.'); return; }
    if (editing?.id && !workflow.edit) { setMessage('You do not have permission to edit records.'); return; }
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    const wasExisting = Boolean(editing?.id);
    let record = normalizedRecord({ ...editing, ...form, partyType });
    if (!record.code) record.code = makeId(idSetting.prefix, idSetting);
    if (!record.name && !record.fullName && !record.organizationName) { setMessage('Name is required.'); return; }
    const duplicateName = record.name || record.fullName || record.organizationName;
    if (!property.allowDuplicateName && duplicateName) {
      const duplicate = records.find(row => {
        const existingName = row.name || row.fullName || row.organizationName;
        return existingName?.toString().toLowerCase() === duplicateName.toString().toLowerCase() && row.id !== record.id;
      });
      if (duplicate) { setMessage('Duplicate name is not allowed.'); return; }
    }
    record.id = record.id || generateReferenceNumber(definition.prefix);
    record.reference = record.reference || record.code;
    record.date = record.date || record.registrationDate || new Date().toISOString().slice(0, 10);
    updateData(definition.section, list => {
      const rows = list || [];
      return record.id && rows.some(row => row.id === record.id) ? rows.map(row => row.id === record.id ? record : row) : [record, ...rows];
    });
    logActivity(`${wasExisting ? 'Updated' : 'Created'} ${definition.title} record`, definition.title, wasExisting ? 'Update' : 'Create', record.code);
    setMessage(`${definition.title} saved successfully.`);
    setSelectedRecord(record);
    setEditing(null);
    setMainTab('Window');
    setRefreshVersion(version => version + 1);
  };

  const deleteRecord = (record) => {
    if (!workflow.delete) { setMessage('You do not have permission to delete records.'); return; }
    if (!window.confirm(`Delete ${record.name || record.fullName || record.organizationName || record.code}?`)) return;
    updateData(definition.section, list => (list || []).filter(row => row.id !== record.id));
    logActivity(`Deleted ${definition.title} record`, definition.title, 'Delete', record.code);
    setEditing(null);
    setViewingRecord(null);
    setSelectedRecord(null);
    setRefreshVersion(version => version + 1);
    setMessage(`${definition.title} deleted successfully.`);
  };

  const handleAttachment = (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    const readers = files.map(file => new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve({ id: generateReferenceNumber('ATT'), name: file.name, type: file.type || 'Document', size: file.size, uploadDate: new Date().toISOString().slice(0, 10), data: reader.result });
      reader.readAsDataURL(file);
    }));
    Promise.all(readers).then(items => {
      const next = [...items, ...attachments];
      setAttachments(next);
      persistModule({ attachments: next });
      setMessage(`${items.length} attachment(s) uploaded.`);
    });
  };

  const downloadAttachment = (attachment) => {
    const link = document.createElement('a');
    link.href = attachment.data;
    link.download = attachment.name;
    link.click();
  };

  const saveBalance = (event) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    const quantity = Number(form.beginningQuantity || 0);
    const unitCost = Number(form.unitCost || 0);
    const row = { id: form.id || generateReferenceNumber('BAL'), ...form, beginningQuantity: quantity, unitCost, totalCost: quantity * unitCost };
    const next = row.id && balanceRows.some(balance => balance.id === row.id) ? balanceRows.map(balance => balance.id === row.id ? row : balance) : [row, ...balanceRows];
    setBalanceRows(next);
    persistModule({ balances: next });
    setMessage('Balance saved successfully.');
  };

  const columns = documentColumns[moduleKey];
  const getColumnValue = (row, key) => {
    if (key === 'name') return row.name || row.fullName || row.organizationName || row.tradeName || '';
    if (key === 'partyType') return row.partyType || row.customerType || row.supplierType || '';
    if (key === 'mobilePhone') return row.mobilePhone || row.phone || row.officePhone || '';
    if (key === 'state') return row.state || row.status || 'Active';
    if (key === 'code') return row.code || row.id || '';
    if (key === 'uom') return row.uom || row.unit || '';
    return row[key] ?? '';
  };
  const documentRows = useMemo(() => {
    let rows = records.filter(row => {
      const status = row.state || row.status || '';
      const fieldValue = getColumnValue(row, searchField);
      return (!search || String(fieldValue).toLowerCase().includes(search.toLowerCase())) && (!statusFilter || status.toLowerCase() === statusFilter.toLowerCase());
    });
    rows = [...rows].sort((a, b) => String(getColumnValue(a, sortKey)).localeCompare(String(getColumnValue(b, sortKey))));
    return sortDir === 'desc' ? rows.reverse() : rows;
  }, [records, search, searchField, statusFilter, sortKey, sortDir]);
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(documentRows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleRows = documentRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const exportDocument = (format) => {
    if (!workflow.export) { setMessage('You do not have permission to export.'); return; }
    if (format === 'print') { if (workflow.print) window.print(); else setMessage('You do not have permission to print.'); return; }
    const header = columns.map(column => column.label);
    const body = documentRows.map(row => columns.map(column => getColumnValue(row, column.key)));
    if (format === 'csv') {
      const csv = [header, ...body].map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a'); link.href = url; link.download = `${moduleKey}-document.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else if (format === 'xlsx') {
      const worksheet = XLSX.utils.aoa_to_sheet([header, ...body]);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, definition.title);
      XLSX.writeFile(workbook, `${moduleKey}-document.xlsx`);
    } else if (format === 'pdf') {
      const pdf = new jsPDF();
      pdf.text(`${definition.title} Document`, 14, 16);
      autoTable(pdf, { head: [header], body, startY: 22, styles: { fontSize: 8 }, headStyles: { fillColor: [23, 40, 59] } });
      pdf.save(`${moduleKey}-document.pdf`);
    }
    setMessage(`${definition.title} data exported.`);
  };

  const renderField = (name, label, type = 'text', options = []) => (
    <label key={name}>{label}
      {type === 'select'
        ? <select name={name} defaultValue={editing?.[name] ?? ''}>{options.map(option => <option key={option}>{option}</option>)}</select>
        : type === 'textarea'
          ? <textarea name={name} defaultValue={editing?.[name] ?? ''} />
          : <input name={name} type={type} defaultValue={editing?.[name] ?? ''} />}
    </label>
  );
  const renderBarcodeField = () => (
    <label key="barcode">Barcode
      <span className="barcode-input-group">
        <input name="barcode" type="text" placeholder="Enter or scan barcode" defaultValue={editing?.barcode ?? ''} />
        <button type="button" className="barcode-scan-button" title="Scan Barcode" aria-label="Scan Barcode" disabled>
          <ScanBarcode aria-hidden="true" />
        </button>
      </span>
    </label>
  );

  const renderEntryForm = () => {
    const secondaryTabs = moduleKey === 'employee' ? ['General', 'Address', 'Bank', 'Attached Documents', 'Career']
      : (moduleKey === 'customer' || moduleKey === 'supplier') ? ['General', 'Address', 'Bank', 'Attached Documents']
      : moduleKey === 'service' ? ['General']
      : ['General', 'Balance', 'Attachment'];
    return <section className="library-section">
      {(moduleKey === 'customer' || moduleKey === 'supplier') && <div className="party-selector">
        {['Personal', 'Organizational'].map(type => <button type="button" key={type} className={partyType === type ? 'active' : ''} onClick={() => { setPartyType(type); setEditing({ ...editing, partyType: type }); }}>{type}</button>)}
      </div>}
      <nav className="library-subtabs">{secondaryTabs.map(tab => <button key={tab} className={subTab === tab ? 'active' : ''} onClick={() => setSubTab(tab)}>{tab}</button>)}</nav>
      {subTab === 'General' && <form className="library-form" onSubmit={saveRecord}>
        <div className="form-grid">
          {!moduleKey ? null : renderField('code', 'Code')}
          {moduleKey === 'item' || moduleKey === 'product' || moduleKey === 'service' ? <>
            {(moduleKey === 'item' || moduleKey === 'product') && renderBarcodeField()}
            {renderField('name', 'Name')}
            {renderField('uom', 'UOM', 'select', ['Piece', 'Box', 'Kg', 'Litre', 'Meter', 'Hour', 'Service'])}
            {renderField('category', 'Category', 'select', categories.filter(category => category.state !== 'Inactive').map(category => category.name))}
            {renderField('tax', 'Tax', 'select', ['VAT 15%', 'Zero Rated', 'Exempt', 'No Tax'])}
            {renderField('cost', 'Cost', 'number')}
            {renderField('sellingPrice', 'Selling Price', 'number')}
            {renderField('priceType', 'Price Type', 'select', ['Before VAT', 'After VAT'])}
            {renderField('state', 'State', 'select', ['Active', 'Inactive'])}
            {renderField('description', 'Description', 'textarea')}
          </> : moduleKey === 'employee' ? <>
            {renderField('title', 'Title', 'select', ['Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Prof.'])}
            {renderField('firstName', 'First Name')}
            {renderField('middleName', 'Middle Name')}
            {renderField('lastName', 'Last Name')}
            {renderField('dateOfBirth', 'Date of Birth', 'date')}
            {renderField('nationality', 'Nationality', 'select', ['Ethiopian', 'Kenyan', 'Djiboutian', 'Sudanese', 'International'])}
            {renderField('maritalStatus', 'Marital Status', 'select', ['Single', 'Married', 'Divorced', 'Widowed'])}
            {renderField('identificationType', 'Identification Type', 'select', ['Ethiopian National ID (Fayda)', 'Ethiopian Passport', 'Ethiopian ID Card', 'International Passport', 'Other Identification'])}
            {renderField('identificationNumber', 'Identification Number')}
            {renderField('state', 'State', 'select', ['Active', 'Inactive'])}
          </> : partyType === 'Personal' ? <>
            {renderField('title', 'Title', 'select', ['Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Prof.'])}
            {renderField('firstName', 'First Name')}
            {renderField('middleName', 'Middle Name')}
            {renderField('lastName', 'Last Name')}
            {renderField('dateOfBirth', 'Date of Birth', 'date')}
            {renderField('identificationType', 'Identification Type', 'select', ['Ethiopian National ID (Fayda)', 'Ethiopian Passport', 'International Passport', 'Other'])}
            {renderField('identificationNumber', 'Identification Number')}
            {renderField('category', 'Category', 'select', categories.map(category => category.name))}
            {renderField('state', 'State', 'select', ['Active', 'Inactive'])}
          </> : <>
            {renderField('organizationName', 'Organization Name')}
            {renderField('tradeName', 'Trade Name')}
            {renderField('organizationType', 'Organization Type', 'select', ['Sole Proprietorship', 'Private Limited Company (PLC)', 'Share Company', 'Partnership', 'Government Organization', 'Non-Governmental Organization (NGO)', 'Other'])}
            {renderField('businessRegistrationNumber', 'Business Registration Number')}
            {renderField('tinNumber', 'TIN Number')}
            {renderField('vatNumber', 'VAT Registration Number')}
            {renderField('contactPerson', 'Contact Person')}
            {renderField('email', 'Email', 'email')}
            {renderField('website', 'Website')}
            {renderField('category', 'Business Category', 'select', categories.map(category => category.name))}
            {renderField('state', 'State', 'select', ['Active', 'Inactive'])}
          </>}
        </div>
        {message && <div className={message.includes('saved') || message.includes('deleted') ? 'success-banner' : 'error-banner'}>{message}</div>}
        <div className="form-actions">
          <button type="button" onClick={() => { setEditing(null); setMainTab('Window'); setMessage(''); }}>Cancel</button>
          <button type="submit" className="primary">{editing?.id ? 'Save Changes' : 'Save'}</button>
        </div>
      </form>}
      {subTab === 'Address' && <form className="library-form" onSubmit={saveRecord}><div className="form-grid">
        {renderField('email', 'Email Address', 'email')}
        {renderField('poBox', 'P.O. Box')}
        {renderField('mobilePhone', 'Mobile Phone', 'tel')}
        {renderField('officePhone', 'Office Phone', 'tel')}
        {renderField('country', 'Country', 'select', ['Ethiopia', 'Kenya', 'Djibouti', 'Sudan', 'Other'])}
        {renderField('region', 'Region')}
        {renderField('city', 'City')}
        {renderField('subCity', 'Sub-City')}
        {renderField('woreda', 'Woreda')}
        {renderField('houseNumber', 'House Number')}
        {renderField('address', 'Additional Address', 'textarea')}
      </div><div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancel</button><button type="submit" className="primary">Save Address</button></div></form>}
      {subTab === 'Bank' && <form className="library-form" onSubmit={saveRecord}><div className="form-grid">
        {renderField('bankName', 'Bank Name', 'select', ['Commercial Bank of Ethiopia', 'Awash Bank', 'Dashen Bank', 'Bank of Abyssinia', 'Wegagen Bank', 'United Bank', 'Nib International Bank', 'Cooperative Bank of Oromia', 'Oromia Bank', 'Zemen Bank', 'Bunna Bank', 'Berhan Bank', 'Hibret Bank', 'Enat Bank', 'Amhara Bank', 'Siinqee Bank', 'Goh Betoch Bank', 'Other'])}
        {renderField('accountHolder', 'Account Holder Name')}
        {renderField('accountNumber', 'Account Number')}
        {renderField('branchName', 'Branch Name')}
        {renderField('branchCode', 'Branch Code')}
        {renderField('accountType', 'Account Type', 'select', ['Savings', 'Current', 'Foreign Currency', 'Other'])}
        {renderField('currency', 'Currency', 'select', ['ETB', 'USD', 'EUR', 'GBP'])}
        {renderField('bankRemark', 'Remark', 'textarea')}
      </div><div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancel</button><button type="submit" className="primary">Save Bank Details</button></div></form>}
      {subTab === 'Balance' && <><div className="library-toolbar"><button className="primary" onClick={() => setSubTab('Balance')}>+ New Balance</button></div><form className="library-form" onSubmit={saveBalance}><div className="form-grid">
        {renderField('item', 'Item / Product', 'select', [...(data.items || []), ...(data.products || [])].map(row => row.name || row.code))}
        {renderField('period', 'Period')}
        {renderField('store', 'Store / Warehouse', 'select', (data.stores || []).map(store => store.name))}
        {renderField('beginningQuantity', 'Beginning Quantity', 'number')}
        {renderField('unitCost', 'Unit Cost', 'number')}
        {renderField('remark', 'Remark', 'textarea')}
      </div><div className="form-actions"><button type="submit" className="primary">Save Balance</button></div></form><div className="table-wrap"><table><thead><tr><th>Item</th><th>Period</th><th>Store</th><th>Beginning Quantity</th><th>Unit Cost</th><th>Total Cost</th><th>Actions</th></tr></thead><tbody>{balanceRows.map(row => <tr key={row.id}><td>{row.item}</td><td>{row.period}</td><td>{row.store}</td><td>{row.beginningQuantity}</td><td>{row.unitCost}</td><td>{row.totalCost}</td><td><button className="danger" onClick={() => { const next = balanceRows.filter(balance => balance.id !== row.id); setBalanceRows(next); persistModule({ balances: next }); }}>Delete</button></td></tr>)}</tbody></table></div></>}
      {(subTab === 'Attachment' || subTab === 'Attached Documents') && <><div className="library-toolbar"><input ref={fileInput} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={handleAttachment} /><button className="primary" onClick={() => fileInput.current?.click()}>+ Add Attachments</button></div><div className="table-wrap"><table><thead><tr><th>Name</th><th>Type</th><th>Size</th><th>Upload Date</th><th>Actions</th></tr></thead><tbody>{attachments.map(file => <tr key={file.id}><td>{file.name}</td><td>{file.type}</td><td>{Math.max(1, Math.round(file.size / 1024))} KB</td><td>{file.uploadDate}</td><td><button onClick={() => downloadAttachment(file)}>Download / Preview</button><button className="danger" onClick={() => { const next = attachments.filter(row => row.id !== file.id); setAttachments(next); persistModule({ attachments: next }); }}>Delete</button></td></tr>)}</tbody></table>{!attachments.length && <div className="empty">No attachments uploaded</div>}</div></>}
      {subTab === 'Career' && <CareerSection />}
    </section>;
  };

  const openEditRecord = (record) => {
    if (!workflow.edit) { setMessage('You do not have permission to edit records.'); return; }
    setEditing(record);
    setPartyType(record.partyType || 'Personal');
    setSubTab('General');
    setViewingRecord(null);
    setMainTab('Entry');
  };
  const showSelectedRecord = () => {
    setShowGrid(true);
    if (!selectedRecord) {
      setMessage(`Select a ${definition.title.toLowerCase()} record to view its details.`);
      return;
    }
    setViewingRecord(selectedRecord);
    setMessage('');
  };
  const refreshDocument = () => {
    const latestRecords = getData()[definition.section] || [];
    setSelectedRecord(current => current ? latestRecords.find(row => row.id === current.id) || null : null);
    setViewingRecord(current => current ? latestRecords.find(row => row.id === current.id) || null : null);
    setRefreshVersion(version => version + 1);
    setMessage(`${definition.title} document refreshed.`);
  };
  const renderDocument = () => <section className="library-section">
    <div className="document-toolbar">
      <div className="document-actions">
        <button type="button" className="document-action document-new" onClick={openNewRecord}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg><span>NEW</span>
        </button>
        <button type="button" className="document-action" onClick={showSelectedRecord}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></svg><span>SHOW</span>
        </button>
        <button type="button" className="document-action" onClick={refreshDocument}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4.6 9a7.5 7.5 0 0 1 12.7-2L20 12M4 17v-5h5m10.4 3a7.5 7.5 0 0 1-12.7 2L4 12" /></svg><span>REFRESH</span>
        </button>
        <details className="export-menu">
          <summary className="document-action">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9Z" /><path d="M13 3v7h7M12 12v6m-3-3 3 3 3-3" /></svg><span>EXPORT</span><span className="export-caret">▾</span>
          </summary>
          <div className="export-options">
            <button type="button" onClick={event => { exportDocument('csv'); event.currentTarget.closest('details')?.removeAttribute('open'); }}>CSV (.csv)</button>
            <button type="button" onClick={event => { exportDocument('xlsx'); event.currentTarget.closest('details')?.removeAttribute('open'); }}>Excel (.xlsx)</button>
            <button type="button" onClick={event => { exportDocument('pdf'); event.currentTarget.closest('details')?.removeAttribute('open'); }}>PDF (.pdf)</button>
            <button type="button" onClick={event => { exportDocument('print'); event.currentTarget.closest('details')?.removeAttribute('open'); }}>Print</button>
          </div>
        </details>
      </div>
      <div className="document-filters">
        <select aria-label="Search field" value={searchField} onChange={event => setSearchField(event.target.value)}>
          {columns.map(column => <option key={column.key} value={column.key}>{column.label}</option>)}
        </select>
        <input aria-label={`Search ${definition.title.toLowerCase()} records`} value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder={`Search ${definition.title.toLowerCase()} records...`} />
        <select aria-label="Filter by state" value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setPage(1); }}>
          <option value="">All states</option><option>Active</option><option>Inactive</option>
        </select>
      </div>
    </div>
    {showGrid && <div className="table-wrap document-grid-wrap"><table className="document-grid">
      <thead><tr>
        {columns.filter(column => fieldFormats[column.key]?.visible !== false).map(column => <th key={column.key} style={fieldFormats[column.key]?.width ? { width: `${fieldFormats[column.key].width}px` } : undefined}>
          <button type="button" className="document-sort" onClick={() => { setSortKey(column.key); setSortDir(sortKey === column.key && sortDir === 'asc' ? 'desc' : 'asc'); }}>
            {column.label}{sortKey === column.key && <span aria-hidden="true">{sortDir === 'asc' ? ' ↑' : ' ↓'}</span>}
          </button>
        </th>)}
        <th>Actions</th>
      </tr></thead>
      <tbody>{visibleRows.map(row => {
        const rowKey = row.id || row.code;
        const isSelected = selectedRecord?.id === row.id;
        return <tr key={rowKey} className={isSelected ? 'document-row is-selected' : 'document-row'} aria-selected={isSelected} tabIndex={0}
          onClick={() => setSelectedRecord(row)}
          onDoubleClick={() => { setSelectedRecord(row); setViewingRecord(row); setMessage(''); }}
          onKeyDown={event => {
            if (event.target !== event.currentTarget) return;
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedRecord(row); }
          }}>
          {columns.filter(column => fieldFormats[column.key]?.visible !== false).map(column => {
            const value = getColumnValue(row, column.key);
            return <td key={column.key} style={fieldFormats[column.key]?.align ? { textAlign: fieldFormats[column.key].align } : undefined}>
              {column.key === 'state'
                ? <span className={`library-state ${String(value).toLowerCase()}`}>{value || '—'}</span>
                : value || '—'}
            </td>;
          })}
          <td className="document-row-actions">
            <button type="button" onClick={event => { event.stopPropagation(); setSelectedRecord(row); setViewingRecord(row); setMessage(''); }}>View</button>
            <button type="button" disabled={!workflow.edit} onClick={event => { event.stopPropagation(); openEditRecord(row); }}>Edit</button>
            <button type="button" className="danger" disabled={!workflow.delete} onClick={event => { event.stopPropagation(); deleteRecord(row); }}>Delete</button>
          </td>
        </tr>;
      })}</tbody>
    </table>{!visibleRows.length && <div className="empty">No {definition.title.toLowerCase()} records found</div>}</div>}
    {showGrid && <div className="document-grid-footer"><span>{documentRows.length} {definition.title.toLowerCase()} record{documentRows.length === 1 ? '' : 's'}</span>
      <div className="pagination"><button disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>Previous</button><span>Page {safePage} of {pageCount}</span><button disabled={safePage === pageCount} onClick={() => setPage(safePage + 1)}>Next</button></div>
    </div>}
  </section>;

  const saveProperty = (event) => { event.preventDefault(); const form = Object.fromEntries(new FormData(event.currentTarget).entries()); persistModule({ property: { ...property, ...form, allowDuplicateName: form.allowDuplicateName === 'on' } }); setMessage('Property configuration saved.'); };
  const renderProperty = () => <form className="library-form" onSubmit={saveProperty}><div className="form-grid">
    <label>Allow Duplicate Name<select name="allowDuplicateName" defaultValue={property.allowDuplicateName ? 'on' : 'off'}><option value="off">Disabled</option><option value="on">Enabled</option></select></label>
    {renderField('categoryDepth', 'Category Depth', 'number')}
    {renderField('defaultState', 'Default Object State', 'select', ['Active', 'Inactive'])}
    {renderField('defaultTax', 'Default Tax', 'select', ['VAT 15%', 'Zero Rated', 'Exempt', 'No Tax'])}
    {renderField('maintainCase', 'Maintain Case', 'select', ['Original', 'Uppercase', 'Lowercase'])}
    {renderField('defaultDocument', 'Default Document')}
    {renderField('defaultUOM', 'Default UOM', 'select', ['Piece', 'Box', 'Kg', 'Litre', 'Meter', 'Hour', 'Service'])}
    {renderField('requiredFields', 'Required Fields')}
  </div><div className="form-actions"><button type="button" onClick={() => persistModule({ property: { allowDuplicateName: false, categoryDepth: 3, defaultState: 'Active', defaultTax: 'VAT 15%', maintainCase: 'Original', defaultDocument: 'Standard', defaultUOM: 'Piece', requiredFields: 'Name, Category, State' } })}>Reset to Default</button><button className="primary">Save</button></div></form>;

  const renderId = () => <form className="library-form" onSubmit={event => { event.preventDefault(); const form = Object.fromEntries(new FormData(event.currentTarget).entries()); persistModule({ idSetting: { ...form, startingNumber: Number(form.startingNumber), digits: Number(form.digits) } }); setMessage('ID settings saved.'); }}><div className="form-grid">
    {renderField('prefix', 'ID Prefix')}
    {renderField('startingNumber', 'Starting Number', 'number')}
    {renderField('digits', 'Number of Digits', 'number')}
    {renderField('separator', 'Separator')}
    {renderField('mode', 'Generation Mode', 'select', ['Automatic', 'Manual'])}
  </div><div className="id-preview"><span>Preview</span><b>{makeId(idSetting.prefix, idSetting)}</b></div><div className="form-actions"><button type="button" onClick={() => persistModule({ idSetting: { prefix: definition.prefix, startingNumber: 1, digits: 5, separator: '-', mode: 'Automatic' } })}>Reset Sequence</button><button className="primary">Save Settings</button></div></form>;

  const renderWorkflow = () => <form className="library-form" onSubmit={event => { event.preventDefault(); const form = Object.fromEntries(new FormData(event.currentTarget).entries()); const next = { user: form.user, role: form.role, view: !!form.view, create: !!form.create, edit: !!form.edit, delete: !!form.delete, approve: !!form.approve, export: !!form.export, print: !!form.print }; persistModule({ workflow: next }); setMessage('Workflow permissions saved.'); }}><div className="form-grid">
    {renderField('user', 'User', 'select', ['SYSTEM ADMIN', ...(data.users || []).map(user => user.username)])}
    {renderField('role', 'Role', 'select', ['System Administrator', 'Manager', 'Sales Staff', 'Store Staff', 'Employee'])}
  </div><div className="permission-grid">{['view', 'create', 'edit', 'delete', 'approve', 'export', 'print'].map(permission => <label key={permission}><input name={permission} type="checkbox" defaultChecked={workflow[permission]} />{permission[0].toUpperCase() + permission.slice(1)}</label>)}</div><div className="form-actions"><button type="button" onClick={() => persistModule({ workflow: { user: 'SYSTEM ADMIN', role: 'System Administrator', view: true, create: true, edit: true, delete: true, approve: true, export: true, print: true } })}>Reset Permissions</button><button className="primary">Save Changes</button></div></form>;

  const renderCategory = () => <CategoryManager moduleKey={moduleKey} categories={categories} onChange={next => persistModule({ categories: next })} />;

  const renderFieldFormat = () => <form className="library-form" onSubmit={event => { event.preventDefault(); persistModule({ fieldFormats }); setMessage('Field layout saved. Document browser updated.'); }}><div className="table-wrap"><table><thead><tr><th>Column</th><th>Visible</th><th>Width</th><th>Alignment</th><th>Display Format</th><th>Search</th></tr></thead><tbody>{Object.keys(fieldFormats).map(key => <tr key={key}>
    <td>{key.replace(/([A-Z])/g, ' $1').replace(/^./, char => char.toUpperCase())}</td>
    <td><input type="checkbox" checked={fieldFormats[key].visible} onChange={event => persistModule({ fieldFormats: { ...fieldFormats, [key]: { ...fieldFormats[key], visible: event.target.checked } } })} /></td>
    <td><input type="number" value={fieldFormats[key].width} onChange={event => persistModule({ fieldFormats: { ...fieldFormats, [key]: { ...fieldFormats[key], width: Number(event.target.value) } } })} /></td>
    <td><select value={fieldFormats[key].align} onChange={event => persistModule({ fieldFormats: { ...fieldFormats, [key]: { ...fieldFormats[key], align: event.target.value } } })}><option>left</option><option>center</option><option>right</option></select></td>
    <td><select value={fieldFormats[key].format} onChange={event => persistModule({ fieldFormats: { ...fieldFormats, [key]: { ...fieldFormats[key], format: event.target.value } } })}><option>Text</option><option>Date</option><option>Number</option><option>Currency</option></select></td>
    <td><input type="checkbox" checked={fieldFormats[key].search} onChange={event => persistModule({ fieldFormats: { ...fieldFormats, [key]: { ...fieldFormats[key], search: event.target.checked } } })} /></td>
  </tr>)}</tbody></table></div><div className="form-actions"><button type="button" onClick={() => persistModule({ fieldFormats: { code: { visible: true, width: 110, align: 'left', search: true, format: 'Text' }, name: { visible: true, width: 180, align: 'left', search: true, format: 'Text' }, category: { visible: true, width: 130, align: 'left', search: true, format: 'Text' }, state: { visible: true, width: 90, align: 'center', search: true, format: 'Text' } } })}>Reset to Default</button><button className="primary">Save Layout</button></div></form>;

  return <div className="system-library">
    <div className="page-heading">
      <div><p>Business Libraries / {definition.title}</p><h1>{mainTab === 'Entry' ? `${editing?.id ? 'Edit' : 'New'} ${definition.title}` : mainTab === 'Window' ? definition.title : `${definition.title} ${mainTab}`}</h1></div>
      {mainTab === 'Entry' &&       <button type="button" className="document-back-button" onClick={() => { setEditing(null); setMainTab('Window'); }}>Back to Window</button>}
    </div>
    {message && mainTab !== 'Entry' && <div className={message.includes('permission') || message.includes('Select a') ? 'error-banner' : 'success-banner'} role="status">{message}</div>}
    {mainTab !== 'Entry' && <nav className="library-tabs" aria-label={`${definition.title} window sections`}>
      <button className={mainTab === 'Window' ? 'active' : ''} onClick={() => setMainTab('Window')}>{definition.title}</button>
      {tabs.map(tab => <button key={tab} className={mainTab === tab ? 'active' : ''} onClick={() => setMainTab(tab)}>{tab}</button>)}
    </nav>}
    {mainTab === 'Entry' && renderEntryForm()}
    {mainTab === 'Window' && renderDocument()}
    {mainTab === 'Property' && renderProperty()}
    {mainTab === 'ID Setting' && renderId()}
    {mainTab === 'Workflow' && renderWorkflow()}
    {mainTab === 'Category' && renderCategory()}
    {mainTab === 'Field Format' && renderFieldFormat()}
    {viewingRecord && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setViewingRecord(null); }}>
      <section className="modal wide library-record-modal" role="dialog" aria-modal="true" aria-labelledby="library-record-title">
        <div className="modal-head"><div><h2 id="library-record-title">{definition.title} Details</h2><p>{viewingRecord.code || viewingRecord.id}</p></div><button type="button" aria-label="Close record details" onClick={() => setViewingRecord(null)}>×</button></div>
        <dl className="library-record-details">{Object.entries(viewingRecord).filter(([key, value]) => key !== 'id' && value !== '' && value != null && typeof value !== 'object').map(([key, value]) => (
          <div key={key}><dt>{key.replace(/([A-Z])/g, ' $1').replace(/^./, character => character.toUpperCase())}</dt><dd>{String(value)}</dd></div>
        ))}</dl>
        <div className="form-actions"><button type="button" onClick={() => setViewingRecord(null)}>Close</button><button type="button" className="primary" disabled={!workflow.edit} onClick={() => openEditRecord(viewingRecord)}>Edit Record</button></div>
      </section>
    </div>}
  </div>;
}

function CategoryManager({ moduleKey, categories, onChange }) {
  const [form, setForm] = useState({ code: '', name: '', parent: '', description: '', state: 'Active' });
  const [editingId, setEditingId] = useState('');
  const save = event => {
    event.preventDefault();
    if (!form.name) return;
    const row = { ...form, id: editingId || generateReferenceNumber(`${moduleKey.toUpperCase()}-CAT`), createdDate: new Date().toISOString().slice(0, 10) };
    const next = editingId ? categories.map(category => category.id === editingId ? row : category) : [row, ...categories];
    onChange(next);
    setForm({ code: '', name: '', parent: '', description: '', state: 'Active' });
    setEditingId('');
  };
  return <section className="library-section"><form className="library-form" onSubmit={save}><div className="form-grid">
    <label>Category Code<input value={form.code} onChange={event => setForm({ ...form, code: event.target.value })} /></label>
    <label>Category Name<input required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
    <label>Parent Category<select value={form.parent} onChange={event => setForm({ ...form, parent: event.target.value })}><option value="">No parent</option>{categories.map(category => <option key={category.id} value={category.name}>{category.name}</option>)}</select></label>
    <label>State<select value={form.state} onChange={event => setForm({ ...form, state: event.target.value })}><option>Active</option><option>Inactive</option></select></label>
    <label>Description<textarea value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
  </div><div className="form-actions"><button type="button" onClick={() => { setEditingId(''); setForm({ code: '', name: '', parent: '', description: '', state: 'Active' }); }}>Clear</button><button className="primary">{editingId ? 'Update Category' : 'Add Category'}</button></div></form>
  <div className="table-wrap"><table><thead><tr><th>Code</th><th>Name</th><th>Parent</th><th>Description</th><th>State</th><th>Created Date</th><th>Actions</th></tr></thead><tbody>{categories.map(category => <tr key={category.id}><td>{category.code}</td><td>{category.parent ? `— ${category.name}` : category.name}</td><td>{category.parent || '-'}</td><td>{category.description}</td><td>{category.state}</td><td>{category.createdDate}</td><td><button onClick={() => { setEditingId(category.id); setForm(category); }}>Edit</button><button className="danger" onClick={() => onChange(categories.filter(row => row.id !== category.id))}>Delete</button></td></tr>)}</tbody></table></div></section>;
}

function CareerSection() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ section: 'Education', organization: '', field: '', level: '', startDate: '', endDate: '', award: '', notes: '' });
  const save = event => { event.preventDefault(); setRows([...rows, { id: generateReferenceNumber('CAR'), ...form }]); setForm({ section: 'Education', organization: '', field: '', level: '', startDate: '', endDate: '', award: '', notes: '' }); };
  return <section><form className="library-form" onSubmit={save}><div className="form-grid">
    {['Education', 'Work Experience', 'Short-Term Training', 'Volunteer Experience'].map(section => <button type="button" key={section} className={form.section === section ? 'primary' : ''} onClick={() => setForm({ ...form, section })}>{section}</button>)}
    <label>Organization / Institution<input required value={form.organization} onChange={event => setForm({ ...form, organization: event.target.value })} /></label>
    <label>Field / Department<input value={form.field} onChange={event => setForm({ ...form, field: event.target.value })} /></label>
    <label>Level / Position<input value={form.level} onChange={event => setForm({ ...form, level: event.target.value })} /></label>
    <label>Start Date<input type="date" value={form.startDate} onChange={event => setForm({ ...form, startDate: event.target.value })} /></label>
    <label>End Date<input type="date" value={form.endDate} onChange={event => setForm({ ...form, endDate: event.target.value })} /></label>
    <label>Award / Certificate<input value={form.award} onChange={event => setForm({ ...form, award: event.target.value })} /></label>
    <label>Notes<textarea value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} /></label>
  </div><div className="form-actions"><button className="primary">Add Career Record</button></div></form><div className="table-wrap"><table><thead><tr><th>Section</th><th>Organization</th><th>Field / Department</th><th>Level / Position</th><th>Start</th><th>End</th><th>Award</th><th>Actions</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{row.section}</td><td>{row.organization}</td><td>{row.field}</td><td>{row.level}</td><td>{row.startDate}</td><td>{row.endDate}</td><td>{row.award}</td><td><button className="danger" onClick={() => setRows(rows.filter(record => record.id !== row.id))}>Delete</button></td></tr>)}</tbody></table>{!rows.length && <div className="empty">No career records</div>}</div></section>;
}
