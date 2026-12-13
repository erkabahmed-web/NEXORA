import React, { lazy, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Construction } from 'lucide-react';
import { getActiveDepartments, getCompanyPreferenceModule, getCompanyPreferences, getData, getPasswordPolicy, validatePassword, updateData, deleteData, generateReferenceNumber, logActivity, clearData, saveData, getStockBalance, getSession, hasPermission, isCompanyModuleActive } from '../services/storage';

const MiscLibrary = lazy(() => import('./MiscLibrary'));
const SystemLibrary = lazy(() => import('./SystemLibrary'));
const SalesVouchers = lazy(() => import('./SalesVouchers'));

const configs = {
  item: { title:'Items', section:'items', fields:[['code','Item Code'],['name','Item Name'],['category','Category'],['description','Description'],['unit','Unit'],['minimumStock','Minimum Stock','number'],['maximumStock','Maximum Stock','number'],['reorderLevel','Reorder Level','number'],['barcode','Barcode'],['status','Status','select:Active,Inactive'],['registrationDate','Registration Date','date'],['expiryDate','Expiry Date','date']] },
  product:{title:'Products',section:'products',fields:[['code','Product Code'],['name','Product Name'],['category','Category'],['description','Description'],['unit','Unit'],['costPrice','Cost Price','number'],['sellingPrice','Selling Price','number'],['barcode','Barcode'],['status','Status','select:Active,Inactive']]},
  service:{title:'Services',section:'services',fields:[['code','Service Code'],['name','Service Name'],['category','Category'],['description','Description'],['price','Service Price','number'],['status','Status','select:Active,Inactive']]},
  employee:{title:'Employees',section:'employees',fields:[['id','Employee ID'],['fullName','Full Name'],['gender','Gender','select:Male,Female,Other'],['dateOfBirth','Date of Birth','date'],['phone','Phone'],['email','Email'],['address','Address'],['department','Department'],['position','Position'],['employmentDate','Employment Date','date'],['username','Username'],['role','User Role'],['status','Account Status','select:Active,Inactive']]},
  customer:{title:'Customers',section:'customers',fields:[['code','Customer Code'],['customerType','Customer Type','select:Personal,Organizational'],['name','Name / Organization'],['phone','Phone'],['email','Email'],['address','Address'],['identification','ID / Tax Number'],['contactPerson','Contact Person']]},
  supplier:{title:'Suppliers',section:'suppliers',fields:[['code','Supplier Code'],['supplierType','Supplier Type','select:Personal,Organizational'],['name','Name / Organization'],['phone','Phone'],['email','Email'],['address','Address'],['identification','Tax Identification'],['contactPerson','Contact Person']]},
  'cash-sales':{title:'Cash Sales',section:'sales',transaction:true,stockEffect:'sale',fields:[['customer','Customer','customer'],['item','Item / Product','item'],['quantity','Quantity','number'],['unitPrice','Unit Price','number'],['discount','Discount','number'],['tax','Tax','number'],['paymentMethod','Payment Method','select:Cash,Card,Bank Transfer'],['amountPaid','Amount Paid','number']]},
  'credit-sales':{title:'Credit Sales',section:'creditSales',transaction:true,stockEffect:'sale',fields:[['customer','Customer','customer'],['item','Item / Product','item'],['quantity','Quantity','number'],['unitPrice','Unit Price','number'],['discount','Discount','number'],['tax','Tax','number'],['dueDate','Due Date','date'],['amountPaid','Amount Paid','number']]},
  'sales-adjustment':{title:'Sales Adjustments',section:'salesAdjustments',transaction:true,fields:[['salesReference','Original Sales Reference'],['adjustmentDate','Adjustment Date','date'],['reason','Adjustment Reason'],['previousAmount','Previous Amount','number'],['adjustedAmount','Adjusted Amount','number'],['status','Status','select:Pending,Approved,Rejected']]},
  'sales-return':{title:'Sales Returns',section:'salesReturns',transaction:true,fields:[['salesReference','Original Sales Reference'],['customer','Customer','customer'],['item','Returned Item','item'],['quantity','Returned Quantity','number'],['reason','Return Reason'],['refundAmount','Refund Amount','number'],['status','Status','select:Pending,Accepted,Rejected']]},
  'purchase-order':{title:'Purchase Orders',section:'purchaseOrders',transaction:true,fields:[['supplier','Supplier','supplier'],['orderDate','Order Date','date'],['expectedDate','Expected Delivery','date'],['item','Item','item'],['quantity','Quantity','number'],['unitCost','Unit Cost','number'],['discount','Discount','number'],['tax','Tax','number'],['status','Status','select:Pending,Ordered,Received,Cancelled']]},
  'goods-receiving':{title:'Goods Receiving',section:'goodsReceipts',transaction:true,stockEffect:'receive',fields:[['purchaseReference','Purchase Order Reference'],['supplier','Supplier','supplier'],['item','Item','item'],['receivedQuantity','Received Quantity','number'],['damagedQuantity','Damaged Quantity','number'],['store','Store','store'],['batchNumber','Batch Number'],['expiryDate','Expiry Date','date'],['receivingDate','Receiving Date','date']]},
  'store-request':{title:'Store Requests',section:'storeRequests',transaction:true,fields:[['department','Department'],['employee','Employee','employee'],['item','Required Item','item'],['quantity','Requested Quantity','number'],['purpose','Purpose'],['remarks','Remarks'],['requestDate','Request Date','date'],['status','Status','select:Pending,Approved,Rejected']]},
  'store-issue':{title:'Store Issues',section:'storeIssues',transaction:true,stockEffect:'issue',fields:[['requestReference','Store Request Reference'],['issuingStore','Issuing Store','store'],['department','Receiving Department'],['item','Item','item'],['issuedQuantity','Issued Quantity','number'],['issuingEmployee','Issuing Employee','employee'],['receivingEmployee','Receiving Employee','employee'],['issueDate','Issue Date','date']]},
  'store-transfer':{title:'Store Transfers',section:'storeTransfers',transaction:true,stockEffect:'transfer',fields:[['sourceStore','Source Store','store'],['destinationStore','Destination Store','store'],['item','Item','item'],['quantity','Quantity','number'],['reason','Transfer Reason'],['authorizedEmployee','Authorized Employee','employee'],['transferDate','Transfer Date','date'],['status','Status','select:Pending,Approved,Completed']]},
  'store-return':{title:'Store Returns',section:'storeReturns',transaction:true,stockEffect:'return',fields:[['issueReference','Original Issue Reference'],['employee','Returning Employee','employee'],['store','Store','store'],['item','Item','item'],['quantity','Returned Quantity','number'],['condition','Return Condition','select:Good,Damaged,Lost'],['reason','Reason'],['returnDate','Return Date','date']]},
  'stock-adjustment':{title:'Stock Adjustments',section:'stockAdjustments',transaction:true,stockEffect:'adjust',fields:[['item','Item','item'],['store','Store','store'],['systemQuantity','System Quantity','number'],['physicalQuantity','Physical Quantity','number'],['reason','Adjustment Reason'],['adjustmentDate','Adjustment Date','date'],['authorizedEmployee','Authorized Employee','employee'],['status','Status','select:Pending,Approved,Rejected']]},
  'item-consumption':{title:'Item Consumption',section:'consumptions',transaction:true,stockEffect:'consume',fields:[['department','Department'],['item','Item','item'],['quantity','Quantity Consumed','number'],['consumptionDate','Consumption Date','date'],['purpose','Purpose'],['employee','Responsible Employee','employee'],['remarks','Remarks']]},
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
  if(['item','product','service','employee','customer','supplier'].includes(moduleKey)) return <SystemLibrary moduleKey={moduleKey}/>;
  if(moduleKey === 'sales-vouchers') return <SalesVouchers />;
  if(['misc-accounting-period', 'misc-store', 'misc-unit-of-measurement'].includes(moduleKey)) return <MiscLibrary moduleKey={moduleKey} />;
  if(moduleKey.startsWith('misc-')) return <div className="panel misc-disabled-message" role="status"><Construction aria-hidden="true" /><strong>COMING SOON</strong></div>;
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
  if(moduleKey==='report-sales-management') return <SalesMarketingReport />;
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

  const openNew=()=>{const next={...blank}; if(config.transaction) next.reference=generateReferenceNumber(moduleKey.split('-').map(s=>s[0]).join('').toUpperCase()); setEditing(next); setModal(true)};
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
    record.id=existed?record.id:record.reference||generateReferenceNumber(config.title.split(' ')[0].toUpperCase());
    record.reference=record.reference||record.id;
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

function reverseStockEffect(record,effect){
  if(!effect)return;
  const data=getData();
  const item=record.item||record.name;
  const q=Number(record.quantity||record.receivedQuantity||record.issuedQuantity||0);
  const adjust=(store,delta)=>{
    const list=data.stockBalances||[];
    const index=list.findIndex(row=>row.item===item&&row.store===store);
    if(index>=0) list[index]={...list[index],quantity:Number(list[index].quantity||0)+delta};
    else list.push({id:generateReferenceNumber('BAL'),item,store,quantity:delta});
  };
  const store=record.store||record.issuingStore||record.sourceStore||'Main Store';
  if(effect==='receive'||effect==='opening') adjust(store,-(q-Number(record.damagedQuantity||0)));
  if(effect==='issue'||effect==='consume'||effect==='sale') adjust(store,q);
  if(effect==='return') adjust(store,-q);
  if(effect==='transfer'){adjust(record.sourceStore,q);adjust(record.destinationStore,-q);}
  if(effect==='adjust') adjust(store,-(Number(record.physicalQuantity||0)-Number(record.systemQuantity||0)));
  const reversedBalance=(data.stockBalances||[]).find(row=>row.item===item&&row.store===store)?.quantity||0;
  data.stockMovements=[{id:generateReferenceNumber('MOV'),date:new Date().toISOString().slice(0,10),reference:record.reference||record.id,item,uom:record.uom||unitForItem(data,item),store,description:`Reversal: ${effect}`,received:0,issued:0,balance:reversedBalance},...(data.stockMovements||[])];
  saveData(data);
}

function applyStockEffect(record,effect){
  if(!effect)return;
  const data=getData();
  const item=record.item||record.name;
  const q=Number(record.quantity||record.receivedQuantity||record.issuedQuantity||0);
  let store=record.store||record.issuingStore||record.sourceStore||'Main Store';
  const accepted=effect==='receive'?q-Number(record.damagedQuantity||0):q;
  let bal=data.stockBalances||[];
  const set=(storeName,delta)=>{
    const idx=bal.findIndex(b=>b.item===item&&b.store===storeName);
    if(idx>=0)bal[idx]={...bal[idx],quantity:Number(bal[idx].quantity||0)+delta};
    else bal.push({id:generateReferenceNumber('BAL'),item,store:storeName,quantity:delta});
  };
  if(effect==='receive'||effect==='opening')set(store,accepted);
  if(effect==='issue'||effect==='consume')set(store,-q);
  if(effect==='return')set(store,q);
  if(effect==='sale')set(store,-q);
  if(effect==='transfer'){set(record.sourceStore,-q);set(record.destinationStore,q);}
  if(effect==='adjust')set(store,Number(record.physicalQuantity||0)-Number(record.systemQuantity||0));
  data.stockBalances=bal;
  data.stockMovements=[{id:generateReferenceNumber('MOV'),date:new Date().toISOString().slice(0,10),reference:record.reference||record.id,item,uom:record.uom||unitForItem(data,item),store,description:effect,received:accepted>0&&['receive','opening','return','transfer'].includes(effect)?accepted:0,issued:effect==='issue'||effect==='consume'||effect==='sale'?q:0,balance:bal.find(b=>b.item===item&&b.store===store)?.quantity||0},...(data.stockMovements||[])];
  saveData(data);
}

function Field({name,label,type='',value,data}){
  if(type?.startsWith('select:')) return <label>{label}<select name={name} defaultValue={value}>{type.slice(7).split(',').map(v=><option key={v}>{v}</option>)}</select></label>;
  if(type==='store'){
    const activeStores=(data.stores||[]).filter(store=>String(store.status||'Active').toLowerCase()!=='inactive');
    const options=activeStores.map(store=>store.name||store.code||store.id).filter(Boolean);
    if(value&&!options.includes(value)) options.unshift(value);
    return <label>{label}<select name={name} defaultValue={value}><option value="">Select active store...</option>{options.map(option=><option key={option}>{option}</option>)}</select></label>;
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
    return <label>{label}<select name={name} defaultValue={value}><option value="">Select...</option>{options.map((o,i)=><option key={o.id||i} value={o.name||o.fullName||o.code}>{o.name||o.fullName||o.code}</option>)}</select></label>;
  }
  return <label>{label}<input name={name} type={type||'text'} defaultValue={value}/></label>;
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
  ['Sales Voucher Report', 'report-sales-vouchers'],
  ['Cash Sales Report', 'report-cash-sales'],
  ['Credit Sales Report', 'report-credit-sales'],
  ['Daily Sales Report', 'report-daily-sales'],
  ['Monthly Sales Report', 'report-monthly-sales'],
  ['Annual Sales Report', 'report-annual-sales'],
  ['Sales Adjustment Report', 'report-sales-adjustment'],
  ['Sales Return Report', 'report-sales-return'],
  ['Customer Sales Report', 'report-customer-sales'],
  ['Product Sales Report', 'report-product-sales'],
  ['Sales Performance Report', 'report-sales-performance']
];

function SalesMarketingReport(){
  const [activeReport,setActiveReport]=useState(salesReportTabs[0][1]);
  return <div>
    <div className="page-heading"><div><p>Sales Reports</p><h1>Sales Management System Report</h1></div></div>
    <div className="sales-report-layout">
      <nav className="sales-report-list" aria-label="Sales reports">
        <h2>Reports</h2>
        {salesReportTabs.map(([label,key],index)=><button key={key} className={activeReport===key?'active':''} onClick={()=>setActiveReport(key)}><span>{String(index+1).padStart(2,'0')}</span><b>{label}</b><em>›</em></button>)}
      </nav>
      <div className="sales-report-content"><Reports key={activeReport} keyName={activeReport}/></div>
    </div>
  </div>;
}

function Reports({keyName}){
  const data=useMemo(()=>getData(),[keyName]);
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
  else if(keyName==='report-sales-vouchers'){
    rows=(data.salesVouchers||[]).map(voucher=>({
      voucherNumber:voucher.voucherNumber,
      date:voucher.date,
      customer:voucher.customer,
      salesperson:voucher.salesperson,
      referenceNumber:voucher.referenceNumber,
      paymentMethod:voucher.paymentMethod,
      itemCount:(voucher.lines||[]).length,
      grandTotal:voucher.grandTotal,
      status:voucher.status
    }));
  }
  else if(keyName==='report-sales-adjustment') rows=data.salesAdjustments||[];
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
  }
  rows=rows.filter(row=>{
    const date=String(row.date||row.salesDate||row.receivingDate||row.issueDate||row.transferDate||row.returnDate||row.adjustmentDate||row.consumptionDate||row.orderDate||'');
    const rowStores=[row.store,row.sourceStore,row.destinationStore,row.issuingStore].filter(Boolean);
    return (!from||date.slice(0,10)>=from)&&(!to||date.slice(0,10)<=to)&&(!search||JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))&&(!status||String(row.status||'').toLowerCase()===status.toLowerCase())&&(!isInventoryReport||!unitFilter||row.uom===unitFilter)&&(!supportsStoreFilter||!storeFilter||rowStores.includes(storeFilter));
  });
  const exportExcel=async()=>{let XLSX;try{XLSX=await import('xlsx')}catch(error){console.error('Excel export module failed to load.',error);alert('Excel export could not be loaded. Please try again.');return;}const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),title);XLSX.writeFile(wb,`${title}.xlsx`)}
  const exportPdf=async()=>{let jsPDF;let autoTable;try{[{default:jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])}catch(error){console.error('PDF export modules failed to load.',error);alert('PDF export could not be loaded. Please try again.');return;}const doc=new jsPDF();doc.text(`NEXORA - ${title}`,14,16);const keys=Object.keys(rows[0]||{reference:'',date:'',status:''}).slice(0,10);autoTable(doc,{head:[keys],body:rows.map(r=>keys.map(k=>r[k]??'')),startY:22});doc.save(`${title}.pdf`)}
  return <div><div className="page-heading"><div><p>Reports</p><h1>{title}</h1></div><div className="button-row"><button onClick={exportPdf}>PDF</button><button onClick={exportExcel}>Excel</button><button onClick={()=>window.print()}>Print</button></div></div><section className="panel"><div className={`filter-bar${isInventoryReport?' inventory-report-filter':''}`}><input type="date" value={from} onChange={e=>setFrom(e.target.value)} title="From date"/><input type="date" value={to} onChange={e=>setTo(e.target.value)} title="To date"/><input placeholder="Search report..." value={search} onChange={e=>setSearch(e.target.value)}/>{isInventoryReport&&<select aria-label="Filter by unit of measurement" value={unitFilter} onChange={e=>setUnitFilter(e.target.value)}><option value="">All units</option>{uomOptions.map(unit=><option key={unit}>{unit}</option>)}</select>}{supportsStoreFilter&&<select aria-label="Filter by store" value={storeFilter} onChange={e=>setStoreFilter(e.target.value)}><option value="">All stores</option>{storeOptions.map(store=><option key={store}>{store}</option>)}</select>}<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option><option>Pending</option><option>Confirmed</option><option>Approved</option><option>Rejected</option><option>Accepted</option><option>Outstanding</option><option>Paid</option></select></div><div className="table-wrap"><table><thead><tr>{Object.keys(rows[0]||{reference:'',date:'',status:''}).slice(0,10).map(k=><th key={k}>{k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase())}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.id||i}>{Object.keys(r).slice(0,10).map(k=><td key={k}>{String(r[k]??'')}</td>)}</tr>)}</tbody></table>{!rows.length&&<div className="empty">No report data available</div>}</div></section></div>
}
