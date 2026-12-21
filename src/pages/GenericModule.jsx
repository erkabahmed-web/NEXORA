import React, { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Construction, Eye, Settings } from 'lucide-react';
import { getActiveDepartments, getCompanyPreferenceModule, getCompanyPreferences, getData, getPasswordPolicy, validatePassword, updateData, deleteData, generateReferenceNumber, logActivity, clearData, saveData, getStockBalance, getSession, hasPermission, isCompanyModuleActive } from '../services/storage';
import TradeElements, { getTradeElementKey, getTradeElementName, TradeElementSelector } from '../components/TradeElements';
import VoucherPreview from '../components/VoucherPreview';
import VoucherItemEntry from '../components/VoucherItemEntry';
import ProfessionalReportPreview from '../components/ProfessionalReportPreview';
import { calculateOperationTotals, ETHIOPIAN_PAYMENT_METHODS, generateVoucherNumber, getLoggedInEmployee, VOUCHER_PREFIXES } from '../utils/vouchers';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { REPORTS } from '../utils/reporting';

const MiscLibrary = lazy(() => import('./MiscLibrary'));
const SystemLibrary = lazy(() => import('./SystemLibrary'));
const ProfessionalReports = lazy(() => import('./ProfessionalReports'));

const configs = {
  item: { title:'Items', section:'items', fields:[['code','Item Code'],['name','Item Name'],['category','Category'],['description','Description'],['unit','Unit'],['minimumStock','Minimum Stock','number'],['maximumStock','Maximum Stock','number'],['reorderLevel','Reorder Level','number'],['barcode','Barcode'],['status','Status','select:Active,Inactive'],['registrationDate','Registration Date','date'],['expiryDate','Expiry Date','date']] },
  product:{title:'Products',section:'products',fields:[['code','Product Code'],['name','Product Name'],['category','Category'],['description','Description'],['unit','Unit'],['costPrice','Cost Price','number'],['sellingPrice','Selling Price','number'],['barcode','Barcode'],['status','Status','select:Active,Inactive']]},
  service:{title:'Services',section:'services',fields:[['code','Service Code'],['name','Service Name'],['category','Category'],['description','Description'],['price','Service Price','number'],['status','Status','select:Active,Inactive']]},
  employee:{title:'Employees',section:'employees',fields:[['id','Employee ID'],['fullName','Full Name'],['gender','Gender','select:Male,Female,Other'],['dateOfBirth','Date of Birth','date'],['phone','Phone'],['email','Email'],['address','Address'],['department','Department'],['position','Position'],['employmentDate','Employment Date','date'],['username','Username'],['role','User Role'],['status','Account Status','select:Active,Inactive']]},
  customer:{title:'Customers',section:'customers',fields:[['code','Customer Code'],['customerType','Customer Type','select:Personal,Organizational'],['name','Name / Organization'],['phone','Phone'],['email','Email'],['address','Address'],['identification','ID / Tax Number'],['contactPerson','Contact Person']]},
  supplier:{title:'Suppliers',section:'suppliers',fields:[['code','Supplier Code'],['supplierType','Supplier Type','select:Personal,Organizational'],['name','Name / Organization'],['phone','Phone'],['email','Email'],['address','Address'],['identification','Tax Identification'],['contactPerson','Contact Person']]},
  'cash-sales':{title:'Cash Sales',section:'sales',transaction:true,stockEffect:'sale',fields:[['customer','Customer','customer'],['item','Trade Element','item'],['quantity','Quantity','number'],['unitPrice','Unit Price','number'],['discount','Discount','number'],['tax','Tax','number'],['paymentMethod','Payment Method','payment-method'],['amountPaid','Amount Paid','number']]},
  'credit-sales':{title:'Credit Sales',section:'creditSales',transaction:true,stockEffect:'sale',fields:[['customer','Customer','customer'],['item','Trade Element','item'],['quantity','Quantity','number'],['unitPrice','Unit Price','number'],['discount','Discount','number'],['tax','Tax','number'],['paymentMethod','Payment Method','payment-method'],['dueDate','Due Date','date'],['amountPaid','Amount Paid','number']]},
  'sales-return':{title:'Sales Returns',section:'salesReturns',transaction:true,fields:[['salesReference','Original Sales Reference'],['customer','Customer','customer'],['item','Trade Element','item'],['quantity','Returned Quantity','number'],['reason','Return Reason'],['refundAmount','Refund Amount','number'],['status','Status','select:Pending,Accepted,Rejected']]},
  'purchase-order':{title:'Purchase Orders',section:'purchaseOrders',transaction:true,fields:[['supplier','Supplier','supplier'],['orderDate','Order Date','date'],['expectedDate','Expected Delivery','date'],['item','Trade Element','item'],['quantity','Quantity','number'],['unitCost','Unit Cost','number'],['discount','Discount','number'],['tax','Tax','number'],['status','Status','select:Pending,Ordered,Received,Cancelled']]},
  'goods-receiving':{title:'Goods Receiving',section:'goodsReceipts',transaction:true,stockEffect:'receive',fields:[['purchaseReference','Purchase Order Reference'],['supplier','Supplier','supplier'],['item','Trade Element','item'],['receivedQuantity','Received Quantity','number'],['damagedQuantity','Damaged Quantity','number'],['store','Store','store'],['batchNumber','Batch Number'],['expiryDate','Expiry Date','date'],['receivingDate','Receiving Date','date']]},
  'store-request':{title:'Store Requests',section:'storeRequests',transaction:true,fields:[['department','Department'],['employee','Employee','employee'],['item','Trade Element','item'],['quantity','Requested Quantity','number'],['purpose','Purpose'],['remarks','Remarks'],['requestDate','Request Date','date'],['status','Status','select:Pending,Approved,Rejected']]},
  'store-issue':{title:'Store Issues',section:'storeIssues',transaction:true,stockEffect:'issue',fields:[['requestReference','Store Request Reference'],['issuingStore','Issuing Store','store'],['department','Receiving Department'],['item','Trade Element','item'],['issuedQuantity','Issued Quantity','number'],['issuingEmployee','Issuing Employee','employee'],['receivingEmployee','Receiving Employee','employee'],['issueDate','Issue Date','date']]},
  'store-transfer':{title:'Store Transfers',section:'storeTransfers',transaction:true,stockEffect:'transfer',fields:[['sourceStore','Source Store','store'],['destinationStore','Destination Store','store'],['item','Trade Element','item'],['quantity','Quantity','number'],['reason','Transfer Reason'],['authorizedEmployee','Authorized Employee','employee'],['transferDate','Transfer Date','date'],['status','Status','select:Pending,Approved,Completed']]},
  'store-return':{title:'Store Returns',section:'storeReturns',transaction:true,stockEffect:'return',fields:[['issueReference','Original Issue Reference'],['employee','Returning Employee','employee'],['store','Store','store'],['item','Trade Element','item'],['quantity','Returned Quantity','number'],['condition','Return Condition','select:Good,Damaged,Lost'],['reason','Reason'],['returnDate','Return Date','date']]},
  'stock-adjustment':{title:'Stock Adjustments',section:'stockAdjustments',transaction:true,stockEffect:'adjust',fields:[['item','Trade Element','item'],['store','Store','store'],['systemQuantity','System Quantity','number'],['physicalQuantity','Physical Quantity','number'],['reason','Adjustment Reason'],['adjustmentDate','Adjustment Date','date'],['authorizedEmployee','Authorized Employee','employee'],['status','Status','select:Pending,Approved,Rejected']]},
  'item-consumption':{title:'Item Consumption',section:'consumptions',transaction:true,stockEffect:'consume',fields:[['department','Department'],['item','Trade Element','item'],['quantity','Quantity Consumed','number'],['consumptionDate','Consumption Date','date'],['purpose','Purpose'],['employee','Responsible Employee','employee'],['remarks','Remarks']]},
  'opening-balance':{title:'Beginning Balance',section:'openingBalances',transaction:true,stockEffect:'opening',fields:[['item','Item','item'],['store','Store','store'],['date','Beginning Balance Date','date'],['quantity','Opening Quantity','number'],['unitCost','Unit Cost','number'],['batchNumber','Batch Number'],['expiryDate','Expiry Date','date']]}
};

function rowId(row) { return row.id || row.code || row.reference || JSON.stringify(row); }
function unitForItem(data, itemName) {
  const item = [...(data.items || []), ...(data.products || []), ...(data.services || [])]
    .find(record => (record.name || record.fullName || record.code) === itemName);
  return item?.uom || item?.unit || '';
}

export default function GenericModule({ companyPreferences }){
  const { moduleKey }=useParams();
  const preferences = companyPreferences || getCompanyPreferences();
  const username = getSession()?.username;
  if (!hasPermission(username, moduleKey, 'view')) {
    return <section className="panel permission-denied" role="alert">
      <h1>Access unavailable</h1>
      <p>Your role does not currently have View permission for this module.</p>
      <p>Ask a system administrator to review your role or user overrides.</p>
    </section>;
  }
  if (!isCompanyModuleActive(preferences, moduleKey)) {
    const module = getCompanyPreferenceModule(preferences, moduleKey);
    return <section className="panel inactive-module-message" role="status">
      <span className="status inactive-module-status">Inactive</span>
      <h1>{module?.name || 'This module'} is inactive</h1>
      <p>This module is currently disabled in Company Preferences. Its data has been preserved.</p>
      <Link className="primary" to="/settings/company-preferences">Open Company Preferences</Link>
    </section>;
  }
  return <ModuleContent key={moduleKey} moduleKey={moduleKey} />;
}

function ModuleContent({ moduleKey }){
  if(REPORTS.some(report => report.id === moduleKey)) {
    return <Suspense fallback={<div className="page-loading" role="status">Loading report...</div>}><ProfessionalReports reportId={moduleKey}/></Suspense>;
  }
  if(['item','product','service','employee','customer','supplier'].includes(moduleKey)) return <SystemLibrary moduleKey={moduleKey}/>;
  if(['misc-store', 'misc-unit-of-measurement'].includes(moduleKey)) return <MiscLibrary moduleKey={moduleKey} />;
  if(moduleKey.startsWith('misc-')) return <div className="panel misc-disabled-message" role="status"><Construction aria-hidden="true" /><strong>COMING SOON</strong></div>;
  if(VOUCHER_PREFIXES[moduleKey]) return <VoucherOperationModule moduleKey={moduleKey} config={configs[moduleKey]} />;
  const [tick,setTick]=useState(0);
  const data=useMemo(()=>getData(),[tick]);
  const [search,setSearch]=useState('');
  const [modal,setModal]=useState(false);
  const [editing,setEditing]=useState(null);
  const [statusFilter,setStatusFilter]=useState('');
  const [page,setPage]=useState(1);
  const username=getSession()?.username;
  const canCreate=hasPermission(username,moduleKey,'create');
  const canEdit=hasPermission(username,moduleKey,'edit');
  const canDelete=hasPermission(username,moduleKey,'delete');
  const canPrint=hasPermission(username,moduleKey,'print');
  const canExport=hasPermission(username,moduleKey,'export');

  if(moduleKey==='settings') return <Navigate to="/settings" replace />;
  if(moduleKey==='messages'||moduleKey==='notifications') return <SimpleInbox type={moduleKey} onChange={()=>setTick(v=>v+1)}/>;
  if(moduleKey==='backup') return <BackupPanel />;
  if(moduleKey==='report-stocks') return <StocksReport />;
  if(moduleKey==='report-sales-performance' || moduleKey==='report-sales-transactions' || moduleKey==='report-sales-receivables' || moduleKey==='report-sales-management') return <ConsolidatedSalesReports keyName={moduleKey} />;
  if(['report-inventory','report-purchase','report-financial','report-customer','report-supplier','report-employee','report-business'].includes(moduleKey)) return <ConsolidatedCategoryReports keyName={moduleKey}/>;
  if(moduleKey.startsWith('report-')) return <Reports keyName={moduleKey} />;

  const config=configs[moduleKey];
  if(!config) return <div className="panel"><div className="empty">Module not found</div></div>;
  const searchableRows=useMemo(()=>(data[config.section]||[]).map(record=>({
    record,
    searchText:JSON.stringify(record).toLowerCase()
  })),[data,config.section]);
  const searchText=search.toLowerCase();
  const filtered=searchableRows.filter(({record,searchText:recordSearchText}) =>
    (!searchText || recordSearchText.includes(searchText)) &&
    (!statusFilter || String(record.status || '').toLowerCase() === statusFilter.toLowerCase())
  ).map(({record})=>record);
  const pageSize=10;
  const pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));
  const safePage=Math.min(page,pageCount);
  const rows=filtered.slice((safePage-1)*pageSize,safePage*pageSize);
  const blank=Object.fromEntries(config.fields.map(([k])=>[k,'']));
  const numericFields=new Set(config.fields.filter(([, , type])=>type==='number').map(([key])=>key));
  const dateFields=new Set(config.fields.filter(([, , type])=>type==='date').map(([key])=>key));

  const openNew=()=>{const next={...blank}; if(config.transaction) next.reference=VOUCHER_PREFIXES[moduleKey]?generateVoucherNumber(moduleKey,{data}):generateReferenceNumber(moduleKey.split('-').map(s=>s[0]).join('').toUpperCase()); setEditing(next); setModal(true)};
  const save=e=>{
    e.preventDefault();
    const requiredAction=editing.id?'edit':'create';
    if(!hasPermission(username,moduleKey,requiredAction)){alert(`You do not have ${requiredAction.toUpperCase()} permission for this module.`);return;}
    const form=Object.fromEntries(new FormData(e.currentTarget).entries());
    const existed=!!editing.id;
    const record={...editing,...form};
    const previousStatus=existed?(data[config.section]||[]).find(row=>row.id===record.id)?.status:'';
    const initialPassword=form.initialPassword;
    const confirmPassword=form.confirmPassword;
    delete record.initialPassword;
    delete record.confirmPassword;
    const existingUser=moduleKey==='employee'&&record.username
      ? (data.users||[]).find(user=>user.username===record.username)
      : null;
    if(moduleKey==='employee'&&record.username&&!existingUser){
      const passwordError=validatePassword(initialPassword,getPasswordPolicy(data.settings));
      if(passwordError){alert(passwordError.replace(/^Password/, 'Initial password'));return;}
      if(initialPassword!==confirmPassword){alert('Initial password and confirmation do not match.');return;}
    }
    record.id=existed?record.id:record.reference||(VOUCHER_PREFIXES[moduleKey]?generateVoucherNumber(moduleKey,{data}):generateReferenceNumber(config.title.split(' ')[0].toUpperCase()));
    record.reference=record.reference||record.id;
    record.companyId=existed?record.companyId:getSession()?.companyId||data.company?.companyId||'NXR-0001';
    record.date=record.date||record.receivingDate||record.issueDate||record.transferDate||record.returnDate||record.adjustmentDate||record.consumptionDate||record.orderDate||new Date().toISOString().slice(0,10);
    if(String(record.status||'').toLowerCase()==='approved'&&String(previousStatus||'').toLowerCase()!=='approved'&&!hasPermission(username,moduleKey,'approve')){alert('You do not have APPROVE permission for this module.');return;}
    if(String(record.status||'').toLowerCase()==='rejected'&&String(previousStatus||'').toLowerCase()!=='rejected'&&!hasPermission(username,moduleKey,'reject')){alert('You do not have REJECT permission for this module.');return;}
    if(config.transaction){
      const previous = existed ? (data[config.section] || []).find(row => row.id === record.id) : null;
      const activeStoreNames = (data.stores || [])
        .filter(store => String(store.status || 'Active').toLowerCase() !== 'inactive')
        .map(store => store.name || store.code || store.id);
      for (const [key, label] of config.fields.filter(([, , fieldType]) => fieldType === 'store')) {
        const selectedStore = record[key];
        const unchangedHistoricalStore = previous && previous[key] === selectedStore;
        if (!selectedStore || (!activeStoreNames.includes(selectedStore) && !unchangedHistoricalStore)) {
          alert(`Select an active store for ${label.toLowerCase()}.`);
          return;
        }
      }
      if (config.stockEffect === 'transfer' && record.sourceStore === record.destinationStore) {
        alert('Choose different source and destination stores.');
        return;
      }
      const q=Number(record.quantity||record.receivedQuantity||record.issuedQuantity||0);
      const itemName=record.item||record.name||'';
      record.uom = record.uom || unitForItem(data, itemName);
      const registeredUnit = (data.miscLibraries?.unitsOfMeasurement || []).find(unit =>
        [unit.name, unit.code, unit.symbol].filter(Boolean).includes(record.uom)
      );
      if (registeredUnit && String(registeredUnit.status || 'Active').toLowerCase() === 'inactive'
        && (!previous || previous.item !== itemName)) {
        alert('The selected item uses an inactive unit of measurement.');
        return;
      }
      const store=record.store||record.issuingStore||record.sourceStore||'Main Store';
      if(!existed){
        const duplicate=(data[config.section]||[]).some(row=>row.reference===record.reference);
        if(duplicate){alert('Duplicate transaction reference. The transaction was not posted.');return;}
      }
      if(config.stockEffect==='issue'||config.stockEffect==='consume'||config.stockEffect==='sale'||(config.stockEffect==='transfer')){
        const stockStore=config.stockEffect==='transfer'?record.sourceStore:store;
        const stock=getStockBalance(itemName,stockStore);
        if(q<=0){alert('Quantity must be greater than zero.');return;}
        if(stock-q<0){alert(`Insufficient stock at ${stockStore}. Transaction was not posted.`);return;}
      }
      if(config.stockEffect==='receive'||config.stockEffect==='opening'||config.stockEffect==='return'){
        if(q<=0 && !(config.stockEffect==='receive'&&Number(record.receivedQuantity)>0)){alert('Quantity must be greater than zero.');return;}
      }
      if(config.stockEffect==='adjust'){
        if(record.status && record.status==='Rejected'){} else if(record.status==='Approved'||record.status==='Pending'){ /* approved or pending adjustment waits for status */ }
        if(record.status==='Approved') record.difference=Number(record.physicalQuantity||0)-Number(record.systemQuantity||0);
        else record.difference=0;
      }
      if(config.stockEffect==='cash-sale'){
        const subtotal=Number(record.quantity||0)*Number(record.unitPrice||0);
        record.subtotal=subtotal-Number(record.discount||0);
        record.grandTotal=record.subtotal+Number(record.tax||0);
        record.change=Math.max(0,Number(record.amountPaid||0)-record.grandTotal);
      }
      if(moduleKey==='cash-sales'||moduleKey==='credit-sales'){
        const subtotal=Number(record.quantity||0)*Number(record.unitPrice||0);
        record.subtotal=subtotal-Number(record.discount||0);
        record.grandTotal=record.subtotal+Number(record.tax||0);
        if(moduleKey==='credit-sales'){
          record.outstandingBalance=Math.max(0,record.grandTotal-Number(record.amountPaid||0));
          record.creditStatus=record.outstandingBalance<=0?'Paid':'Outstanding';
        }
      }
      if(moduleKey==='sales-return'&&record.status==='Accepted'){
        applyStockEffect(record,'return');
      } else if(!existed){
        if(config.stockEffect==='adjust'&&record.status==='Approved') applyStockEffect(record,'adjust');
        else if(config.stockEffect&&config.stockEffect !== 'adjust') applyStockEffect(record,config.stockEffect);
      }
      record.status=record.status||'Confirmed';
    }
    updateData(config.section, current=>{
      const list=current||[];
      return existed?list.map(r=>r.id===record.id?record:r):[record,...list];
    });
    if(moduleKey==='employee' && record.username) {
      updateData('users', users => {
        const list=users||[];
        const existing=list.find(user=>user.username===record.username);
        if(existing) return list.map(user=>user.username===record.username?{...existing,employeeName:record.fullName,role:record.role,photo:record.photo||existing.photo||''}:user);
        return [...list,{username:record.username,password:initialPassword,employeeName:record.fullName,role:record.role||'Employee',photo:record.photo||''}];
      });
    }
    logActivity(`${existed?'Updated':'Created'} ${config.title} record`,config.title,existed?'Update':'Create',record.reference||record.id);
    setModal(false); setTick(v=>v+1);
  };
  const remove=row=>{
    if(!hasPermission(username,moduleKey,'delete')){alert('You do not have DELETE permission for this module.');return;}
    if(!window.confirm(`Delete this ${config.title.toLowerCase()} record?`))return;
    if(config.stockEffect&&!row._stockReversed&&(moduleKey!=='stock-adjustment'||row.status==='Approved')){
      reverseStockEffect(row,config.stockEffect);
    }
    if(moduleKey==='sales-return'&&row.status==='Accepted') reverseStockEffect(row,'return');
    deleteData(config.section,row.id); logActivity(`Deleted ${config.title} record`,config.title,'Delete',row.reference||row.id); setTick(v=>v+1);
  };
  const view=row=>{setEditing(row);setModal(true)};
  const exportExcel=async()=>{let XLSX;try{XLSX=await import('xlsx')}catch(error){console.error('Excel export module failed to load.',error);alert('Excel export could not be loaded. Please try again.');return;}const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),config.title);XLSX.writeFile(wb,`${config.title}.xlsx`);}
  const exportPdf=async()=>{let jsPDF;let autoTable;try{[{default:jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])}catch(error){console.error('PDF export modules failed to load.',error);alert('PDF export could not be loaded. Please try again.');return;}const doc=new jsPDF();doc.text(`NEXORA - ${config.title}`,14,16);autoTable(doc,{head:[Object.keys(rows[0]||blank).slice(0,8)],body:rows.map(r=>Object.values(r).slice(0,8)),startY:22});doc.save(`${config.title}.pdf`);}

  return <div><div className="page-heading"><div><p>{config.transaction?'Transactions':'Management'}</p><h1>{config.title}</h1></div><div className="button-row"><button disabled={!canExport} onClick={exportPdf}>PDF</button><button disabled={!canExport} onClick={exportExcel}>Excel</button><button disabled={!canPrint} onClick={()=>window.print()}>Print</button><button className="primary" disabled={!canCreate} onClick={openNew}>+ New</button></div></div>
  <section className="panel"><div className="filter-bar"><input placeholder={`Search ${config.title.toLowerCase()}...`} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/><select value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPage(1)}}><option value="">All statuses</option>{['Pending','In Progress','Completed','Confirmed','Approved','Rejected','Accepted','Outstanding','Paid','Cancelled'].map(status=><option key={status}>{status}</option>)}</select><button onClick={()=>{setSearch('');setStatusFilter('');setPage(1)}}>Clear Filter</button></div>
  <div className="table-wrap"><table><thead><tr>{(Object.keys(rows[0]||blank)).slice(0,8).map(k=><th key={k}>{k.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase())}</th>) }<th>Actions</th></tr></thead><tbody>{rows.map(r=><tr key={rowId(r)}>{Object.keys(r).slice(0,8).map(k=><td key={k} className={numericFields.has(k)?'numeric-cell':dateFields.has(k)?'date-cell':undefined}>{String(r[k]??'')}</td>) }<td className="row-actions"><button onClick={()=>view(r)}>View</button><button disabled={!canEdit} onClick={()=>{setEditing(r);setModal(true)}}>Edit</button><button className="danger" disabled={!canDelete} onClick={()=>remove(r)}>Delete</button></td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No records found</div>}</div><div className="pagination"><button disabled={safePage<=1} onClick={()=>setPage(safePage-1)}>Previous</button><span>Page {safePage} of {pageCount}</span><button disabled={safePage>=pageCount} onClick={()=>setPage(safePage+1)}>Next</button></div></section>
  {modal&&<div className="modal-backdrop"><form className="modal wide" onSubmit={save}><div className="modal-head"><h2>{editing.id?'View / Edit':'New'} {config.title}</h2><button type="button" onClick={()=>setModal(false)}>×</button></div><div className="form-grid">{editing.reference&&<label>Reference<input name="reference" defaultValue={editing.reference} readOnly/></label>}{config.fields.map(([key,label,type])=><Field key={key} name={key} label={label} type={type} value={editing[key]||''} data={data}/>)}
  {moduleKey==='employee'&&<><label>Initial password<input name="initialPassword" type="password" autoComplete="new-password"/></label><label>Confirm initial password<input name="confirmPassword" type="password" autoComplete="new-password"/></label></>}</div><div className="form-actions"><button type="button" onClick={()=>setModal(false)}>Cancel</button><button type="button" onClick={()=>setEditing(blank)}>Clear</button><button className="primary" disabled={editing.id?!canEdit:!canCreate}>Save</button></div></form></div>}
  </div>
}

const lineSettings = {
  'cash-sales': { quantityKey: 'quantity', quantityLabel: 'Quantity', unitPriceKey: 'unitPrice', discountKey: 'discount', taxKey: 'taxRate' },
  'credit-sales': { quantityKey: 'quantity', quantityLabel: 'Quantity', unitPriceKey: 'unitPrice', discountKey: 'discount', taxKey: 'taxRate' },
  'sales-return': { quantityKey: 'quantity', quantityLabel: 'Returned Quantity' },
  'purchase-order': { quantityKey: 'quantity', quantityLabel: 'Quantity', unitPriceKey: 'unitCost', discountKey: 'discount', taxKey: 'taxRate' },
  'goods-receiving': { quantityKey: 'receivedQuantity', quantityLabel: 'Received Quantity', extraFields: [['damagedQuantity', 'Damaged Quantity']] },
  'store-request': { quantityKey: 'quantity', quantityLabel: 'Requested Quantity' },
  'store-issue': { quantityKey: 'issuedQuantity', quantityLabel: 'Issued Quantity' },
  'store-transfer': { quantityKey: 'quantity', quantityLabel: 'Quantity' },
  'store-return': { quantityKey: 'quantity', quantityLabel: 'Returned Quantity' },
  'stock-adjustment': { quantityKey: 'physicalQuantity', quantityLabel: 'Physical Quantity', extraFields: [['systemQuantity', 'System Quantity']] },
  'item-consumption': { quantityKey: 'quantity', quantityLabel: 'Quantity Consumed' }
};

function localVoucherDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function SearchableReferenceField({ label, name, value, options, onSelect }) {
  return <label>{label}<input
    name={name}
    list={`${name}-options`}
    value={value || ''}
    onChange={event => onSelect(event.target.value)}
    placeholder="Search or select reference..."
  /><datalist id={`${name}-options`}>
    {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
  </datalist></label>;
}

function OperationSettingsModal({ moduleKey, title, data, onClose }) {
  const [settings, setSettings] = useState(() => data.settings?.operationSettings?.[moduleKey] || {
    taxEnabled: true,
    defaultTaxRate: 15,
    taxMode: 'Exclusive',
    discountEnabled: true,
    defaultWarehouse: '',
    printPreview: true,
    showLogo: true,
    showTax: true,
    showDiscount: true
  });
  const save = event => {
    event.preventDefault();
    const latest = getData();
    latest.settings = latest.settings || {};
    latest.settings.operationSettings = latest.settings.operationSettings || {};
    latest.settings.operationSettings[moduleKey] = settings;
    saveData(latest);
    logActivity(`Updated ${title} operation settings`, title, 'Configure');
    onClose();
  };
  return <div className="modal-backdrop" role="presentation">
    <form className="modal wide" onSubmit={save}>
      <div className="modal-head"><h2>{title} Settings</h2><button type="button" onClick={onClose}>×</button></div>
      <div className="form-grid">
        <label><input type="checkbox" checked={settings.taxEnabled} onChange={event => setSettings(current => ({ ...current, taxEnabled: event.target.checked }))} /> Enable tax</label>
        <label>Default tax rate (%)<input type="number" min="0" max="100" step="0.01" value={settings.defaultTaxRate} onChange={event => setSettings(current => ({ ...current, defaultTaxRate: Number(event.target.value || 0) }))} /></label>
        <label>Tax calculation method<select value={settings.taxMode} onChange={event => setSettings(current => ({ ...current, taxMode: event.target.value }))}><option>Exclusive</option><option>Inclusive</option></select></label>
        <label><input type="checkbox" checked={settings.discountEnabled} onChange={event => setSettings(current => ({ ...current, discountEnabled: event.target.checked }))} /> Enable discounts</label>
        <label>Default warehouse<select value={settings.defaultWarehouse} onChange={event => setSettings(current => ({ ...current, defaultWarehouse: event.target.value }))}><option value="">Use transaction default</option>{(data.stores || []).filter(store => String(store.status || 'Active').toLowerCase() !== 'inactive').map(store => <option key={store.id || store.name} value={store.name || store.code}>{store.name || store.code}</option>)}</select></label>
        <label><input type="checkbox" checked={settings.printPreview} onChange={event => setSettings(current => ({ ...current, printPreview: event.target.checked }))} /> Open print preview</label>
        <label><input type="checkbox" checked={settings.showLogo} onChange={event => setSettings(current => ({ ...current, showLogo: event.target.checked }))} /> Show company logo</label>
        <label><input type="checkbox" checked={settings.showTax} onChange={event => setSettings(current => ({ ...current, showTax: event.target.checked }))} /> Show tax details</label>
        <label><input type="checkbox" checked={settings.showDiscount} onChange={event => setSettings(current => ({ ...current, showDiscount: event.target.checked }))} /> Show discount details</label>
      </div>
      <div className="form-actions"><button type="button" onClick={onClose}>Cancel</button><button className="primary" type="submit">Save Settings</button></div>
    </form>
  </div>;
}

function VoucherOperationModule({ moduleKey, config }) {
  const [tick, setTick] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState(null);
  const [lines, setLines] = useState([]);
  const [preview, setPreview] = useState(null);
  const [operationSettingsOpen, setOperationSettingsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('error');
  const data = useMemo(() => getData(), [tick]);
  const session = getSession();
  const username = session?.username;
  const employee = getLoggedInEmployee(data, session);
  const canCreate = hasPermission(username, moduleKey, 'create');
  const canEdit = hasPermission(username, moduleKey, 'edit');
  const canDelete = hasPermission(username, moduleKey, 'delete');
  const canPrint = hasPermission(username, moduleKey, 'print');
  const canExport = hasPermission(username, moduleKey, 'export');
  const lineConfig = lineSettings[moduleKey];
  const lineFieldKeys = new Set([
    'item', lineConfig.quantityKey, lineConfig.unitPriceKey, lineConfig.discountKey, lineConfig.taxKey,
    ...(lineConfig.extraFields || []).map(([key]) => key)
  ].filter(Boolean));
  const headerFields = config.fields.filter(([key]) => !lineFieldKeys.has(key));
  const partyField = headerFields.find(([key]) => key === 'customer' || key === 'supplier');
  const paymentMethodField = headerFields.find(([key]) => key === 'paymentMethod');
  const remarksField = headerFields.find(([key]) => key === 'remarks');
  const supportsAmountPaid = ['cash-sales', 'credit-sales'].includes(moduleKey);
  const isSalesOperation = ['cash-sales', 'credit-sales', 'sales-return'].includes(moduleKey);
  const standardFieldKeys = new Set([
    partyField?.[0],
    paymentMethodField?.[0],
    remarksField?.[0],
    ...(supportsAmountPaid ? ['amountPaid'] : [])
  ].filter(Boolean));
  const additionalHeaderFields = headerFields.filter(([key]) => !standardFieldKeys.has(key));
  const dueDateField = additionalHeaderFields.find(([key]) => key === 'dueDate');
  const items = [
    ...(data.items || []).map(item => ({ ...item, type: 'Item' })),
    ...(data.products || []).map(item => ({ ...item, type: 'Product' })),
    ...(isSalesOperation ? (data.services || []).map(item => ({ ...item, type: 'Service' })) : [])
  ].filter(item => String(item.state || item.status || 'Active').toLowerCase() !== 'inactive');
  const records = (data[config.section] || []).filter(record =>
    (!search || JSON.stringify(record).toLowerCase().includes(search.toLowerCase()))
    && (!statusFilter || String(record.status || '').toLowerCase() === statusFilter.toLowerCase())
  );
  const notify = (text, type = 'error') => { setMessage(text); setMessageType(type); };

  const blankLine = () => ({
    id: generateReferenceNumber('VLI'),
    itemKey: '',
    item: '',
    uom: '',
    quantity: 1,
    [lineConfig.quantityKey]: 1,
    ...(lineConfig.unitPriceKey ? { [lineConfig.unitPriceKey]: 0 } : {}),
    ...(lineConfig.discountKey ? { [lineConfig.discountKey]: 0 } : {}),
    ...(lineConfig.taxKey ? {
      [lineConfig.taxKey]: data.settings?.operationSettings?.[moduleKey]?.taxEnabled === false
        ? 0
        : Number(data.settings?.operationSettings?.[moduleKey]?.defaultTaxRate || 0)
    } : {}),
    ...(lineConfig.extraFields || []).reduce((result, [key]) => ({ ...result, [key]: 0 }), {})
  });

  const startNew = () => {
    if (!canCreate) { notify(`You do not have Create permission for ${config.title.toLowerCase()}.`); return; }
    let voucherNumber;
    try {
      voucherNumber = generateVoucherNumber(moduleKey, { data });
    } catch (error) {
      notify(error.message);
      return;
    }
    const defaults = Object.fromEntries(config.fields.map(([key, , type]) => [
      key,
      type === 'date' ? localVoucherDate() : type?.startsWith('select:') ? type.slice(7).split(',')[0] : ''
    ]));
    ['employee', 'issuingEmployee', 'authorizedEmployee'].forEach(key => { defaults[key] = employee.name; });
    defaults.voucherNumber = voucherNumber;
    defaults.reference = voucherNumber;
    defaults.date = defaults.date || localVoucherDate();
    defaults.preparedBy = employee.name;
    if (supportsAmountPaid) defaults.amountPaid = 0;
    const operationSettings = data.settings?.operationSettings?.[moduleKey];
    if (operationSettings?.defaultWarehouse) {
      ['store', 'issuingStore', 'sourceStore'].forEach(key => {
        if (config.fields.some(([fieldKey]) => fieldKey === key)) defaults[key] = operationSettings.defaultWarehouse;
      });
    }
    defaults.status = config.fields.some(([key]) => key === 'status') ? defaults.status : 'Confirmed';
    setEditing(defaults);
    setLines([]);
    setPreview(null);
    setMessage('');
  };

  const loadForEdit = record => {
    const existingLines = Array.isArray(record.lines) && record.lines.length
      ? record.lines
      : [{
        ...record,
        id: record.id || record.reference,
        quantity: record[lineConfig.quantityKey] ?? record.quantity ?? record.receivedQuantity ?? record.issuedQuantity ?? 1
      }];
    setEditing({ ...record, voucherNumber: record.voucherNumber || record.reference });
    setLines(existingLines.map(line => {
      const selectedItem = items.find(item => getTradeElementName(item) === (line.item || ''));
      return {
        ...blankLine(),
        ...line,
        itemKey: line.itemKey || (selectedItem ? getTradeElementKey(selectedItem) : ''),
        item: line.item || '',
        uom: line.uom || selectedItem?.uom || selectedItem?.unit || '',
        quantity: line.quantity ?? line[lineConfig.quantityKey] ?? 1,
        [lineConfig.quantityKey]: line[lineConfig.quantityKey] ?? line.quantity ?? 1
      };
    }));
    setPreview(null);
    setMessage('');
  };

  const updateLine = (id, patch) => setLines(current => current.map(line => line.id === id ? { ...line, ...patch } : line));

  const selectItem = (lineId, item) => {
    const itemName = item ? getTradeElementName(item) : '';
    const selectedPrice = moduleKey === 'purchase-order'
      ? Number(item?.costPrice ?? item?.cost ?? item?.sellingPrice ?? item?.price ?? 0)
      : Number(item?.sellingPrice ?? item?.price ?? item?.costPrice ?? item?.cost ?? 0);
    updateLine(lineId, {
      itemKey: item ? getTradeElementKey(item) : '',
      item: itemName,
      uom: item?.uom || item?.unit || '',
      ...(lineConfig.unitPriceKey ? { [lineConfig.unitPriceKey]: selectedPrice } : {})
    });
  };

  const lineTotal = line => {
    const quantity = Number(line[lineConfig.quantityKey] ?? line.quantity ?? 0);
    const unitPrice = Number(line[lineConfig.unitPriceKey] || 0);
    return Math.max(0, quantity * unitPrice - Number(line[lineConfig.discountKey] || 0) + Number(line[lineConfig.taxKey] || 0));
  };
  const operationTotals = calculateOperationTotals(moduleKey, lines, lineConfig);
  const total = operationTotals.total ?? lines.reduce((sum, line) => sum + lineTotal(line), 0);
  const amountPaid = Math.max(0, Number(editing?.amountPaid || 0));
  const exchangeAmount = Math.max(0, amountPaid - total);
  const formatCurrency = amount => Number(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const readForm = form => Object.fromEntries(new FormData(form).entries());

  const applyReferenceSelection = referenceValue => {
    if (!referenceValue) {
      setEditing(current => ({ ...current }));
      setLines([]);
      return;
    }
    if (moduleKey === 'goods-receiving') {
      const purchase = (data.purchaseOrders || []).find(row =>
        String(row.reference || row.voucherNumber || row.id) === String(referenceValue)
      );
      if (!purchase) { notify('The selected purchase order could not be found.'); return; }
      const sourceLines = Array.isArray(purchase.lines) && purchase.lines.length
        ? purchase.lines
        : [purchase];
      const nextLines = sourceLines.map((line, index) => {
        const name = line.item || purchase.item || '';
        const ordered = Number(line.quantity ?? purchase.quantity ?? 0);
        const received = (data.goodsReceipts || []).reduce((sum, receipt) =>
          sum + ((receipt.purchaseReference || receipt.purchaseOrderReference) === referenceValue
            ? (receipt.lines || [receipt]).filter(receiptLine => (receiptLine.item || receipt.item) === name)
              .reduce((lineSum, receiptLine) => lineSum + Number(receiptLine.receivedQuantity ?? receiptLine.quantity ?? 0)
                - Number(receiptLine.damagedQuantity || 0), 0)
            : 0), 0);
        const remaining = Math.max(0, ordered - received);
        return remaining > 0 ? {
          ...blankLine(),
          id: `po-line-${index}-${Date.now()}`,
          itemKey: line.itemKey || '',
          item: name,
          uom: line.uom || unitForItem(data, name),
          quantity: remaining,
          receivedQuantity: remaining,
          unitCost: Number(line.unitCost ?? purchase.unitCost ?? 0),
          taxRate: Number(line.taxRate ?? purchase.taxRate ?? purchase.tax ?? 0),
          orderedQuantity: ordered,
          previouslyReceivedQuantity: received,
          remainingQuantity: remaining
        } : null;
      }).filter(Boolean);
      if (!nextLines.length) { notify('This purchase order has already been fully received.'); return; }
      setEditing(current => ({
        ...current,
        purchaseReference: referenceValue,
        supplier: purchase.supplier || current.supplier || '',
        store: purchase.store || purchase.warehouse || current.store || '',
        warehouse: purchase.warehouse || purchase.store || ''
      }));
      setLines(nextLines);
      notify('Purchase order details loaded.', 'success');
      return;
    }
    if (moduleKey === 'store-issue') {
      const request = (data.storeRequests || []).find(row =>
        String(row.reference || row.voucherNumber || row.id) === String(referenceValue)
      );
      if (!request) { notify('The selected store request could not be found.'); return; }
      const sourceLines = Array.isArray(request.lines) && request.lines.length ? request.lines : [request];
      const nextLines = sourceLines.map((line, index) => {
        const name = line.item || request.item || '';
        const requested = Number(line.quantity ?? request.quantity ?? 0);
        const issued = (data.storeIssues || []).reduce((sum, issue) =>
          sum + (String(issue.requestReference || issue.reference) === String(referenceValue)
            ? (issue.lines || [issue]).filter(issueLine => (issueLine.item || issue.item) === name)
              .reduce((lineSum, issueLine) => lineSum + Number(issueLine.issuedQuantity ?? issueLine.quantity ?? 0), 0)
            : 0), 0);
        const remaining = Math.max(0, requested - issued);
        return remaining > 0 ? {
          ...blankLine(),
          id: `request-line-${index}-${Date.now()}`,
          item: name,
          uom: line.uom || unitForItem(data, name),
          quantity: remaining,
          issuedQuantity: remaining,
          requestedQuantity: requested,
          previouslyIssuedQuantity: issued,
          remainingQuantity: remaining
        } : null;
      }).filter(Boolean);
      if (!nextLines.length) { notify('This store request has already been fully issued.'); return; }
      setEditing(current => ({
        ...current,
        requestReference: referenceValue,
        department: request.department || current.department || '',
        issuingStore: request.store || request.warehouse || request.requestingStore || current.issuingStore || ''
      }));
      setLines(nextLines);
      notify('Store request details loaded.', 'success');
      return;
    }
    if (moduleKey === 'store-return') {
      const issue = (data.storeIssues || []).find(row =>
        String(row.reference || row.voucherNumber || row.id) === String(referenceValue)
      );
      if (!issue) { notify('The selected store issue could not be found.'); return; }
      const sourceLines = Array.isArray(issue.lines) && issue.lines.length ? issue.lines : [issue];
      const nextLines = sourceLines.map((line, index) => {
        const name = line.item || issue.item || '';
        const issued = Number(line.issuedQuantity ?? line.quantity ?? issue.issuedQuantity ?? issue.quantity ?? 0);
        const returned = (data.storeReturns || []).reduce((sum, transaction) =>
          sum + (String(transaction.issueReference || transaction.originalIssueReference) === String(referenceValue)
            ? (transaction.lines || [transaction]).filter(returnLine => (returnLine.item || transaction.item) === name)
              .reduce((lineSum, returnLine) => lineSum + Number(returnLine.quantity ?? returnLine.returnedQuantity ?? 0), 0)
            : 0), 0);
        const remaining = Math.max(0, issued - returned);
        return remaining > 0 ? {
          ...blankLine(),
          id: `issue-line-${index}-${Date.now()}`,
          item: name,
          uom: line.uom || unitForItem(data, name),
          quantity: remaining,
          issuedQuantity: issued,
          previouslyReturnedQuantity: returned,
          remainingQuantity: remaining
        } : null;
      }).filter(Boolean);
      if (!nextLines.length) { notify('This store issue has already been fully returned.'); return; }
      setEditing(current => ({
        ...current,
        issueReference: referenceValue,
        store: issue.issuingStore || issue.store || issue.warehouse || current.store || ''
      }));
      setLines(nextLines);
      notify('Original issue details loaded.', 'success');
    }
  };

  const openPreview = form => {
    const values = readForm(form);
    const selectedLines = lines.map(line => ({ ...line, quantity: Number(line[lineConfig.quantityKey] ?? line.quantity ?? 0) }));
    if (!selectedLines.length || selectedLines.some(line => !line.item)) {
      notify('Choose a trade element for every line before previewing.');
      return;
    }
    setPreview({
      ...editing,
      ...values,
      voucherNumber: editing.voucherNumber,
      preparedBy: employee.name,
      lines: selectedLines,
      previewTotal: total
    });
    setMessage('');
  };

  const save = event => {
    event.preventDefault();
    const action = editing.id ? 'edit' : 'create';
    if (!hasPermission(username, moduleKey, action)) { notify(`You do not have ${action.toUpperCase()} permission for ${config.title.toLowerCase()}.`); return; }
    const values = readForm(event.currentTarget);
    const existed = Boolean(editing.id);
    const previous = existed ? (data[config.section] || []).find(row => row.id === editing.id) : null;
    const record = {
      ...editing,
      ...values,
      id: editing.id || editing.voucherNumber,
      voucherNumber: editing.voucherNumber || editing.reference,
      reference: editing.voucherNumber || editing.reference,
      preparedBy: employee.name,
      lines: lines.map(line => ({
        ...line,
        quantity: Number(line[lineConfig.quantityKey] ?? line.quantity ?? 0),
        [lineConfig.quantityKey]: Number(line[lineConfig.quantityKey] ?? line.quantity ?? 0),
        ...(lineConfig.unitPriceKey ? { [lineConfig.unitPriceKey]: Number(line[lineConfig.unitPriceKey] || 0) } : {}),
        ...(lineConfig.discountKey ? { [lineConfig.discountKey]: Number(line[lineConfig.discountKey] || 0) } : {}),
        ...(lineConfig.taxKey ? { [lineConfig.taxKey]: Number(line[lineConfig.taxKey] || 0) } : {}),
        uom: line.uom || unitForItem(data, line.item)
      }))
    };
    const firstLine = record.lines[0] || {};
    record.item = firstLine.item || '';
    record.uom = firstLine.uom || '';
    record[lineConfig.quantityKey] = firstLine[lineConfig.quantityKey] ?? firstLine.quantity ?? '';
    if (lineConfig.unitPriceKey) record[lineConfig.unitPriceKey] = firstLine[lineConfig.unitPriceKey];
    if (lineConfig.discountKey) record[lineConfig.discountKey] = firstLine[lineConfig.discountKey];
    if (lineConfig.taxKey) record[lineConfig.taxKey] = firstLine[lineConfig.taxKey];
    (lineConfig.extraFields || []).forEach(([key]) => { record[key] = firstLine[key] ?? 0; });
    record.date = record.date || record.receivingDate || record.issueDate || record.transferDate
      || record.returnDate || record.adjustmentDate || record.consumptionDate || record.orderDate || localVoucherDate();

    if (!record.lines.length) { notify('Add at least one trade element.'); return; }
    for (const [key, label] of config.fields.filter(([, , type]) => type === 'store')) {
      const activeStoreNames = (data.stores || [])
        .filter(store => String(store.status || 'Active').toLowerCase() !== 'inactive')
        .map(store => store.name || store.code || store.id);
      if (!record[key] || (!activeStoreNames.includes(record[key]) && previous?.[key] !== record[key])) {
        notify(`Select an active store for ${label.toLowerCase()}.`);
        return;
      }
    }
    if (config.stockEffect === 'transfer' && record.sourceStore === record.destinationStore) {
      notify('Choose different source and destination stores.');
      return;
    }
    for (const line of record.lines) {
      const registeredItem = items.some(item => (item.name || item.fullName || item.code) === line.item);
      if (!registeredItem) { notify('Choose an active trade element for every line.'); return; }
      const quantity = Number(line[lineConfig.quantityKey] ?? line.quantity);
      if (!Number.isFinite(quantity) || (moduleKey === 'stock-adjustment' ? quantity < 0 : quantity <= 0)) {
        notify(`${lineConfig.quantityLabel} must be ${moduleKey === 'stock-adjustment' ? 'zero or greater' : 'greater than zero'}.`);
        return;
      }
      if (moduleKey === 'goods-receiving' && Number(line.damagedQuantity || 0) > quantity) {
        notify('Damaged quantity cannot exceed the received quantity.');
        return;
      }
      if (lineConfig.unitPriceKey && (!Number.isFinite(Number(line[lineConfig.unitPriceKey])) || Number(line[lineConfig.unitPriceKey]) < 0)) {
        notify('Unit prices must be zero or greater.');
        return;
      }
      if (moduleKey === 'goods-receiving' && record.purchaseReference) {
        const purchase = (data.purchaseOrders || []).find(row =>
          String(row.reference || row.voucherNumber || row.id) === String(record.purchaseReference)
        );
        if (purchase) {
          const ordered = Number((purchase.lines || [purchase]).find(row => (row.item || purchase.item) === line.item)?.quantity
            ?? purchase.quantity ?? 0);
          const previouslyReceived = (data.goodsReceipts || []).reduce((sum, receipt) =>
            String(receipt.purchaseReference || receipt.purchaseOrderReference) === String(record.purchaseReference)
              ? sum + (receipt.lines || [receipt]).filter(receiptLine => (receiptLine.item || receipt.item) === line.item)
                .reduce((lineSum, receiptLine) => lineSum + Number(receiptLine.receivedQuantity ?? receiptLine.quantity ?? 0)
                  - Number(receiptLine.damagedQuantity || 0), 0)
              : sum, 0);
          if (quantity - Number(line.damagedQuantity || 0) > Math.max(0, ordered - previouslyReceived)) {
            notify(`Received quantity for ${line.item} exceeds the remaining purchase order quantity.`);
            return;
          }
        }
      }
      if (moduleKey === 'store-issue' && record.requestReference) {
        const request = (data.storeRequests || []).find(row =>
          String(row.reference || row.voucherNumber || row.id) === String(record.requestReference)
        );
        if (request) {
          const requested = Number((request.lines || [request]).find(row => (row.item || request.item) === line.item)?.quantity
            ?? request.quantity ?? 0);
          const previouslyIssued = (data.storeIssues || []).reduce((sum, issue) =>
            String(issue.requestReference) === String(record.requestReference)
              ? sum + (issue.lines || [issue]).filter(issueLine => (issueLine.item || issue.item) === line.item)
                .reduce((lineSum, issueLine) => lineSum + Number(issueLine.issuedQuantity ?? issueLine.quantity ?? 0), 0)
              : sum, 0);
          if (quantity > Math.max(0, requested - previouslyIssued)) {
            notify(`Issued quantity for ${line.item} exceeds the remaining store request quantity.`);
            return;
          }
        }
      }
      if (moduleKey === 'store-return' && record.issueReference) {
        const issue = (data.storeIssues || []).find(row =>
          String(row.reference || row.voucherNumber || row.id) === String(record.issueReference)
        );
        if (issue) {
          const issued = Number((issue.lines || [issue]).find(row => (row.item || issue.item) === line.item)?.issuedQuantity
            ?? (issue.lines || [issue]).find(row => (row.item || issue.item) === line.item)?.quantity
            ?? issue.issuedQuantity ?? issue.quantity ?? 0);
          const previouslyReturned = (data.storeReturns || []).reduce((sum, transaction) =>
            String(transaction.issueReference || transaction.originalIssueReference) === String(record.issueReference)
              ? sum + (transaction.lines || [transaction]).filter(returnLine => (returnLine.item || transaction.item) === line.item)
                .reduce((lineSum, returnLine) => lineSum + Number(returnLine.quantity ?? 0), 0)
              : sum, 0);
          if (quantity > Math.max(0, issued - previouslyReturned)) {
            notify(`Return quantity for ${line.item} exceeds the remaining issued quantity.`);
            return;
          }
        }
      }
    }
    if (supportsAmountPaid && (!Number.isFinite(amountPaid) || amountPaid < 0)) {
      notify('Amount Paid must be zero or greater.');
      return;
    }
    if (String(record.status || '').toLowerCase() === 'approved'
      && String(previous?.status || '').toLowerCase() !== 'approved'
      && !hasPermission(username, moduleKey, 'approve')) {
      notify('You do not have APPROVE permission for this module.');
      return;
    }
    if (String(record.status || '').toLowerCase() === 'rejected'
      && String(previous?.status || '').toLowerCase() !== 'rejected'
      && !hasPermission(username, moduleKey, 'reject')) {
      notify('You do not have REJECT permission for this module.');
      return;
    }

    if (!existed) {
      const stockStore = config.stockEffect === 'transfer'
        ? record.sourceStore
        : record.store || record.issuingStore || record.sourceStore || 'Main Store';
      if (['issue', 'consume', 'sale', 'transfer'].includes(config.stockEffect)) {
        const requiredByItem = new Map();
        record.lines.forEach(line => {
          const quantity = Number(line.quantity || 0);
          requiredByItem.set(line.item, (requiredByItem.get(line.item) || 0) + quantity);
        });
        for (const [item, quantity] of requiredByItem) {
          if (getStockBalance(item, stockStore) < quantity) {
            notify(`Insufficient stock for ${item} at ${stockStore}. Transaction was not posted.`);
            return;
          }
        }
      }
    }

    const rawTotal = record.lines.reduce((sum, line) => sum + lineTotal(line), 0);
    record.subtotal = record.lines.reduce((sum, line) =>
      sum + Number(line.quantity || 0) * Number(line[lineConfig.unitPriceKey] || 0) - Number(line[lineConfig.discountKey] || 0), 0);
    record.grandTotal = rawTotal;
    if (supportsAmountPaid) {
      record.amountPaid = Math.max(0, Number(record.amountPaid || 0));
      record.exchangeAmount = Math.max(0, record.amountPaid - rawTotal);
    }
    if (moduleKey === 'cash-sales') record.change = Math.max(0, Number(record.amountPaid || 0) - rawTotal);
    if (moduleKey === 'credit-sales') {
      record.outstandingBalance = Math.max(0, rawTotal - Number(record.amountPaid || 0));
      record.creditStatus = record.outstandingBalance <= 0 ? 'Paid' : 'Outstanding';
    }
    if (config.stockEffect === 'adjust') {
      record.difference = record.status === 'Approved'
        ? record.lines.reduce((sum, line) => sum + Number(line.physicalQuantity ?? line.quantity ?? 0) - Number(line.systemQuantity ?? 0), 0)
        : 0;
    }
    record.status = record.status || 'Confirmed';

    if (!existed && config.stockEffect && (config.stockEffect !== 'adjust' || record.status === 'Approved')) {
      applyStockEffect(record, config.stockEffect);
    }
    if (moduleKey === 'sales-return' && record.status === 'Accepted' && previous?.status !== 'Accepted') {
      applyStockEffect(record, 'return');
    }
    updateData(config.section, current => {
      const list = current || [];
      return existed ? list.map(row => row.id === record.id ? record : row) : [record, ...list];
    });
    logActivity(`${existed ? 'Updated' : 'Created'} ${config.title} record`, config.title, existed ? 'Update' : 'Create', record.voucherNumber);
    setEditing(null);
    setLines([]);
    setPreview(null);
    setMessage('');
    setTick(version => version + 1);
  };

  const remove = record => {
    if (!canDelete) { notify(`You do not have Delete permission for ${config.title.toLowerCase()}.`); return; }
    if (!window.confirm(`Delete this ${config.title.toLowerCase()} record?`)) return;
    if (config.stockEffect && !record._stockReversed && (moduleKey !== 'stock-adjustment' || record.status === 'Approved')) {
      reverseStockEffect(record, config.stockEffect);
    }
    if (moduleKey === 'sales-return' && record.status === 'Accepted') reverseStockEffect(record, 'return');
    deleteData(config.section, record.id);
    logActivity(`Deleted ${config.title} record`, config.title, 'Delete', record.voucherNumber || record.reference);
    setTick(version => version + 1);
  };

  const exportExcel = async () => {
    let XLSX;
    try { XLSX = await import('xlsx'); }
    catch (error) { console.error('Excel export module failed to load.', error); notify('Excel export could not be loaded. Please try again.'); return; }
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(records), config.title);
    XLSX.writeFile(workbook, `${config.title}.xlsx`);
  };

  const exportPdf = async () => {
    let jsPDF;
    let autoTable;
    try { [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]); }
    catch (error) { console.error('PDF export modules failed to load.', error); notify('PDF export could not be loaded. Please try again.'); return; }
    const doc = new jsPDF();
    doc.text(`NEXORA - ${config.title}`, 14, 16);
    autoTable(doc, { head: [['Voucher Number', 'Date', 'Trade Elements', 'Status']], body: records.map(row => [
      row.voucherNumber || row.reference, row.date, (row.lines || []).map(line => line.item).join(', '), row.status
    ]), startY: 22 });
    doc.save(`${config.title}.pdf`);
  };

  const lineColumns = [
    { key: 'item', label: 'Trade Element' },
    { key: 'uom', label: 'UOM' },
    { key: lineConfig.quantityKey, label: lineConfig.quantityLabel },
    ...(lineConfig.extraFields || []).map(([key, label]) => ({ key, label })),
    ...(lineConfig.unitPriceKey ? [{ key: lineConfig.unitPriceKey, label: lineConfig.unitPriceKey === 'unitCost' ? 'Unit Cost' : 'Unit Price' }] : []),
    ...(lineConfig.discountKey ? [{ key: lineConfig.discountKey, label: 'Discount' }] : []),
    ...(lineConfig.taxKey ? [{ key: lineConfig.taxKey, label: 'Tax Rate (%)' }] : []),
    ...(lineConfig.unitPriceKey ? [{ key: 'lineTotal', label: 'Line Total' }] : []),
    { key: 'actions', label: 'Actions' }
  ];

  return <div className={`business-voucher-module${editing ? ' is-preparing' : ''}`}>
    <div className="page-heading">
      <div><p>{moduleKey.startsWith('sales') || moduleKey.includes('sales') ? 'Sales' : 'Inventory'}</p><h1>{config.title}<button type="button" className="operation-settings-button" aria-label={`${config.title} settings`} title={`${config.title} settings`} onClick={() => setOperationSettingsOpen(true)}><Settings aria-hidden="true" /></button></h1></div>
      {!editing && <div className="button-row">
        <button disabled={!canExport} onClick={exportPdf}>PDF</button>
        <button disabled={!canExport} onClick={exportExcel}>Excel</button>
        <button disabled={!canPrint} onClick={() => window.print()}>Print</button>
        <button className="primary" disabled={!canCreate} onClick={startNew}>+ New</button>
      </div>}
    </div>
    {message && <div className={`sales-voucher-message ${messageType}`} role={messageType === 'error' ? 'alert' : 'status'}>{message}</div>}
    {!editing && <section className="panel">
      <div className="filter-bar sales-voucher-filter">
        <input placeholder={`Search ${config.title.toLowerCase()}...`} value={search} onChange={event => setSearch(event.target.value)} />
        <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
          <option value="">All statuses</option>
          {['Pending', 'In Progress', 'Completed', 'Confirmed', 'Approved', 'Rejected', 'Accepted', 'Outstanding', 'Paid', 'Cancelled'].map(status => <option key={status}>{status}</option>)}
        </select>
        <button type="button" onClick={() => { setSearch(''); setStatusFilter(''); }}>Clear Filter</button>
      </div>
      <div className="table-wrap">
        <table className="sales-voucher-list">
          <thead><tr><th>Voucher Number</th><th>Date</th><th>Trade Elements</th><th>Prepared By</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{records.map(record => <tr key={record.id || record.voucherNumber}>
            <td>{record.voucherNumber || record.reference}</td>
            <td>{record.date || '—'}</td>
            <td>{(record.lines || (record.item ? [{ item: record.item }] : [])).map(line => line.item).filter(Boolean).join(', ') || '—'}</td>
            <td>{record.preparedBy || '—'}</td>
            <td>{record.status || '—'}</td>
            <td className="sales-voucher-row-actions">
              <button type="button" onClick={() => setPreview({
                ...record,
                voucherNumber: record.voucherNumber || record.reference,
                lines: record.lines || (record.item ? [{ ...record, quantity: record[lineConfig.quantityKey] ?? record.quantity }] : []),
                previewTotal: record.grandTotal
              })}>Preview</button>
              <button type="button" disabled={!canEdit} onClick={() => loadForEdit(record)}>Edit</button>
              <button type="button" className="danger" disabled={!canDelete} onClick={() => remove(record)}>Delete</button>
            </td>
          </tr>)}</tbody>
        </table>
        {!records.length && <div className="empty">No records found.</div>}
      </div>
    </section>}
    {editing && <form className="panel sales-voucher-editor business-voucher-editor" onSubmit={save}>
        <div className="sales-voucher-editor-toolbar">
          <button type="button" onClick={() => { setEditing(null); setLines([]); }} aria-label="Close voucher editor">×</button>
        </div>
        <div className={`form-grid sales-voucher-header transaction-header-grid${moduleKey === 'cash-sales' ? ' cash-sales-voucher-header' : ''}`}>
          <label>Voucher Number<input value={editing.voucherNumber || ''} readOnly /></label>
          <label>Voucher Date<input name="date" type="date" defaultValue={editing.date || localVoucherDate()} required /></label>
          {[partyField, paymentMethodField].filter(Boolean).map(([key, label, type]) => <Field
            key={key}
            name={key}
            label={label}
            type={type}
            value={editing[key] || ''}
            data={data}
          />)}
          {remarksField
            ? <Field key={remarksField[0]} name={remarksField[0]} label={remarksField[1]} type="text" value={editing[remarksField[0]] || ''} data={data} className="remarks-header" />
            : <label className="remarks-header">Remarks<input name="remarks" type="text" defaultValue={editing.remarks || ''} /></label>}
          {dueDateField && <Field
            key={dueDateField[0]}
            name={dueDateField[0]}
            label={dueDateField[1]}
            type={dueDateField[2]}
            value={editing[dueDateField[0]] || ''}
            data={data}
            className="due-date-header"
          />}
          {additionalHeaderFields.filter(([key]) => key !== 'dueDate').map(([key, label, type]) => {
            if (key === 'purchaseReference') {
              const options = (data.purchaseOrders || [])
                .filter(record => String(record.status || '').toLowerCase() !== 'received' && String(record.status || '').toLowerCase() !== 'cancelled')
                .map(record => ({ value: record.reference || record.voucherNumber || record.id, label: record.reference || record.voucherNumber || record.id }))
                .filter(option => option.value);
              return <SearchableReferenceField key={key} label={label} name={key} value={editing[key] || ''} options={options} onSelect={applyReferenceSelection} />;
            }
            if (key === 'requestReference') {
              const options = (data.storeRequests || [])
                .filter(record => !['Rejected', 'Cancelled', 'Completed', 'Fully Issued'].includes(record.status))
                .map(record => ({ value: record.reference || record.voucherNumber || record.id, label: record.reference || record.voucherNumber || record.id }))
                .filter(option => option.value);
              return <SearchableReferenceField key={key} label={label} name={key} value={editing[key] || ''} options={options} onSelect={applyReferenceSelection} />;
            }
            if (key === 'issueReference') {
              const options = (data.storeIssues || [])
                .filter(record => String(record.status || '').toLowerCase() !== 'cancelled')
                .map(record => ({ value: record.reference || record.voucherNumber || record.id, label: record.reference || record.voucherNumber || record.id }))
                .filter(option => option.value);
              return <SearchableReferenceField key={key} label={label} name={key} value={editing[key] || ''} options={options} onSelect={applyReferenceSelection} />;
            }
            return <Field key={key} name={key} label={label} type={type} value={editing[key] || ''} data={data} />;
          })}
        </div>
        <VoucherItemEntry
          items={items}
          lines={lines}
          onChangeLines={setLines}
          moduleKey={moduleKey}
          lineConfig={lineConfig}
          data={data}
          editing={editing}
          disabled={editing.id ? !canEdit : !canCreate}
          stockFor={(itemName, storeName) => getStockBalance(itemName, storeName)}
          formatCurrency={formatCurrency}
          notify={notify}
        />
        <div className="sales-voucher-footer">
          <div className="sales-voucher-actions">
            <button type="button" onClick={event => openPreview(event.currentTarget.form)}>See Preview</button>
            <button type="button" onClick={() => setEditing(null)}>Cancel</button>
            <button className="primary" disabled={editing.id ? !canEdit : !canCreate}>Save</button>
          </div>
          {lineConfig.unitPriceKey ? <dl className="sales-voucher-totals">
            <div><dt>Subtotal</dt><dd>{formatCurrency(operationTotals.subtotal)}</dd></div>
            {lineConfig.discountKey && <div><dt>Discount</dt><dd>{formatCurrency(operationTotals.discount)}</dd></div>}
            {lineConfig.taxKey && <div><dt>Tax</dt><dd>{formatCurrency(operationTotals.tax)}</dd></div>}
            <div className="total"><dt>Total</dt><dd>{formatCurrency(operationTotals.total)}</dd></div>
            {supportsAmountPaid && <>
              <div className="amount-paid-row"><dt>Amount Paid</dt><dd><input
                aria-label="Amount Paid"
                type="number"
                min="0"
                step="any"
                value={editing.amountPaid ?? 0}
                onChange={event => setEditing(current => ({ ...current, amountPaid: Math.max(0, Number(event.target.value || 0)) }))}
              /></dd></div>
              <div className="exchange-amount-row"><dt>Exchange Amount</dt><dd>{formatCurrency(exchangeAmount)}</dd></div>
            </>}
          </dl> : operationTotals.quantity != null && <dl className="sales-voucher-totals">
            <div><dt>{moduleKey === 'stock-adjustment' ? 'Difference' : 'Total Quantity'}</dt><dd>{moduleKey === 'stock-adjustment' ? operationTotals.difference : operationTotals.quantity}</dd></div>
          </dl>}
        </div>
      </form>}
    {operationSettingsOpen && <OperationSettingsModal
      moduleKey={moduleKey}
      title={config.title}
      data={data}
      onClose={() => setOperationSettingsOpen(false)}
    />}
    {preview && <VoucherPreview
      title={config.title}
      voucherNumber={preview.voucherNumber || preview.reference}
      companyName={data.company?.name}
      company={data.company}
      preparedBy={preview.preparedBy || employee.name}
      partyLabel={partyField?.[1]}
      partyName={partyField ? preview[partyField[0]] : ''}
      fields={[
        ...config.fields.filter(([key]) => !lineFieldKeys.has(key)).map(([key, label]) => ({ label, value: preview[key] })),
        ...(!remarksField ? [{ label: 'Remarks', value: preview.remarks }] : []),
        { label: 'Voucher Date', value: preview.date }
      ]}
      columns={[
        { key: 'item', label: 'Trade Element' },
        { key: 'uom', label: 'UOM' },
        { key: lineConfig.quantityKey, label: lineConfig.quantityLabel },
        ...(lineConfig.extraFields || []).map(([key, label]) => ({ key, label })),
        ...(lineConfig.unitPriceKey ? [{ key: lineConfig.unitPriceKey, label: lineConfig.unitPriceKey === 'unitCost' ? 'Unit Cost' : 'Unit Price' }] : []),
        ...(lineConfig.discountKey ? [{ key: lineConfig.discountKey, label: 'Discount' }] : []),
        ...(lineConfig.taxKey ? [{ key: lineConfig.taxKey, label: 'Tax Rate (%)' }] : []),
        ...(lineConfig.unitPriceKey ? [{ key: 'lineTotal', label: 'Line Total', render: line => formatCurrency(lineTotal(line)) }] : [])
      ]}
      lines={preview.lines || []}
      total={preview.previewTotal ?? preview.grandTotal}
      landscape={lineColumns.length > 7}
      summary={[
        ...(lineConfig.unitPriceKey ? [
          { label: 'Subtotal', value: formatCurrency(preview.subtotal ?? preview.previewTotal ?? preview.grandTotal ?? 0) },
          ...(lineConfig.discountKey ? [{ label: 'Discount', value: formatCurrency(preview.lines?.reduce((sum, line) => sum + Number(line[lineConfig.discountKey] || 0), 0) || 0) }] : []),
          ...(lineConfig.taxKey ? [{ label: 'Tax', value: formatCurrency(preview.lines?.reduce((sum, line) => sum + Number(line[lineConfig.taxKey] || 0), 0) || 0) }] : []),
          { label: 'Total', value: formatCurrency(preview.previewTotal ?? preview.grandTotal ?? 0), emphasized: true },
          ...(supportsAmountPaid ? [
            { label: 'Amount Paid', value: formatCurrency(preview.amountPaid ?? 0) },
            { label: 'Exchange Amount', value: formatCurrency(preview.exchangeAmount ?? Math.max(0, Number(preview.amountPaid ?? 0) - Number(preview.previewTotal ?? preview.grandTotal ?? 0))), emphasized: true }
          ] : [])
        ] : [
          { label: moduleKey === 'stock-adjustment' ? 'Difference' : 'Total Quantity', value: moduleKey === 'stock-adjustment'
            ? String(preview.lines?.reduce((sum, line) => sum + Number(line.physicalQuantity ?? 0) - Number(line.systemQuantity ?? 0), 0) || 0)
            : String(preview.lines?.reduce((sum, line) => sum + Number(line[lineConfig.quantityKey] ?? line.quantity ?? 0), 0) || 0),
            emphasized: true }
        ])
      ]}
      formatCurrency={formatCurrency}
      onClose={() => setPreview(null)}
      canPrint={canPrint}
    />}
  </div>;
}

function reverseStockEffect(record,effect){
  if(!effect)return;
  const data=getData();
  const adjust=(item,store,delta)=>{
    const list=data.stockBalances||[];
    const index=list.findIndex(row=>row.item===item&&row.store===store);
    if(index>=0) list[index]={...list[index],quantity:Number(list[index].quantity||0)+delta};
    else list.push({id:generateReferenceNumber('BAL'),item,store,quantity:delta});
  };
  const lines=record.lines?.length?record.lines:[record];
  const movements=[];
  lines.forEach(line=>{
    const item=line.item||record.item||record.name;
    const q=Number(line.quantity||line.receivedQuantity||line.issuedQuantity||record.quantity||record.receivedQuantity||record.issuedQuantity||0);
    const store=record.store||record.issuingStore||record.sourceStore||'Main Store';
    if(effect==='receive'||effect==='opening') adjust(item,store,-(q-Number(line.damagedQuantity??record.damagedQuantity??0)));
    if(effect==='issue'||effect==='consume'||effect==='sale') adjust(item,store,q);
    if(effect==='return') adjust(item,store,-q);
    if(effect==='transfer'){adjust(item,record.sourceStore,q);adjust(item,record.destinationStore,-q);}
    if(effect==='adjust') adjust(item,store,-(Number(line.physicalQuantity??record.physicalQuantity??q)-Number(line.systemQuantity??record.systemQuantity??0)));
    const reversedBalance=(data.stockBalances||[]).find(row=>row.item===item&&row.store===store)?.quantity||0;
    movements.push({id:generateReferenceNumber('MOV'),date:new Date().toISOString().slice(0,10),reference:record.reference||record.id,item,uom:line.uom||record.uom||unitForItem(data,item),store,description:`Reversal: ${effect}`,received:0,issued:0,balance:reversedBalance});
  });
  data.stockMovements=[...movements,...(data.stockMovements||[])];
  saveData(data);
}

function applyStockEffect(record,effect){
  if(!effect)return;
  const data=getData();
  let bal=data.stockBalances||[];
  const set=(item,storeName,delta)=>{
    const idx=bal.findIndex(b=>b.item===item&&b.store===storeName);
    if(idx>=0)bal[idx]={...bal[idx],quantity:Number(bal[idx].quantity||0)+delta};
    else bal.push({id:generateReferenceNumber('BAL'),item,store:storeName,quantity:delta});
  };
  const lines=record.lines?.length?record.lines:[record];
  const movements=[];
  lines.forEach(line=>{
    const item=line.item||record.item||record.name;
    const q=Number(line.quantity||line.receivedQuantity||line.issuedQuantity||record.quantity||record.receivedQuantity||record.issuedQuantity||0);
    const store=record.store||record.issuingStore||record.sourceStore||'Main Store';
    const accepted=effect==='receive'?q-Number(line.damagedQuantity??record.damagedQuantity??0):q;
    if(effect==='receive'||effect==='opening')set(item,store,accepted);
    if(effect==='issue'||effect==='consume')set(item,store,-q);
    if(effect==='return')set(item,store,q);
    if(effect==='sale')set(item,store,-q);
    if(effect==='transfer'){set(item,record.sourceStore,-q);set(item,record.destinationStore,q);}
    if(effect==='adjust')set(item,store,Number(line.physicalQuantity??record.physicalQuantity??q)-Number(line.systemQuantity??record.systemQuantity??0));
    if(effect==='transfer'){
      movements.push({id:generateReferenceNumber('MOV'),date:record.date||new Date().toISOString().slice(0,10),reference:record.reference||record.id,item,uom:line.uom||record.uom||unitForItem(data,item),store:record.sourceStore,description:'transfer-out',received:0,issued:q,balance:0});
      movements.push({id:generateReferenceNumber('MOV'),date:record.date||new Date().toISOString().slice(0,10),reference:record.reference||record.id,item,uom:line.uom||record.uom||unitForItem(data,item),store:record.destinationStore,description:'transfer-in',received:q,issued:0,balance:0});
    } else {
      movements.push({id:generateReferenceNumber('MOV'),date:record.date||new Date().toISOString().slice(0,10),reference:record.reference||record.id,item,uom:line.uom||record.uom||unitForItem(data,item),store,description:effect,received:accepted>0&&['receive','opening','return','transfer'].includes(effect)?accepted:0,issued:effect==='issue'||effect==='consume'||effect==='sale'?q:0,balance:0});
    }
  });
  movements.forEach(movement=>{
    movement.balance=bal.find(balance=>balance.item===movement.item&&balance.store===movement.store)?.quantity||0;
  });
  data.stockBalances=bal;
  data.stockMovements=[...movements,...(data.stockMovements||[])];
  saveData(data);
}

function Field({name,label,type='',value,data,className='' }){
  if(type==='payment-method') return <label className={className}>{label}<select name={name} defaultValue={value || 'Cash'}>{ETHIOPIAN_PAYMENT_METHODS.map(method=><option key={method}>{method}</option>)}</select></label>;
  if(type?.startsWith('select:')) return <label className={className}>{label}<select name={name} defaultValue={value}>{type.slice(7).split(',').map(v=><option key={v}>{v}</option>)}</select></label>;
  if(type==='store'){
    const activeStores=(data.stores||[]).filter(store=>String(store.status||'Active').toLowerCase()!=='inactive');
    const options=activeStores.map(store=>store.name||store.code||store.id).filter(Boolean);
    if(value&&!options.includes(value)) options.unshift(value);
    return <label className={className}>{label}<select name={name} defaultValue={value}><option value="">Select active store...</option>{options.map(option=><option key={option}>{option}</option>)}</select></label>;
  }
  if(type==='item'||type==='customer'||type==='supplier'||type==='employee'){
    const section=type==='item'?['items','products']:type==='customer'?['customers']:type==='supplier'?['suppliers']:['employees'];
    const options=[].concat(...section.map(s=>data[s]||[])).filter(option =>
      String(option.state || option.status || 'Active').toLowerCase() !== 'inactive'
      || (type === 'item' && (option.name || option.fullName || option.code) === value)
    ).filter(option => {
      if (type !== 'item') return true;
      const unitName = option.uom || option.unit || '';
      const unit = (data.miscLibraries?.unitsOfMeasurement || []).find(record =>
        [record.name, record.code, record.symbol].filter(Boolean).includes(unitName)
      );
      return String(unit?.status || 'Active').toLowerCase() !== 'inactive'
        || (option.name || option.fullName || option.code) === value;
    });
    return <label className={className}>{label}<select name={name} defaultValue={value}><option value="">Select...</option>{options.map((o,i)=><option key={o.id||i} value={o.name||o.fullName||o.code}>{o.name||o.fullName||o.code}</option>)}</select></label>;
  }
  return <label className={className}>{label}<input name={name} type={type||'text'} defaultValue={value}/></label>;
}

function SimpleInbox({type,onChange}) {
  const data=getData();
  const [text,setText]=useState('');
  const rows=data[type]||[];
  const create=e=>{e.preventDefault(); updateData(type,[{id:generateReferenceNumber(type[0].toUpperCase()),subject:type==='messages'?text:'Local notification',body:type==='messages'?text:'Important application reminder',date:new Date().toISOString(),read:false},...rows]);setText('');onChange();logActivity(`${type==='messages'?'Message':'Notification'} created`,type==='messages'?'Messages':'Notifications','Create')};
  const markRead=row=>{updateData(type,(rows||[]).map(r=>r.id===row.id?{...r,read:true}:r));onChange()};
  return <div><div className="page-heading"><div><p>Communication</p><h1>{type==='messages'?'Messages':'Notifications'}</h1></div></div><section className="panel"><form className="filter-bar" onSubmit={create}><input required placeholder={type==='messages'?'New demonstration message':'New reminder'} value={text} onChange={e=>setText(e.target.value)}/><button className="primary">Create</button></form><div className="message-list">{rows.map(r=><button className={`message-row ${r.read?'':'unread'}`} key={r.id} onClick={()=>markRead(r)}><span>{r.subject?.[0]||'N'}</span><div><b>{r.subject}</b><small>{r.body}</small></div><time>{r.date?.slice(0,10)}</time></button>)}</div>{!rows.length&&<div className="empty">No {type}</div>}</section></div>
}

function SettingsPanel(){
  const data=getData();
  const session=getSession();
  const [company,setCompany]=useState({...data.company});
  const [settings,setSettings]=useState({
    ...data.settings,
    passwordPolicy:getPasswordPolicy(data.settings)
  });
  const [departments,setDepartments]=useState(getActiveDepartments(data));
  const [newDepartment,setNewDepartment]=useState('');
  const [message,setMessage]=useState('');
  const [messageType,setMessageType]=useState('error');
  const notify=(text,type='error')=>{setMessage(text);setMessageType(type)};
  const addDepartment=()=>{
    const name=newDepartment.trim();
    if(!name){notify('Enter a department name.');return;}
    if(departments.some(department=>department.toLowerCase()===name.toLowerCase())){notify('That department already exists.');return;}
    setDepartments([...departments,name]);
    setNewDepartment('');
    notify('Department added. Save settings to apply the change.','success');
  };
  const removeDepartment=name=>{
    const latest=getData();
    const assigned=(latest.employees||[]).some(employee=>employee.department===name)
      || (latest.users||[]).some(user=>user.department===name);
    if(assigned){notify('This department is assigned to a user or employee and cannot be removed.');return;}
    setDepartments(current=>current.filter(department=>department!==name));
    notify('Department removed. Save settings to apply the change.','success');
  };
  const save=e=>{
    e.preventDefault();
    if(!company.name?.trim()){notify('Company / Organization Name is required.');return;}
    const latest=getData();
    const normalizedDepartments=[...new Set(departments.map(department=>department.trim()).filter(Boolean))];
    if(!normalizedDepartments.length){notify('Add at least one department.');return;}
    const normalizedPolicy=getPasswordPolicy({passwordPolicy:settings.passwordPolicy});
    const savedSettings={
      ...latest.settings,
      ...settings,
      departments:normalizedDepartments,
      passwordPolicy:normalizedPolicy
    };
    saveData({
      ...latest,
      company:{...company,name:company.name.trim(),branch:company.branch.trim()},
      settings:savedSettings
    });
    setDepartments(normalizedDepartments);
    setSettings(savedSettings);
    notify('Application settings saved.','success');
    logActivity('Application settings updated','Settings','Update');
  };
  if(session?.role!=='System Administrator') {
    return <div><div className="page-heading"><div><p>Configuration</p><h1>Application Settings</h1></div></div><section className="panel"><div className="error-banner" role="alert">Only a System Administrator can manage application settings.</div></section></div>;
  }
  return <div className="settings-page">
    <div className="page-heading"><div><p>Configuration</p><h1>Application Settings</h1></div></div>
    <form className="settings-form" onSubmit={save}>
      <section className="panel settings-section">
        <div className="panel-head"><div><h2>Company profile</h2><p>Organization details shown throughout NEXORA.</p></div></div>
        <div className="form-grid">
          <label>Company / Organization Name<input required value={company.name||''} onChange={e=>setCompany({...company,name:e.target.value})}/></label>
          <label>Business Branch<input value={company.branch||''} onChange={e=>setCompany({...company,branch:e.target.value})}/></label>
          <label>Phone<input type="tel" value={company.phone||''} onChange={e=>setCompany({...company,phone:e.target.value})}/></label>
          <label>Email<input type="email" value={company.email||''} onChange={e=>setCompany({...company,email:e.target.value})}/></label>
          <label>Website<input type="url" value={company.website||''} onChange={e=>setCompany({...company,website:e.target.value})}/></label>
          <label>Tax Identification Number<input value={company.taxId||''} onChange={e=>setCompany({...company,taxId:e.target.value})}/></label>
          <label className="settings-wide-field">Address<textarea value={company.address||''} onChange={e=>setCompany({...company,address:e.target.value})}/></label>
        </div>
      </section>
      <section className="panel settings-section">
        <div className="panel-head"><div><h2>Departments</h2><p>Manage departments used when assigning employee and user accounts.</p></div></div>
        <div className="settings-department-editor">
          <div className="filter-bar"><input aria-label="New department name" placeholder="Department name" value={newDepartment} onChange={e=>setNewDepartment(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addDepartment()}}}/><button type="button" onClick={addDepartment}>Add Department</button></div>
          <ul className="settings-department-list">{departments.map(department=><li key={department}><span>{department}</span><button type="button" className="danger" onClick={()=>removeDepartment(department)}>Remove</button></li>)}</ul>
        </div>
      </section>
      <section className="panel settings-section">
        <div className="panel-head"><div><h2>Preferences & security</h2><p>Set calendar display and minimum password requirements for new or changed passwords.</p></div></div>
        <div className="form-grid">
          <label>Calendar display<select value={settings.calendarMode||'both'} onChange={e=>setSettings({...settings,calendarMode:e.target.value})}><option value="both">Gregorian and Ethiopian</option><option value="gc">Gregorian</option><option value="ec">Ethiopian</option></select></label>
          <label>Minimum password length<input type="number" min="8" max="64" value={settings.passwordPolicy.minLength} onChange={e=>setSettings({...settings,passwordPolicy:{...settings.passwordPolicy,minLength:e.target.value}})}/></label>
        </div>
        <div className="settings-checkboxes">
          {[['requireUppercase','Require an uppercase letter'],['requireNumber','Require a number'],['requireSymbol','Require a symbol']].map(([key,label])=><label key={key}><input type="checkbox" checked={!!settings.passwordPolicy[key]} onChange={e=>setSettings({...settings,passwordPolicy:{...settings.passwordPolicy,[key]:e.target.checked}})}/>{label}</label>)}
        </div>
      </section>
      {message&&<div className={`${messageType}-banner`} role="status">{message}</div>}
      <div className="form-actions"><button className="primary">Save Settings</button></div>
    </form>
  </div>
}

export function BackupPanel({ moduleId = 'backup' }){
  const [result,setResult]=useState('');
  const username=getSession()?.username;
  const canExport=hasPermission(username,moduleId,'export');
  const canManage=hasPermission(username,moduleId,'manage');
  const canDelete=hasPermission(username,moduleId,'delete');
  const exportBackup=()=>{
    if(!canExport){setResult('You do not have Export permission.');return;}
    const blob=new Blob([JSON.stringify(getData(),null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`nexora-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);setResult('Backup downloaded.');
  };
  const importBackup=e=>{
    if(!canManage){setResult('You do not have Manage permission to restore backups.');return;}
    const file=e.target.files?.[0];if(!file)return;
    const reader=new FileReader();reader.onerror=()=>setResult('Could not read the backup file. Please try again.');reader.onload=()=>{
      try{
        const parsed=JSON.parse(reader.result);if(!parsed||typeof parsed!=='object'||!parsed.company||!Array.isArray(parsed.users))throw new Error('Invalid structure');
        if(!window.confirm('Restore this backup? Existing application data will be replaced.'))return;
        saveData(parsed);setResult('Backup restored successfully.');window.location.reload();
      }catch(err){setResult('Invalid backup file: '+err.message)}
    };reader.readAsText(file);
  };
  const clearAll=()=>{if(!canDelete||!canManage){setResult('You do not have Manage and Delete permission to clear demo data.');return;}if(!window.confirm('Clear all demo data? This cannot be undone.'))return;clearData();setResult('All demo data cleared.');window.location.reload()};
  return <div><div className="page-heading"><div><p>System</p><h1>Backup & Restore</h1></div></div><section className="panel backup-panel">{result&&<div className={result.startsWith('You do not have')||result.startsWith('Invalid backup')||result.startsWith('Could not read')?'error-banner':'success-banner'} role="status">{result}</div>}<div className="backup-card"><b>Export backup</b><p>Download all NEXORA data as a JSON file.</p><button className="primary" disabled={!canExport} onClick={exportBackup}>Export Backup</button></div><div className="backup-card"><b>Import backup</b><p>Restore a previously exported backup.</p><label className="file-button">Import Backup<input type="file" accept=".json,application/json" disabled={!canManage} onChange={importBackup}/></label></div><div className="backup-card danger-card"><b>Clear all demo data</b><p>Requires Manage and Delete permissions.</p><button className="danger" disabled={!canDelete||!canManage} onClick={clearAll}>Clear All Demo Data</button></div></section></div>
}

const stockReportTabs = [
  ['Stock Balance', 'report-stock-balance'],
  ['Bin Cards', 'report-bin-cards'],
  ['Stock Ledger', 'report-stock-ledger'],
  ['Minimum Stock', 'report-minimum-stock'],
  ['Expiry Report', 'report-expiry'],
  ['Beginning Balance', 'report-beginning-balance']
];

function StocksReport(){
  const [activeReport,setActiveReport]=useState(stockReportTabs[0][1]);
  return <div>
    <div className="page-heading"><div><p>Inventory Reports</p><h1>Stocks Report</h1></div></div>
    <nav className="stock-report-tabs" aria-label="Inventory report tabs">
      {stockReportTabs.map(([label,key])=><button key={key} className={activeReport===key?'active':''} onClick={()=>setActiveReport(key)}>{label}</button>)}
    </nav>
    <Reports key={activeReport} keyName={activeReport}/>
  </div>;
}

const salesReportTabs = [
  ['Sales Dashboard', 'report-sales-dashboard'],
  ['Consolidated Sales Report', 'report-consolidated-sales'],
  ['Daily Sales Report', 'report-daily-sales'],
  ['Monthly Sales Report', 'report-monthly-sales'],
  ['Annual Sales Report', 'report-annual-sales'],
  ['Customer Sales Report', 'report-customer-sales'],
  ['Product Sales Report', 'report-product-sales'],
  ['Sales Performance Report', 'report-sales-performance']
];

const salesTransactionTabs = [
  ['Cash Sales', 'report-cash-sales'],
  ['Credit Sales', 'report-credit-sales'],
  ['Sales Returns', 'report-sales-return']
];

function SalesReportView({ keyName }) {
  const data = useMemo(() => getData(), [keyName]);
  const [previewOpen,setPreviewOpen]=useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [period, setPeriod] = useState('all');
  const [salesType, setSalesType] = useState(
    keyName === 'report-cash-sales' ? 'Cash' : keyName === 'report-credit-sales' ? 'Credit' : 'All'
  );
  const [customerFilter, setCustomerFilter] = useState('');
  const [businessFilter, setBusinessFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [voucherFilter, setVoucherFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortKey, setSortKey] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);

  const baseCurrency = (data.miscLibraries?.currencies || []).find(currency => currency.isBaseCurrency && currency.status !== 'Inactive')
    || (data.miscLibraries?.currencies || [])[0];
  const formatCurrency = value => {
    const formatted = Number(value || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    if (baseCurrency?.symbol) return `${baseCurrency.symbol}${baseCurrency.symbol.length === 1 ? ' ' : ' '}${formatted}`;
    return baseCurrency?.code ? `${baseCurrency.code} ${formatted}` : formatted;
  };

  const normalizeTransactions = () => {
    const normalize = (row, type) => {
      const lines = Array.isArray(row.lines) && row.lines.length
        ? row.lines
        : [{ item: row.item || '—', uom: row.uom || '', quantity: row.quantity, unitPrice: row.unitPrice, discount: row.discount, tax: row.tax }];
      const total = Number(row.grandTotal ?? row.totalAmount ?? row.previewTotal ?? 0);
      const paid = type === 'Credit'
        ? Number(row.amountPaid ?? 0)
        : Number(row.amountPaid ?? total);
      return lines.map((line, index) => ({
        id: `${row.id || row.reference || row.voucherNumber || 'sale'}-${index}`,
        voucherNumber: row.voucherNumber || row.reference || row.id || '—',
        date: row.date || row.salesDate || '',
        dueDate: row.dueDate || '',
        salesType: type,
        business: row.business || row.branch || data.company?.branch || 'Main Business',
        customer: row.customer || 'Walk-in',
        paymentMethod: row.paymentMethod || (type === 'Cash' ? 'Cash' : 'Credit'),
        item: line.item || line.itemName || '—',
        quantity: Number(line.quantity ?? 0),
        uom: line.uom || '',
        unitPrice: Number(line.unitPrice ?? line.unitCost ?? 0),
        discount: Number(line.discount ?? 0),
        tax: Number(line.tax ?? line.taxAmount ?? 0),
        total: index === 0 ? total : 0,
        amountPaid: index === 0 ? paid : 0,
        outstanding: type === 'Credit' ? Math.max(0, total - paid) : 0,
        status: row.status || (type === 'Credit' ? (Math.max(0, total - paid) > 0 ? 'Outstanding' : 'Paid') : 'Confirmed')
      }));
    };
    const salesTransactions = [
      ...(data.sales || []).map(row => normalize(row, 'Cash')).flat(),
      ...(data.creditSales || []).map(row => normalize(row, 'Credit')).flat()
    ];
    const adjustmentTransactions = (data.salesAdjustments || []).map((row, index) => ({
      id: `adjustment-${row.id || row.salesReference || index}`,
      voucherNumber: row.salesReference || row.reference || row.id || `ADJ-${index + 1}`,
      date: row.adjustmentDate || row.date || '',
      dueDate: '',
      salesType: 'All',
      business: row.business || row.branch || data.company?.branch || 'Main Business',
      customer: row.customer || '—',
      paymentMethod: row.paymentMethod || 'Adjustment',
      item: row.item || '—',
      quantity: Number(row.quantity ?? 0),
      uom: '',
      unitPrice: 0,
      discount: 0,
      tax: 0,
      total: Number(row.previousAmount ?? 0),
      grossSales: Number(row.previousAmount ?? 0),
      salesReturn: 0,
      salesAdjustment: Number(row.adjustedAmount ?? 0),
      netSales: Number(row.adjustedAmount ?? 0),
      amountPaid: 0,
      outstanding: 0,
      status: row.status || 'Pending'
    }));
    const returnTransactions = (data.salesReturns || []).map((row, index) => ({
      id: `return-${row.id || row.salesReference || index}`,
      voucherNumber: row.salesReference || row.reference || row.id || `RET-${index + 1}`,
      date: row.returnDate || row.date || '',
      dueDate: '',
      salesType: 'All',
      business: row.business || row.branch || data.company?.branch || 'Main Business',
      customer: row.customer || 'Walk-in',
      paymentMethod: row.paymentMethod || 'Return',
      item: row.item || '—',
      quantity: Number(row.quantity ?? 0),
      uom: '',
      unitPrice: 0,
      discount: 0,
      tax: 0,
      total: Number(row.refundAmount ?? 0),
      grossSales: 0,
      salesReturn: Number(row.refundAmount ?? 0),
      salesAdjustment: 0,
      netSales: -Number(row.refundAmount ?? 0),
      amountPaid: 0,
      outstanding: 0,
      status: row.status || 'Pending'
    }));
    return [...salesTransactions, ...adjustmentTransactions, ...returnTransactions];
  };

  const transactions = normalizeTransactions();
  const customers = [...new Set(transactions.map(row => row.customer).filter(Boolean))].sort();
  const businesses = [...new Set(transactions.map(row => row.business).filter(Boolean))].sort();
  const products = [...new Set(transactions.map(row => row.item).filter(Boolean))].sort();
  const paymentMethods = [...new Set(transactions.map(row => row.paymentMethod).filter(Boolean))].sort();

  const inPeriod = date => {
    if (!date) return false;
    const target = new Date(`${String(date).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(target.getTime())) return false;
    if (period === 'all') return true;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (period === 'today') return target.getTime() === today.getTime();
    if (period === 'week') {
      const start = new Date(today);
      start.setDate(today.getDate() - today.getDay());
      return target >= start && target <= today;
    }
    if (period === 'month') return target.getFullYear() === today.getFullYear() && target.getMonth() === today.getMonth();
    if (period === 'year') return target.getFullYear() === today.getFullYear();
    return true;
  };

  const filtered = transactions.filter(row => {
    const date = String(row.date).slice(0, 10);
    return (!from || date >= from)
      && (!to || date <= to)
      && inPeriod(date)
      && (salesType === 'All' || row.salesType === salesType)
      && (!businessFilter || row.business === businessFilter)
      && (!customerFilter || row.customer === customerFilter)
      && (!productFilter || row.item === productFilter)
      && (!voucherFilter || row.voucherNumber.toLowerCase().includes(voucherFilter.trim().toLowerCase()))
      && (!paymentFilter || row.paymentMethod === paymentFilter)
      && (!statusFilter || row.status.toLowerCase() === statusFilter.toLowerCase());
  });

  const totals = filtered.reduce((sum, row) => {
    sum.sales += row.total;
    sum.cash += row.salesType === 'Cash' ? row.total : 0;
    sum.credit += row.salesType === 'Credit' ? row.total : 0;
    sum.discount += row.discount;
    sum.tax += row.tax;
    sum.returns += Number(row.salesReturn || 0);
    sum.adjustments += Number(row.salesAdjustment || 0);
    sum.netSales += row.netSales != null
      ? Number(row.netSales)
      : Number(row.total || 0) - Number(row.salesReturn || 0) - Number(row.salesAdjustment || 0);
    sum.collected += row.salesType === 'Cash' ? row.amountPaid : row.amountPaid;
    sum.outstanding += row.outstanding;
    return sum;
  }, { sales: 0, cash: 0, credit: 0, discount: 0, tax: 0, returns: 0, adjustments: 0, netSales: 0, collected: 0, outstanding: 0 });
  const transactionCount = new Set(filtered.map(row => row.voucherNumber)).size;

  const aging = [
    { label: 'Current', value: 0 },
    { label: '1-30 Days', value: 0 },
    { label: '31-60 Days', value: 0 },
    { label: '61-90 Days', value: 0 },
    { label: 'Over 90 Days', value: 0 }
  ];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  transactions.filter(row => row.salesType === 'Credit' && row.outstanding > 0).forEach(row => {
    const due = row.dueDate ? new Date(`${String(row.dueDate).slice(0, 10)}T00:00:00`) : null;
    if (!due || Number.isNaN(due.getTime()) || due >= today) aging[0].value += row.outstanding;
    else {
      const days = Math.floor((today - due) / 86400000);
      if (days <= 30) aging[1].value += row.outstanding;
      else if (days <= 60) aging[2].value += row.outstanding;
      else if (days <= 90) aging[3].value += row.outstanding;
      else aging[4].value += row.outstanding;
    }
  });

  const sorted = [...filtered].sort((a, b) => {
    const av = a[sortKey] ?? '';
    const bv = b[sortKey] ?? '';
    const result = typeof av === 'number' && typeof bv === 'number'
      ? av - bv
      : String(av).localeCompare(String(bv));
    return sortDir === 'asc' ? result : -result;
  });
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const cashVsCredit = [
    { name: 'Cash', value: totals.cash },
    { name: 'Credit', value: totals.credit }
  ];
  const trendMap = new Map();
  filtered.forEach(row => {
    const key = String(row.date).slice(0, 10);
    if (key) trendMap.set(key, (trendMap.get(key) || 0) + row.total);
  });
  const dailyTrend = [...trendMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }));

  const topProductsMap = new Map();
  const topCustomersMap = new Map();
  filtered.forEach(row => {
    topProductsMap.set(row.item, (topProductsMap.get(row.item) || 0) + row.quantity * row.unitPrice);
    topCustomersMap.set(row.customer, (topCustomersMap.get(row.customer) || 0) + row.total);
  });
  const topProducts = [...topProductsMap].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  const topCustomers = [...topCustomersMap].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);

  const title = keyName === 'report-cash-sales'
    ? 'Cash Sales Report'
    : keyName === 'report-credit-sales'
      ? 'Credit Sales Report'
      : keyName === 'report-consolidated-sales'
          ? 'Consolidated Sales Report'
          : keyName === 'report-credit-aging'
            ? 'Accounts Receivable Aging Report'
          : keyName === 'report-daily-sales'
            ? 'Daily Sales Report'
            : keyName === 'report-monthly-sales'
              ? 'Monthly Sales Report'
              : keyName === 'report-annual-sales'
                ? 'Annual Sales Report'
                : keyName === 'report-customer-sales'
                  ? 'Customer Sales Report'
                  : keyName === 'report-product-sales'
                    ? 'Product Sales Report'
                    : 'Sales Management Dashboard';

  const sortBy = key => {
    if (sortKey === key) setSortDir(current => current === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };

  const exportCsv = () => {
    const headers = ['Voucher Number', 'Voucher Date', 'Customer', 'Sales Type', 'Payment Method', 'Trade Element', 'Quantity', 'Unit Price', 'Discount', 'Tax', 'Total', 'Amount Paid', 'Outstanding', 'Status'];
    const escape = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const body = sorted.map(row => [row.voucherNumber, row.date, row.customer, row.salesType, row.paymentMethod, row.item, row.quantity, row.unitPrice, row.discount, row.tax, row.total, row.amountPaid, row.outstanding, row.status].map(escape).join(','));
    const blob = new Blob([[headers.map(escape).join(','), ...body].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = async () => {
    const XLSX = await import('xlsx');
    const sheetRows = sorted.map(row => ({
      'Voucher Number': row.voucherNumber,
      'Voucher Date': row.date,
      'Due Date': row.dueDate,
      Customer: row.customer,
      'Sales Type': row.salesType,
      'Payment Method': row.paymentMethod,
      'Trade Element': row.item,
      Quantity: row.quantity,
      'Unit Price': row.unitPrice,
      Discount: row.discount,
      Tax: row.tax,
      Total: row.total,
      'Amount Paid': row.amountPaid,
      Outstanding: row.outstanding,
      Status: row.status
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(sheetRows), 'Sales Report');
    XLSX.writeFile(workbook, `${title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.xlsx`);
  };

  const exportPdf = async () => {
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.text(`NEXORA - ${title}`, 14, 16);
    doc.setFontSize(9);
    doc.text(`${data.company?.name || ''} | Total: ${formatCurrency(totals.sales)} | Collected: ${formatCurrency(totals.collected)} | Outstanding: ${formatCurrency(totals.outstanding)}`, 14, 22);
    autoTable(doc, {
      head: [['Voucher', 'Date', 'Customer', 'Type', 'Payment', 'Trade Element', 'Qty', 'Unit Price', 'Discount', 'Tax', 'Total', 'Paid', 'Outstanding', 'Status']],
      body: sorted.map(row => [row.voucherNumber, row.date, row.customer, row.salesType, row.paymentMethod, row.item, row.quantity, row.unitPrice, row.discount, row.tax, row.total, row.amountPaid, row.outstanding, row.status]),
      startY: 27,
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [23, 40, 59] },
      repeatHeader: true
    });
    doc.save(`${title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`);
  };

  const clearFilters = () => {
    setFrom('');
    setTo('');
    setPeriod('all');
    setSalesType(keyName === 'report-cash-sales' ? 'Cash' : keyName === 'report-credit-sales' ? 'Credit' : 'All');
    setBusinessFilter('');
    setCustomerFilter('');
    setProductFilter('');
    setVoucherFilter('');
    setPaymentFilter('');
    setStatusFilter('');
    setPage(1);
  };

  return <div className="sales-management-report">
    <div className="page-heading">
      <div><p>Sales Reports</p><h1>{title}</h1></div>
      <div className="button-row">
        <button type="button" onClick={()=>setPreviewOpen(true)}>Preview Report</button>
        <button type="button" onClick={exportPdf}>Export PDF</button>
        <button type="button" onClick={exportExcel}>Export Excel</button>
        <button type="button" onClick={exportCsv}>CSV</button>
        <button type="button" onClick={() => window.print()}>Print Report</button>
      </div>
    </div>

    <section className="sales-report-kpis">
      <div><span>Total Sales</span><strong>{formatCurrency(totals.sales)}</strong></div>
      <div><span>Cash Sales</span><strong>{formatCurrency(totals.cash)}</strong></div>
      <div><span>Credit Sales</span><strong>{formatCurrency(totals.credit)}</strong></div>
      <div><span>Sales Returns</span><strong>{formatCurrency(totals.returns)}</strong></div>
      <div><span>Net Sales</span><strong>{formatCurrency(totals.netSales)}</strong></div>
      <div><span>Discounts</span><strong>{formatCurrency(totals.discount)}</strong></div>
      <div><span>Tax</span><strong>{formatCurrency(totals.tax)}</strong></div>
      <div><span>Amount Collected</span><strong>{formatCurrency(totals.collected)}</strong></div>
      <div><span>Outstanding Credit</span><strong>{formatCurrency(totals.outstanding)}</strong></div>
      <div><span>Transactions</span><strong>{transactionCount}</strong></div>
    </section>

    {keyName === 'report-credit-aging' && <section className="panel sales-aging-panel">
      <h2>Accounts Receivable Aging</h2>
      <div className="sales-aging-grid">{aging.map(bucket =>
        <div key={bucket.label}><span>{bucket.label}</span><strong>{formatCurrency(bucket.value)}</strong></div>
      )}</div>
      <div className="table-wrap" style={{ marginTop: '10px' }}>
        <table className="sales-report-table">
          <thead><tr><th>Customer Name</th><th>Total Credit Sales</th><th>Payments Received</th><th>Outstanding Balance</th><th>Current Receivables</th><th>1–30 Days</th><th>31–60 Days</th><th>61–90 Days</th><th>Above 90 Days</th><th>Customer Credit Balance</th></tr></thead>
          <tbody>{customers.map(customer => {
            const creditRows = transactions.filter(row => row.customer === customer && row.salesType === 'Credit');
            const creditSales = creditRows.reduce((sum, row) => sum + row.total, 0);
            const payments = creditRows.reduce((sum, row) => sum + row.amountPaid, 0);
            const outstanding = creditRows.reduce((sum, row) => sum + row.outstanding, 0);
            const buckets = [0, 0, 0, 0, 0];
            creditRows.forEach(row => {
              const due = row.dueDate ? new Date(`${String(row.dueDate).slice(0, 10)}T00:00:00`) : null;
              if (!due || Number.isNaN(due.getTime()) || due >= today) buckets[0] += row.outstanding;
              else {
                const days = Math.floor((today - due) / 86400000);
                if (days <= 30) buckets[1] += row.outstanding;
                else if (days <= 60) buckets[2] += row.outstanding;
                else if (days <= 90) buckets[3] += row.outstanding;
                else buckets[4] += row.outstanding;
              }
            });
            return <tr key={customer}><td>{customer}</td><td className="numeric-cell">{formatCurrency(creditSales)}</td><td className="numeric-cell">{formatCurrency(payments)}</td><td className="numeric-cell">{formatCurrency(outstanding)}</td>{buckets.map((value, index) => <td className="numeric-cell" key={index}>{formatCurrency(value)}</td>)}<td className="numeric-cell">{formatCurrency(outstanding)}</td></tr>;
          })}</tbody>
        </table>
      </div>
    </section>}

    {keyName !== 'report-credit-aging' && <section className="sales-report-charts">
      <div className="panel sales-chart-card">
        <h2>Cash vs Credit</h2>
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie data={cashVsCredit} dataKey="value" nameKey="name" innerRadius={52} outerRadius={82}>
              {cashVsCredit.map((entry,index) => <Cell key={entry.name} fill={index === 0 ? '#477db5' : '#91c52d'} />)}
            </Pie>
            <Tooltip formatter={value => formatCurrency(value)} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="panel sales-chart-card">
        <h2>Daily Sales Trend</h2>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={dailyTrend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip formatter={value => formatCurrency(value)} />
            <Line type="monotone" dataKey="value" stroke="#477db5" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="panel sales-chart-card">
        <h2>Top Products</h2>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={topProducts} layout="vertical" margin={{ left: 18 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" tick={{ fontSize: 10 }} />
            <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 10 }} />
            <Tooltip formatter={value => formatCurrency(value)} />
            <Bar dataKey="value" fill="#91c52d" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>}

    <section className="panel sales-report-filters">
      <div className="filter-bar">
        <input type="date" value={from} onChange={event => { setFrom(event.target.value); setPage(1); }} title="From date" />
        <input type="date" value={to} onChange={event => { setTo(event.target.value); setPage(1); }} title="To date" />
        <select value={period} onChange={event => { setPeriod(event.target.value); setPage(1); }}>
          <option value="all">All Periods</option>
          <option value="today">Today</option>
          <option value="week">This Week</option>
          <option value="month">This Month</option>
          <option value="year">This Year</option>
        </select>
        <select value={businessFilter} onChange={event => { setBusinessFilter(event.target.value); setPage(1); }}>
          <option value="">All businesses</option>
          {businesses.map(business => <option key={business}>{business}</option>)}
        </select>
        <select value={salesType} onChange={event => { setSalesType(event.target.value); setPage(1); }}><option>All</option><option>Cash</option><option>Credit</option></select>
        <input placeholder="Voucher number" value={voucherFilter} onChange={event => { setVoucherFilter(event.target.value); setPage(1); }} />
        <select value={customerFilter} onChange={event => { setCustomerFilter(event.target.value); setPage(1); }}><option value="">All customers</option>{customers.map(customer => <option key={customer}>{customer}</option>)}</select>
        <select value={productFilter} onChange={event => { setProductFilter(event.target.value); setPage(1); }}><option value="">All products</option>{products.map(product => <option key={product}>{product}</option>)}</select>
        <select value={paymentFilter} onChange={event => { setPaymentFilter(event.target.value); setPage(1); }}><option value="">All payment methods</option>{paymentMethods.map(method => <option key={method}>{method}</option>)}</select>
        <select value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setPage(1); }}><option value="">All statuses</option><option>Confirmed</option><option>Outstanding</option><option>Paid</option><option>Pending</option><option>Cancelled</option></select>
        <button type="button" onClick={clearFilters}>Clear</button>
      </div>
    </section>

    <section className="panel sales-report-table-panel">
      <div className="table-wrap">
        <table className="sales-report-table">
          <thead><tr>
            {[['voucherNumber','Voucher'],['date','Date'],['customer','Customer'],['salesType','Type'],['paymentMethod','Payment'],['item','Trade Element'],['quantity','Qty'],['unitPrice','Unit Price'],['discount','Discount'],['tax','Tax'],['total','Total'],['amountPaid','Paid'],['outstanding','Outstanding'],['status','Status']].map(([key,label]) =>
              <th key={key}><button type="button" onClick={() => sortBy(key)}>{label}{sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}</button></th>
            )}
          </tr></thead>
          <tbody>{pageRows.map(row => <tr key={row.id}>
            <td>{row.voucherNumber}</td><td>{row.date}</td><td>{row.customer}</td>
            <td><span className={`sales-type-badge ${row.salesType.toLowerCase()}`}>{row.salesType}</span></td>
            <td>{row.paymentMethod}</td><td>{row.item}</td><td className="numeric-cell">{row.quantity}</td>
            <td className="numeric-cell">{formatCurrency(row.unitPrice)}</td><td className="numeric-cell">{formatCurrency(row.discount)}</td>
            <td className="numeric-cell">{formatCurrency(row.tax)}</td><td className="numeric-cell">{formatCurrency(row.total)}</td>
            <td className="numeric-cell">{formatCurrency(row.amountPaid)}</td><td className="numeric-cell">{formatCurrency(row.outstanding)}</td>
            <td><span className={`voucher-status ${row.status.toLowerCase().replace(/\s+/g,'-')}`}>{row.status}</span></td>
          </tr>)}</tbody>
        </table>
        {!pageRows.length && <div className="empty">No sales report data available</div>}
      </div>
      <div className="document-grid-footer">
        <span>{sorted.length} report row{sorted.length === 1 ? '' : 's'}</span>
        <div className="pagination"><button type="button" disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>Previous</button><span>Page {safePage} of {pageCount}</span><button type="button" disabled={safePage === pageCount} onClick={() => setPage(safePage + 1)}>Next</button></div>
      </div>
    </section>
    <ProfessionalReportPreview
      open={previewOpen}
      onClose={()=>setPreviewOpen(false)}
      title={title}
      data={data}
      period={`${from||period==='all'?'All periods':period} — ${to||'All dates'}`}
      filters={[
        {label:'Business',value:businessFilter},
        {label:'Customer',value:customerFilter},
        {label:'Sales Type',value:salesType},
        {label:'Payment Method',value:paymentFilter},
        {label:'Transaction Status',value:statusFilter}
      ]}
      kpis={[
        {label:'Total Sales',value:totals.sales},
        {label:'Cash Sales',value:totals.cash},
        {label:'Credit Sales',value:totals.credit},
        {label:'Net Sales',value:totals.netSales},
        {label:'Outstanding',value:totals.outstanding}
      ]}
      columns={[
        {key:'voucherNumber',label:'Voucher'},
        {key:'date',label:'Date'},
        {key:'customer',label:'Customer'},
        {key:'salesType',label:'Type'},
        {key:'paymentMethod',label:'Payment'},
        {key:'item',label:'Trade Element'},
        {key:'quantity',label:'Qty',numeric:true},
        {key:'unitPrice',label:'Unit Price',numeric:true},
        {key:'discount',label:'Discount',numeric:true},
        {key:'total',label:'Total',numeric:true},
        {key:'outstanding',label:'Outstanding',numeric:true},
        {key:'status',label:'Status'}
      ]}
      rows={sorted}
      formatValue={formatCurrency}
      preparedBy={getSession()?.employeeName}
      landscape
    />
  </div>;
}

function ConsolidatedSalesReports({ keyName }){
  const category = keyName === 'report-sales-transactions'
    ? { title:'Sales Transaction Report', description:'Cash, credit and return transaction details', tabs:salesTransactionTabs, defaultKey:'report-cash-sales' }
    : keyName === 'report-sales-receivables'
      ? { title:'Customer Receivables & Credit Report', description:'Customer balances and credit aging', tabs:[['Credit Aging','report-credit-aging']], defaultKey:'report-credit-aging' }
      : { title:'Sales Performance Report', description:'Sales trends, totals and customer or product analysis', tabs:salesReportTabs, defaultKey:'report-sales-dashboard' };
  const [activeReport,setActiveReport]=useState(category.defaultKey);
  return <div className="consolidated-sales-report">
    <div className="page-heading">
      <div><p>Sales Reports</p><h1>{category.title}</h1></div>
    </div>
    <p className="sales-category-description">{category.description}</p>
    <nav className="sales-category-tabs" aria-label={`${category.title} views`}>
      {category.tabs.map(([label,key])=><button type="button" key={key} className={activeReport===key?'active':''} onClick={()=>setActiveReport(key)}>{label}</button>)}
    </nav>
    <SalesReportView key={activeReport} keyName={activeReport}/>
  </div>;
}

function ConsolidatedCategoryReports({ keyName }){
  const categories = {
    'report-inventory': {
      title:'Inventory Reports',
      tabs:[
        ['Stock Summary','report-stock-balance'],
        ['Stock Movement','report-bin-cards'],
        ['Stock Valuation','report-stocks'],
        ['Low Stock','report-minimum-stock'],
        ['Stock Adjustment','report-stock-adjustment']
      ],
      defaultKey:'report-stock-balance'
    },
    'report-purchase': {
      title:'Purchase Reports',
      tabs:[['Purchase Summary','report-purchase-summary'],['Purchase Transactions','report-purchase-transactions'],['Supplier Payables','report-supplier-payables']],
      defaultKey:'report-purchase-summary'
    },
    'report-financial': {
      title:'Financial Reports',
      tabs:[['Income & Expense','report-income-expense'],['Cash Flow','report-cash-flow'],['Profit & Loss','report-profit-loss'],['Balance Sheet','report-balance-sheet']],
      defaultKey:'report-income-expense'
    },
    'report-customer': {
      title:'Customer Reports',
      tabs:[['Customer Statement','report-customer-statement'],['Customer Balance','report-customer-balance'],['Customer Ledger','report-customer-ledger']],
      defaultKey:'report-customer-statement'
    },
    'report-supplier': {
      title:'Supplier Reports',
      tabs:[['Supplier Statement','report-supplier-statement'],['Supplier Balance','report-supplier-balance'],['Supplier Ledger','report-supplier-ledger']],
      defaultKey:'report-supplier-statement'
    },
    'report-employee': {
      title:'Employee Reports',
      tabs:[['Employee Summary','report-employee-summary'],['Attendance Summary','report-attendance-summary'],['Payroll Summary','report-payroll-summary']],
      defaultKey:'report-employee-summary'
    },
    'report-business': {
      title:'Business Reports',
      tabs:[['Business Performance','report-business-performance'],['Consolidated Business Summary','report-business-summary']],
      defaultKey:'report-business-performance'
    }
  };
  const category = categories[keyName];
  const [activeReport,setActiveReport]=useState(category.defaultKey);
  return <div className="consolidated-sales-report">
    <div className="page-heading"><div><p>Reports</p><h1>{category.title}</h1></div></div>
    <nav className="sales-category-tabs" aria-label={`${category.title} views`}>
      {category.tabs.map(([label,key])=><button type="button" key={key} className={activeReport===key?'active':''} onClick={()=>setActiveReport(key)}>{label}</button>)}
    </nav>
    <Reports key={activeReport} keyName={activeReport}/>
  </div>;
}

function Reports({keyName}){
  const data=useMemo(()=>getData(),[keyName]);
  const [previewOpen,setPreviewOpen]=useState(false);
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('');
  const [unitFilter,setUnitFilter]=useState('');
  const [storeFilter,setStoreFilter]=useState('');
  const isInventoryReport=keyName.startsWith('report-stock')||['report-minimum-stock','report-expiry','report-beginning-balance'].includes(keyName);
  const supportsStoreFilter=['report-stock-transactions','report-stock-balance','report-bin-cards','report-stock-ledger','report-beginning-balance'].includes(keyName);
  const uomOptions=(data.miscLibraries?.unitsOfMeasurement||[]).map(unit=>unit.name).filter(Boolean);
  const storeOptions=(data.stores||[]).map(store=>store.name||store.code||store.id).filter(Boolean);
  const title=keyName.replace('report-','').replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  const stockQuantitiesByItem=useMemo(()=>{
    const quantities=new Map();
    (data.stockBalances||[]).forEach(balance=>{
      quantities.set(balance.item,(quantities.get(balance.item)||0)+Number(balance.quantity||0));
    });
    return quantities;
  },[data]);
  const stockTotalsByLocation=useMemo(()=>{
    const locations=new Map();
    const totalsFor=(item,store)=>{
      let stores=locations.get(item);
      if(!stores){stores=new Map();locations.set(item,stores);}
      let totals=stores.get(store);
      if(!totals){totals={opening:0,received:0,issued:0};stores.set(store,totals);}
      return totals;
    };
    (data.openingBalances||[]).forEach(row=>{
      totalsFor(row.item,row.store).opening+=Number(row.quantity||0);
    });
    (data.stockMovements||[]).forEach(row=>{
      const totals=totalsFor(row.item,row.store);
      totals.received+=Number(row.received||0);
      totals.issued+=Number(row.issued||0);
    });
    return locations;
  },[data]);
  const completedSales=[...(data.sales||[]),...(data.creditSales||[])].filter(row=>row.status!=='Cancelled');
  let rows=[];
  if(keyName==='report-cash-sales') rows=data.sales||[];
  else if(keyName==='report-credit-sales') rows=data.creditSales||[];
  else if(keyName==='report-sales-return') rows=data.salesReturns||[];
  else if(keyName==='report-customer-sales'){
    const totals={};
    completedSales.forEach(row=>{const customer=row.customer||'Walk-in';totals[customer]=(totals[customer]||0)+Number(row.grandTotal||row.totalAmount||0)});
    rows=Object.entries(totals).map(([customer,total])=>({customer,total}));
  }else if(keyName==='report-product-sales'){
    const totals={};
    completedSales.forEach(row=>{const item=row.item||'Unknown';totals[item]=(totals[item]||0)+Number(row.quantity||0)});
    rows=Object.entries(totals).map(([item,quantity])=>({item,quantity}));
  }else if(keyName==='report-daily-sales'){
    const today=new Date().toISOString().slice(0,10);
    rows=completedSales.filter(row=>(row.date||row.salesDate||'').slice(0,10)===today);
  }else if(keyName==='report-monthly-sales'){
    const month=new Date().toISOString().slice(0,7);
    rows=completedSales.filter(row=>(row.date||row.salesDate||'').startsWith(month));
  }else if(keyName==='report-annual-sales'){
    const year=new Date().getFullYear().toString();
    rows=completedSales.filter(row=>(row.date||row.salesDate||'').startsWith(year));
  }else if(keyName==='report-sales-performance'){
    rows=completedSales;
  }else if(keyName==='report-stock-transactions'){
    rows=[...(data.purchaseOrders||[]),...(data.goodsReceipts||[]),...(data.storeRequests||[]),...(data.storeIssues||[]),...(data.storeTransfers||[]),...(data.storeReturns||[]),...(data.stockAdjustments||[]),...(data.consumptions||[])].map(row=>({...row,uom:row.uom||unitForItem(data,row.item)}));
  }else if(keyName==='report-stock-balance'){
    rows=(data.stockBalances||[]).map(balance=>{
      const totals=stockTotalsByLocation.get(balance.item)?.get(balance.store)||{opening:0,received:0,issued:0};
      const unitCost=Number(balance.unitCost||0);
      return {itemCode:balance.item,itemName:balance.item,uom:unitForItem(data,balance.item),store:balance.store,openingQuantity:totals.opening,unitCost,totalReceived:totals.received,totalIssued:totals.issued,closingQuantity:balance.quantity,inventoryValue:Number(balance.quantity||0)*unitCost};
    });
  }else if(keyName==='report-bin-cards'||keyName==='report-stock-ledger'){
    rows=(data.stockMovements||[]).map(row=>({...row,uom:row.uom||unitForItem(data,row.item)}));
  }else if(keyName==='report-beginning-balance'){
    rows=(data.openingBalances||[]).map(row=>({...row,uom:row.uom||unitForItem(data,row.item)}));
  }else if(keyName==='report-minimum-stock'){
    rows=(data.items||[]).map(item=>{
      const quantity=stockQuantitiesByItem.get(item.name)||0;
      return {item:item.name,uom:unitForItem(data,item.name),currentQuantity:quantity,minimumStock:Math.max(0,Number(item.minimumStock||0)),shortageQuantity:Math.max(0,Number(item.minimumStock||0)-quantity),store:'All Stores'};
    }).filter(row=>row.shortageQuantity>0);
  }else if(keyName==='report-expiry'){
    const now=new Date();
    rows=(data.items||[]).filter(item=>item.expiryDate).map(item=>{
      const expiry=new Date(`${item.expiryDate}T23:59:59`);
      const days=Math.ceil((expiry-now)/86400000);
      const quantity=stockQuantitiesByItem.get(item.name)||0;
      return {item:item.name,uom:unitForItem(data,item.name),batch:item.batchNumber||'',quantity,expiryDate:item.expiryDate,status:days<0?'Expired':days<=30?'Within 30 days':days<=60?'Within 60 days':days<=90?'Within 90 days':'Normal',store:'All Stores'};
    }).filter(row=>row.status!=='Normal');
  }else if(keyName==='report-stocks'){
    rows=(data.stockBalances||[]).map(balance=>{
      const unitCost=Number(balance.unitCost||0);
      return {item:balance.item,uom:unitForItem(data,balance.item),store:balance.store,quantity:Number(balance.quantity||0),unitCost,valuation:Number(balance.quantity||0)*unitCost};
    });
  }else if(keyName==='report-stock-adjustment'){
    rows=(data.stockAdjustments||[]).map(row=>({...row,uom:row.uom||unitForItem(data,row.item)}));
  }else if(keyName==='report-purchase-summary'||keyName==='report-purchase-transactions'||keyName==='report-supplier-payables'){
    const purchaseRows=(data.purchaseOrders||[]);
    if(keyName==='report-purchase-summary'){
      const totals=new Map();
      purchaseRows.forEach(row=>{
        const supplier=row.supplier||'Unknown Supplier';
        const amount=Number(row.grandTotal||row.totalAmount||((Number(row.quantity||0)*Number(row.unitCost||0))-Number(row.discount||0)+Number(row.tax||0))||0);
        totals.set(supplier,(totals.get(supplier)||0)+amount);
      });
      rows=[...totals].map(([supplier,total])=>({supplier,total}));
    }else if(keyName==='report-supplier-payables'){
      rows=(data.purchaseOrders||[]).filter(row=>row.status!=='Paid').map(row=>({
        supplier:row.supplier||'Unknown Supplier',
        reference:row.reference||row.id||'—',
        date:row.orderDate||row.date||'',
        amount:Number(row.grandTotal||row.totalAmount||0),
        outstanding:Number(row.outstanding||row.grandTotal||row.totalAmount||0),
        status:row.status||'Pending'
      }));
    }else{
      rows=purchaseRows;
    }
  }else if(keyName.startsWith('report-customer')){
    rows=(data.customers||[]).map(customer=>({
      customer:customer.name||customer.organizationName||customer.fullName||'—',
      code:customer.code||customer.id||'',
      phone:customer.mobilePhone||customer.phone||'',
      email:customer.email||'',
      creditBalance:(data.creditSales||[]).filter(row=>row.customer===customer.name).reduce((sum,row)=>sum+Math.max(0,Number(row.grandTotal||row.totalAmount||0)-Number(row.amountPaid||0)),0),
      status:customer.state||customer.status||'Active'
    }));
  }else if(keyName.startsWith('report-supplier')){
    rows=(data.suppliers||[]).map(supplier=>({
      supplier:supplier.name||supplier.organizationName||supplier.fullName||'—',
      code:supplier.code||supplier.id||'',
      phone:supplier.mobilePhone||supplier.phone||'',
      email:supplier.email||'',
      payable:(data.purchaseOrders||[]).filter(row=>row.supplier===supplier.name).reduce((sum,row)=>sum+Number(row.outstanding||row.grandTotal||row.totalAmount||0),0),
      status:supplier.state||supplier.status||'Active'
    }));
  }else if(keyName.startsWith('report-employee')){
    rows=(data.employees||[]).map(employee=>({
      employee:employee.fullName||employee.name||'—',
      code:employee.code||employee.id||'',
      department:employee.department||'',
      position:employee.position||'',
      employmentDate:employee.employmentDate||'',
      status:employee.state||employee.status||'Active'
    }));
  }else if(keyName==='report-business-performance'||keyName==='report-business-summary'){
    const sales=[...(data.sales||[]),...(data.creditSales||[])];
    rows=[{
      business:data.company?.branch||'Main Business',
      sales: sales.reduce((sum,row)=>sum+Number(row.grandTotal||row.totalAmount||0),0),
      purchases:(data.purchaseOrders||[]).reduce((sum,row)=>sum+Number(row.grandTotal||row.totalAmount||0),0),
      stockValue:(data.stockBalances||[]).reduce((sum,row)=>sum+Number(row.quantity||0)*Number(row.unitCost||0),0),
      customers:(data.customers||[]).length,
      suppliers:(data.suppliers||[]).length
    }];
  }else if(keyName==='report-income-expense'||keyName==='report-cash-flow'||keyName==='report-profit-loss'||keyName==='report-balance-sheet'){
    const sales=[...(data.sales||[]),...(data.creditSales||[])];
    const salesAmount=sales.reduce((sum,row)=>sum+Number(row.grandTotal||row.totalAmount||0),0);
    const purchases=(data.purchaseOrders||[]).reduce((sum,row)=>sum+Number(row.grandTotal||row.totalAmount||0),0);
    const cashReceived=sales.filter(row=>row.status!=='Cancelled').reduce((sum,row)=>sum+Number(row.amountPaid||0),0);
    const payables=(data.purchaseOrders||[]).filter(row=>row.status!=='Paid').reduce((sum,row)=>sum+Number(row.outstanding||row.grandTotal||row.totalAmount||0),0);
    if(keyName==='report-income-expense'){
      rows=[{category:'Sales / Income',amount:salesAmount},{category:'Purchase / Expense',amount:purchases}];
    }else if(keyName==='report-cash-flow'){
      rows=[{category:'Cash received from sales',amount:cashReceived},{category:'Cash purchases / payables',amount:payables}];
    }else if(keyName==='report-profit-loss'){
      rows=[{category:'Income',amount:salesAmount},{category:'Purchases / Expenses',amount:purchases},{category:'Net Result',amount:salesAmount-purchases}];
    }else{
      rows=[{category:'Inventory / Stock Value',amount:(data.stockBalances||[]).reduce((sum,row)=>sum+Number(row.quantity||0)*Number(row.unitCost||0),0)},{category:'Customer Receivables',amount:(data.creditSales||[]).reduce((sum,row)=>sum+Math.max(0,Number(row.grandTotal||row.totalAmount||0)-Number(row.amountPaid||0)),0)},{category:'Supplier Payables',amount:payables}];
    }
  }
  rows=rows.filter(row=>{
    const date=String(row.date||row.salesDate||row.receivingDate||row.issueDate||row.transferDate||row.returnDate||row.adjustmentDate||row.consumptionDate||row.orderDate||'');
    const rowStores=[row.store,row.sourceStore,row.destinationStore,row.issuingStore].filter(Boolean);
    return (!from||date.slice(0,10)>=from)&&(!to||date.slice(0,10)<=to)&&(!search||JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))&&(!status||String(row.status||'').toLowerCase()===status.toLowerCase())&&(!isInventoryReport||!unitFilter||row.uom===unitFilter)&&(!supportsStoreFilter||!storeFilter||rowStores.includes(storeFilter));
  });
  const exportExcel=async()=>{let XLSX;try{XLSX=await import('xlsx')}catch(error){console.error('Excel export module failed to load.',error);alert('Excel export could not be loaded. Please try again.');return;}const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),title);XLSX.writeFile(wb,`${title}.xlsx`)}
  const exportPdf=async()=>{let jsPDF;let autoTable;try{[{default:jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])}catch(error){console.error('PDF export modules failed to load.',error);alert('PDF export could not be loaded. Please try again.');return;}const landscape=Object.keys(rows[0]||{}).length>7;const doc=new jsPDF({orientation:landscape?'landscape':'portrait',unit:'mm',format:'a4'});doc.setProperties({title,subject:`NEXORA ERP ${title}`,author:data.company?.name||'NEXORA'});doc.setFontSize(16);doc.text(data.company?.name||'NEXORA',14,14);doc.setFontSize(10);doc.text(data.company?.branch||'',14,20);doc.text([data.company?.address,data.company?.phone,data.company?.email].filter(Boolean).join(' | '),14,25);doc.setFontSize(15);doc.text(title,14,34);doc.setFontSize(9);doc.text(`Reporting Period: ${from||'All'} to ${to||'All'}  |  Generated: ${new Date().toLocaleString()}`,14,40);doc.text(`Filters: ${status?'Status '+status:'All statuses'}${search?' | Search '+search:''}${storeFilter?' | Store '+storeFilter:''}${unitFilter?' | Unit '+unitFilter:''}`,14,45);const keys=Object.keys(rows[0]||{reference:'',date:'',status:''}).slice(0,12);const headers=keys.map(k=>k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase()));autoTable(doc,{head:[headers],body:rows.map(r=>keys.map(k=>r[k]??'')),startY:50,theme:'grid',styles:{fontSize:8,cellPadding:2.5,overflow:'linebreak'},headStyles:{fillColor:[23,40,59],textColor:[255,255,255],fontStyle:'bold'},alternateRowStyles:{fillColor:[248,250,251]},margin:{top:12,bottom:16,left:14,right:14},showHead:'everyPage',didDrawPage:hook=>{const page=doc.getNumberOfPages();const pageSize=doc.internal.pageSize;doc.setFontSize(8);doc.setTextColor(100);doc.text(`${data.company?.name||'NEXORA'} | Prepared: ${getSession()?.employeeName||'—'} | Approved: —`,14,pageSize.getHeight()-8);doc.text(`Page ${page}`,pageSize.getWidth()-24,pageSize.getHeight()-8);}});doc.save(`${title.replace(/[^a-z0-9]+/gi,'-').toLowerCase()}.pdf`)}
  const quantityKeys=new Set(['quantity','qty','minimum','maximum','minimumStock','maximumStock','received','issued','receivedQuantity','issuedQuantity','shortageQuantity','currentQuantity']);
  const previewColumns=Object.keys(rows[0]||{}).slice(0,12).map(key=>{
    const quantity=quantityKeys.has(key)||/^(quantity|qty|received|issued)/i.test(key);
    const monetary=!quantity&&/amount|total|balance|payable|receivable|sales|purchases|value|outstanding|cost|discount|tax|paid|price|subtotal/i.test(key);
    return {
      key,
      label:key.replace(/([A-Z])/g,' $1').replace(/^./,character=>character.toUpperCase()),
      numeric:quantity||monetary,
      quantity,
      monetary,
      render:quantity
        ? row=>Number(row[key]||0).toLocaleString(undefined,{minimumFractionDigits:0,maximumFractionDigits:3})
        : monetary
          ? row=>formatCurrency(row[key])
          : undefined
    };
  });
  const previewKpis=rows.length?previewColumns.filter(column=>column.numeric).slice(0,4).map(column=>{
    const value=rows.reduce((sum,row)=>sum+Number(row[column.key]||0),0);
    return {label:column.label,value,format:item=>column.quantity
      ? Number(item||0).toLocaleString(undefined,{minimumFractionDigits:0,maximumFractionDigits:3})
      : formatCurrency(item)};
  }):[];
  return <div><div className="page-heading"><div><p>Reports</p><h1>{title}</h1></div><div className="button-row"><button onClick={()=>setPreviewOpen(true)}>Preview Report</button><button onClick={exportPdf}>Export PDF</button><button onClick={exportExcel}>Export Excel</button><button onClick={()=>window.print()}>Print Report</button></div></div><section className="panel"><div className={`filter-bar${isInventoryReport?' inventory-report-filter':''}`}><input type="date" value={from} onChange={e=>setFrom(e.target.value)} title="From date"/><input type="date" value={to} onChange={e=>setTo(e.target.value)} title="To date"/><input placeholder="Search report..." value={search} onChange={e=>setSearch(e.target.value)}/>{isInventoryReport&&<select aria-label="Filter by unit of measurement" value={unitFilter} onChange={e=>setUnitFilter(e.target.value)}><option value="">All units</option>{uomOptions.map(unit=><option key={unit}>{unit}</option>)}</select>}{supportsStoreFilter&&<select aria-label="Filter by store" value={storeFilter} onChange={e=>setStoreFilter(e.target.value)}><option value="">All stores</option>{storeOptions.map(store=><option key={store}>{store}</option>)}</select>}<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option><option>Pending</option><option>Confirmed</option><option>Approved</option><option>Rejected</option><option>Accepted</option><option>Outstanding</option><option>Paid</option></select></div><div className="table-wrap"><table><thead><tr>{Object.keys(rows[0]||{reference:'',date:'',status:''}).slice(0,10).map(k=><th key={k}>{k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase())}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.id||i}>{Object.keys(r).slice(0,10).map(k=><td key={k}>{String(r[k]??'')}</td>)}</tr>)}</tbody></table>{!rows.length&&<div className="empty">No report data available</div>}</div></section><ProfessionalReportPreview open={previewOpen} onClose={()=>setPreviewOpen(false)} title={title} data={data} period={`${from||'All dates'} — ${to||'All dates'}`} filters={[{label:'Business',value:data.company?.branch},{label:'Status',value:status},{label:'Search',value:search},{label:'Store',value:storeFilter},{label:'Unit',value:unitFilter}]} kpis={previewKpis} columns={previewColumns} rows={rows} formatValue={value=>typeof value==='number'?value.toLocaleString(undefined,{minimumFractionDigits:0,maximumFractionDigits:2}):String(value??'')} preparedBy={getSession()?.employeeName} landscape={Object.keys(rows[0]||{}).length>7}/></div>
}
