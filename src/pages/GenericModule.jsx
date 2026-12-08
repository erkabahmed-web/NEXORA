import React, { useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Construction } from 'lucide-react';
import { getData, updateData, deleteData, generateReferenceNumber, logActivity, clearData, saveData, getStockBalance, getSession } from '../services/storage';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import SystemLibrary from './SystemLibrary';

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
  'goods-receiving':{title:'Goods Receiving',section:'goodsReceipts',transaction:true,stockEffect:'receive',fields:[['purchaseReference','Purchase Order Reference'],['supplier','Supplier','supplier'],['item','Item','item'],['receivedQuantity','Received Quantity','number'],['damagedQuantity','Damaged Quantity','number'],['store','Store'],['batchNumber','Batch Number'],['expiryDate','Expiry Date','date'],['receivingDate','Receiving Date','date']]},
  'store-request':{title:'Store Requests',section:'storeRequests',transaction:true,fields:[['department','Department'],['employee','Employee','employee'],['item','Required Item','item'],['quantity','Requested Quantity','number'],['purpose','Purpose'],['remarks','Remarks'],['requestDate','Request Date','date'],['status','Status','select:Pending,Approved,Rejected']]},
  'store-issue':{title:'Store Issues',section:'storeIssues',transaction:true,stockEffect:'issue',fields:[['requestReference','Store Request Reference'],['issuingStore','Issuing Store'],['department','Receiving Department'],['item','Item','item'],['issuedQuantity','Issued Quantity','number'],['issuingEmployee','Issuing Employee','employee'],['receivingEmployee','Receiving Employee','employee'],['issueDate','Issue Date','date']]},
  'store-transfer':{title:'Store Transfers',section:'storeTransfers',transaction:true,stockEffect:'transfer',fields:[['sourceStore','Source Store'],['destinationStore','Destination Store'],['item','Item','item'],['quantity','Quantity','number'],['reason','Transfer Reason'],['authorizedEmployee','Authorized Employee','employee'],['transferDate','Transfer Date','date'],['status','Status','select:Pending,Approved,Completed']]},
  'store-return':{title:'Store Returns',section:'storeReturns',transaction:true,stockEffect:'return',fields:[['issueReference','Original Issue Reference'],['employee','Returning Employee','employee'],['store','Store'],['item','Item','item'],['quantity','Returned Quantity','number'],['condition','Return Condition','select:Good,Damaged,Lost'],['reason','Return Reason'],['returnDate','Return Date','date']]},
  'stock-adjustment':{title:'Stock Adjustments',section:'stockAdjustments',transaction:true,stockEffect:'adjust',fields:[['item','Item','item'],['store','Store'],['systemQuantity','System Quantity','number'],['physicalQuantity','Physical Quantity','number'],['reason','Adjustment Reason'],['adjustmentDate','Adjustment Date','date'],['authorizedEmployee','Authorized Employee','employee'],['status','Status','select:Pending,Approved,Rejected']]},
  'item-consumption':{title:'Item Consumption',section:'consumptions',transaction:true,stockEffect:'consume',fields:[['department','Department'],['item','Item','item'],['quantity','Quantity Consumed','number'],['consumptionDate','Consumption Date','date'],['purpose','Purpose'],['employee','Responsible Employee','employee'],['remarks','Remarks']]},
  'opening-balance':{title:'Beginning Balance',section:'openingBalances',transaction:true,stockEffect:'opening',fields:[['item','Item','item'],['store','Store'],['date','Beginning Balance Date','date'],['quantity','Opening Quantity','number'],['unitCost','Unit Cost','number'],['batchNumber','Batch Number'],['expiryDate','Expiry Date','date']]}
};

function rowId(row) { return row.id || row.code || row.reference || JSON.stringify(row); }

export default function GenericModule(){
  const { moduleKey }=useParams();
  return <ModuleContent key={moduleKey} moduleKey={moduleKey} />;
}

function ModuleContent({ moduleKey }){
  if(['item','product','service','employee','customer','supplier'].includes(moduleKey)) return <SystemLibrary moduleKey={moduleKey}/>;
  if(moduleKey.startsWith('misc-')) return <div className="panel misc-disabled-message" role="status"><Construction aria-hidden="true" /><strong>COMING SOON</strong></div>;
  const data=getData();
  const [tick,setTick]=useState(0);
  const [search,setSearch]=useState('');
  const [modal,setModal]=useState(false);
  const [editing,setEditing]=useState(null);
  const [statusFilter,setStatusFilter]=useState('');
  const [page,setPage]=useState(1);

  if(moduleKey==='settings') return <SettingsPanel />;
  if(moduleKey==='messages'||moduleKey==='notifications') return <SimpleInbox type={moduleKey} onChange={()=>setTick(v=>v+1)}/>;
  if(moduleKey==='backup') return <BackupPanel />;
  if(moduleKey==='report-stocks') return <StocksReport />;
  if(moduleKey==='report-sales-management') return <SalesMarketingReport />;
  if(moduleKey.startsWith('report-')) return <Reports keyName={moduleKey} />;

  const config=configs[moduleKey];
  if(!config) return <div className="panel"><div className="empty">Module not found</div></div>;
  const filtered=(data[config.section]||[]).filter(r =>
    (!search || JSON.stringify(r).toLowerCase().includes(search.toLowerCase())) &&
    (!statusFilter || String(r.status || '').toLowerCase() === statusFilter.toLowerCase())
  );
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
    const form=Object.fromEntries(new FormData(e.currentTarget).entries());
    const existed=!!editing.id;
    const record={...editing,...form};
    const initialPassword=form.initialPassword;
    const confirmPassword=form.confirmPassword;
    delete record.initialPassword;
    delete record.confirmPassword;
    const existingUser=moduleKey==='employee'&&record.username
      ? (data.users||[]).find(user=>user.username===record.username)
      : null;
    if(moduleKey==='employee'&&record.username&&!existingUser){
      if(initialPassword.length<8){alert('Initial password must contain at least 8 characters.');return;}
      if(initialPassword!==confirmPassword){alert('Initial password and confirmation do not match.');return;}
    }
    record.id=existed?record.id:record.reference||generateReferenceNumber(config.title.split(' ')[0].toUpperCase());
    record.reference=record.reference||record.id;
    record.date=record.date||record.receivingDate||record.issueDate||record.transferDate||record.returnDate||record.adjustmentDate||record.consumptionDate||record.orderDate||new Date().toISOString().slice(0,10);
    if(config.transaction){
      const q=Number(record.quantity||record.receivedQuantity||record.issuedQuantity||0);
      const itemName=record.item||record.name||'';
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
    if(!window.confirm(`Delete this ${config.title.toLowerCase()} record?`))return;
    if(config.stockEffect&&!row._stockReversed&&(moduleKey!=='stock-adjustment'||row.status==='Approved')){
      reverseStockEffect(row,config.stockEffect);
    }
    if(moduleKey==='sales-return'&&row.status==='Accepted') reverseStockEffect(row,'return');
    deleteData(config.section,row.id); logActivity(`Deleted ${config.title} record`,config.title,'Delete',row.reference||row.id); setTick(v=>v+1);
  };
  const view=row=>{setEditing(row);setModal(true)};
  const exportExcel=()=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),config.title);XLSX.writeFile(wb,`${config.title}.xlsx`);}
  const exportPdf=()=>{const doc=new jsPDF();doc.text(`NEXORA - ${config.title}`,14,16);autoTable(doc,{head:[Object.keys(rows[0]||blank).slice(0,8)],body:rows.map(r=>Object.values(r).slice(0,8)),startY:22});doc.save(`${config.title}.pdf`);}

  return <div><div className="page-heading"><div><p>{config.transaction?'Transactions':'Management'}</p><h1>{config.title}</h1></div><div className="button-row"><button onClick={exportPdf}>PDF</button><button onClick={exportExcel}>Excel</button><button onClick={()=>window.print()}>Print</button><button className="primary" onClick={openNew}>+ New</button></div></div>
  <section className="panel"><div className="filter-bar"><input placeholder={`Search ${config.title.toLowerCase()}...`} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/><select value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPage(1)}}><option value="">All statuses</option>{['Pending','In Progress','Completed','Confirmed','Approved','Rejected','Accepted','Outstanding','Paid','Cancelled'].map(status=><option key={status}>{status}</option>)}</select><button onClick={()=>{setSearch('');setStatusFilter('');setPage(1)}}>Clear Filter</button></div>
  <div className="table-wrap"><table><thead><tr>{(Object.keys(rows[0]||blank)).slice(0,8).map(k=><th key={k}>{k.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase())}</th>) }<th>Actions</th></tr></thead><tbody>{rows.map(r=><tr key={rowId(r)}>{Object.keys(r).slice(0,8).map(k=><td key={k} className={numericFields.has(k)?'numeric-cell':dateFields.has(k)?'date-cell':undefined}>{String(r[k]??'')}</td>) }<td className="row-actions"><button onClick={()=>view(r)}>View</button><button onClick={()=>{setEditing(r);setModal(true)}}>Edit</button><button className="danger" onClick={()=>remove(r)}>Delete</button></td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No records found</div>}</div><div className="pagination"><button disabled={safePage<=1} onClick={()=>setPage(safePage-1)}>Previous</button><span>Page {safePage} of {pageCount}</span><button disabled={safePage>=pageCount} onClick={()=>setPage(safePage+1)}>Next</button></div></section>
  {modal&&<div className="modal-backdrop"><form className="modal wide" onSubmit={save}><div className="modal-head"><h2>{editing.id?'View / Edit':'New'} {config.title}</h2><button type="button" onClick={()=>setModal(false)}>×</button></div><div className="form-grid">{editing.reference&&<label>Reference<input name="reference" defaultValue={editing.reference} readOnly/></label>}{config.fields.map(([key,label,type])=><Field key={key} name={key} label={label} type={type} value={editing[key]||''} data={data}/>)}
  {moduleKey==='employee'&&<><label>Initial password<input name="initialPassword" type="password" autoComplete="new-password"/></label><label>Confirm initial password<input name="confirmPassword" type="password" autoComplete="new-password"/></label></>}</div><div className="form-actions"><button type="button" onClick={()=>setModal(false)}>Cancel</button><button type="button" onClick={()=>setEditing(blank)}>Clear</button><button className="primary">Save</button></div></form></div>}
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
  data.stockMovements=[{id:generateReferenceNumber('MOV'),date:new Date().toISOString().slice(0,10),reference:record.reference||record.id,item,store,description:`Reversal: ${effect}`,received:0,issued:0,balance:reversedBalance},...(data.stockMovements||[])];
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
  data.stockMovements=[{id:generateReferenceNumber('MOV'),date:new Date().toISOString().slice(0,10),reference:record.reference||record.id,item,store,description:effect,received:accepted>0&&['receive','opening','return','transfer'].includes(effect)?accepted:0,issued:effect==='issue'||effect==='consume'||effect==='sale'?q:0,balance:bal.find(b=>b.item===item&&b.store===store)?.quantity||0},...(data.stockMovements||[])];
  saveData(data);
}

function Field({name,label,type='',value,data}){
  if(type?.startsWith('select:')) return <label>{label}<select name={name} defaultValue={value}>{type.slice(7).split(',').map(v=><option key={v}>{v}</option>)}</select></label>;
  if(type==='item'||type==='customer'||type==='supplier'||type==='employee'){
    const section=type==='item'?['items','products']:type==='customer'?['customers']:type==='supplier'?['suppliers']:['employees'];
    const options=[].concat(...section.map(s=>data[s]||[]));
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
  const [company,setCompany]=useState(data.company||{name:'',branch:''});
  const save=e=>{e.preventDefault();updateData('company',company);logActivity('Application company settings updated','Settings','Update');alert('Settings saved.')};
  return <div><div className="page-heading"><div><p>Configuration</p><h1>Application Settings</h1></div></div><section className="panel security-panel"><form className="form-grid" onSubmit={save}><label>Company / Organization Name<input value={company.name} onChange={e=>setCompany({...company,name:e.target.value})}/></label><label>Business Branch<input value={company.branch} onChange={e=>setCompany({...company,branch:e.target.value})}/></label><div className="form-actions"><button className="primary">Save Settings</button></div></form></section></div>
}

function BackupPanel(){
  const [result,setResult]=useState('');
  const exportBackup=()=>{
    const blob=new Blob([JSON.stringify(getData(),null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`nexora-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);setResult('Backup downloaded.');
  };
  const importBackup=e=>{
    const file=e.target.files?.[0];if(!file)return;
    const reader=new FileReader();reader.onload=()=>{
      try{
        const parsed=JSON.parse(reader.result);if(!parsed||typeof parsed!=='object'||!parsed.company||!Array.isArray(parsed.users))throw new Error('Invalid structure');
        if(!window.confirm('Restore this backup? Existing application data will be replaced.'))return;
        saveData(parsed);setResult('Backup restored successfully.');window.location.reload();
      }catch(err){setResult('Invalid backup file: '+err.message)}
    };reader.readAsText(file);
  };
  const clearAll=()=>{const session=getSession();if(!session||session.role!=='System Administrator'){setResult('Only the System Administrator can clear demo data.');return;}if(!window.confirm('Clear all demo data? This cannot be undone.'))return;clearData();setResult('All demo data cleared.');window.location.reload()};
  return <div><div className="page-heading"><div><p>System</p><h1>Backup & Restore</h1></div></div><section className="panel backup-panel">{result&&<div className="success-banner">{result}</div>}<div className="backup-card"><b>Export backup</b><p>Download all NEXORA data as a JSON file.</p><button className="primary" onClick={exportBackup}>Export Backup</button></div><div className="backup-card"><b>Import backup</b><p>Restore a previously exported backup.</p><label className="file-button">Import Backup<input type="file" accept=".json,application/json" onChange={importBackup}/></label></div><div className="backup-card danger-card"><b>Clear all demo data</b><p>Restricted to the System Administrator.</p><button className="danger" onClick={clearAll}>Clear All Demo Data</button></div></section></div>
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
  const data=getData();
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('');
  const title=keyName.replace('report-','').replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  let rows=[];
  if(keyName==='report-cash-sales') rows=data.sales||[];
  else if(keyName==='report-credit-sales') rows=data.creditSales||[];
  else if(keyName==='report-sales-adjustment') rows=data.salesAdjustments||[];
  else if(keyName==='report-sales-return') rows=data.salesReturns||[];
  else if(keyName==='report-customer-sales'){
    const sales=[...(data.sales||[]),...(data.creditSales||[])];
    const totals={};
    sales.forEach(row=>{const customer=row.customer||'Walk-in';totals[customer]=(totals[customer]||0)+Number(row.grandTotal||row.totalAmount||0)});
    rows=Object.entries(totals).map(([customer,total])=>({customer,total}));
  }else if(keyName==='report-product-sales'){
    const sales=[...(data.sales||[]),...(data.creditSales||[])];
    const totals={};
    sales.forEach(row=>{const item=row.item||'Unknown';totals[item]=(totals[item]||0)+Number(row.quantity||0)});
    rows=Object.entries(totals).map(([item,quantity])=>({item,quantity}));
  }else if(keyName==='report-daily-sales'){
    const today=new Date().toISOString().slice(0,10);
    rows=[...(data.sales||[]),...(data.creditSales||[])].filter(row=>(row.date||row.salesDate||'').slice(0,10)===today);
  }else if(keyName==='report-monthly-sales'){
    const month=new Date().toISOString().slice(0,7);
    rows=[...(data.sales||[]),...(data.creditSales||[])].filter(row=>(row.date||row.salesDate||'').startsWith(month));
  }else if(keyName==='report-annual-sales'){
    const year=new Date().getFullYear().toString();
    rows=[...(data.sales||[]),...(data.creditSales||[])].filter(row=>(row.date||row.salesDate||'').startsWith(year));
  }else if(keyName==='report-sales-performance'){
    rows=[...(data.sales||[]),...(data.creditSales||[])];
  }else if(keyName==='report-stock-transactions'){
    rows=[...(data.purchaseOrders||[]),...(data.goodsReceipts||[]),...(data.storeRequests||[]),...(data.storeIssues||[]),...(data.storeTransfers||[]),...(data.storeReturns||[]),...(data.stockAdjustments||[]),...(data.consumptions||[])];
  }else if(keyName==='report-stock-balance'){
    rows=(data.stockBalances||[]).map(balance=>{
      const opening=(data.openingBalances||[]).filter(row=>row.item===balance.item&&row.store===balance.store).reduce((sum,row)=>sum+Number(row.quantity||0),0);
      const movement=(data.stockMovements||[]).filter(row=>row.item===balance.item&&row.store===balance.store);
      return {itemCode:balance.item,itemName:balance.item,store:balance.store,openingQuantity:opening,totalReceived:movement.reduce((sum,row)=>sum+Number(row.received||0),0),totalIssued:movement.reduce((sum,row)=>sum+Number(row.issued||0),0),closingQuantity:balance.quantity};
    });
  }else if(keyName==='report-bin-cards'||keyName==='report-stock-ledger'){
    rows=(data.stockMovements||[]);
  }else if(keyName==='report-beginning-balance'){
    rows=(data.openingBalances||[]);
  }else if(keyName==='report-minimum-stock'){
    rows=(data.items||[]).map(item=>{
      const quantity=(data.stockBalances||[]).filter(row=>row.item===item.name).reduce((sum,row)=>sum+Number(row.quantity||0),0);
      return {item:item.name,currentQuantity:quantity,minimumStock:Math.max(0,Number(item.minimumStock||0)),shortageQuantity:Math.max(0,Number(item.minimumStock||0)-quantity),store:'All Stores'};
    }).filter(row=>row.shortageQuantity>0);
  }else if(keyName==='report-expiry'){
    const now=new Date();
    rows=(data.items||[]).filter(item=>item.expiryDate).map(item=>{
      const expiry=new Date(`${item.expiryDate}T23:59:59`);
      const days=Math.ceil((expiry-now)/86400000);
      const quantity=(data.stockBalances||[]).filter(row=>row.item===item.name).reduce((sum,row)=>sum+Number(row.quantity||0),0);
      return {item:item.name,batch:item.batchNumber||'',quantity,expiryDate:item.expiryDate,status:days<0?'Expired':days<=30?'Within 30 days':days<=60?'Within 60 days':days<=90?'Within 90 days':'Normal',store:'All Stores'};
    }).filter(row=>row.status!=='Normal');
  }
  rows=rows.filter(row=>{
    const date=String(row.date||row.salesDate||row.receivingDate||row.issueDate||row.transferDate||row.returnDate||row.adjustmentDate||row.consumptionDate||row.orderDate||'');
    return (!from||date.slice(0,10)>=from)&&(!to||date.slice(0,10)<=to)&&(!search||JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))&&(!status||String(row.status||'').toLowerCase()===status.toLowerCase());
  });
  const exportExcel=()=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),title);XLSX.writeFile(wb,`${title}.xlsx`)}
  const exportPdf=()=>{const doc=new jsPDF();doc.text(`NEXORA - ${title}`,14,16);const keys=Object.keys(rows[0]||{reference:'',date:'',status:''}).slice(0,10);autoTable(doc,{head:[keys],body:rows.map(r=>keys.map(k=>r[k]??'')),startY:22});doc.save(`${title}.pdf`)}
  return <div><div className="page-heading"><div><p>Reports</p><h1>{title}</h1></div><div className="button-row"><button onClick={exportPdf}>PDF</button><button onClick={exportExcel}>Excel</button><button onClick={()=>window.print()}>Print</button></div></div><section className="panel"><div className="filter-bar"><input type="date" value={from} onChange={e=>setFrom(e.target.value)} title="From date"/><input type="date" value={to} onChange={e=>setTo(e.target.value)} title="To date"/><input placeholder="Search report..." value={search} onChange={e=>setSearch(e.target.value)}/><select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option><option>Pending</option><option>Confirmed</option><option>Approved</option><option>Rejected</option><option>Accepted</option><option>Outstanding</option><option>Paid</option></select></div><div className="table-wrap"><table><thead><tr>{Object.keys(rows[0]||{reference:'',date:'',status:''}).slice(0,10).map(k=><th key={k}>{k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase())}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.id||i}>{Object.keys(r).slice(0,10).map(k=><td key={k}>{String(r[k]??'')}</td>)}</tr>)}</tbody></table>{!rows.length&&<div className="empty">No report data available</div>}</div></section></div>
}
