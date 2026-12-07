import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { getData, updateData, deleteData, generateReferenceNumber, generateTransactionId, logActivity, clearData, saveData, getSession, saveInventoryTransaction, reverseInventoryTransaction } from '../services/storage';
import { getBatchRecords, getExpiryAlerts, getReorderRecommendations, getStockBalance } from '../services/inventory.js';
import { BUSINESS_TYPES, getBusinessFeatures, getBusinessType, getUserBusinessProfile, isBusinessModuleEnabled } from '../config/businessTypes';
import { getCatalogRecordsForBusiness } from '../services/catalog';
import { getPermissionActions, getPermissionModules, getUserRoles, hasPermission, USER_ROLES } from '../services/permissions';
import { normalizeDuplicateKey } from '../services/identifiers.js';
import DataTable from '../components/DataTable';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import SystemLibrary from './SystemLibrary';
import { useTranslation } from '../i18n';
import LanguageSelector from '../components/LanguageSelector';

const configs = {
  store:{title:'Stores',section:'stores',fields:[['id','Store ID'],['code','Store Code'],['name','Store Name'],['branch','Branch'],['location','Location'],['address','Address'],['manager','Store Manager'],['contactName','Contact Name'],['phone','Phone'],['email','Email','email'],['capacity','Storage Capacity','number'],['status','Status','select:Active,Inactive']]},
  warehouse:{title:'Warehouses',section:'warehouses',fields:[['id','Warehouse ID'],['code','Warehouse Code'],['name','Warehouse Name'],['location','Location'],['address','Address'],['manager','Warehouse Manager'],['contactName','Contact Name'],['phone','Phone'],['email','Email','email'],['capacity','Storage Capacity','number'],['status','Status','select:Active,Inactive']]},
  'cash-sales':{title:'Cash Sales',section:'sales',transaction:true,stockEffect:'sale',fields:[['customer','Customer','customer'],['item','Item / Product','item'],['store','Store / Warehouse','location'],['batchNumber','Batch Number'],['quantity','Quantity','number'],['transactionUnit','Transaction Unit','unit'],['serialNumbers','Serial Number(s)','textarea'],['unitPrice','Unit Price','number'],['discount','Discount','number'],['tax','Tax','number'],['paymentMethod','Payment Method','select:Cash,Card,Bank Transfer'],['amountPaid','Amount Paid','number'],['status','Status','select:Draft,Pending,Confirmed,Cancelled']]},
  'credit-sales':{title:'Credit Sales',section:'creditSales',transaction:true,stockEffect:'sale',fields:[['customer','Customer','customer'],['item','Item / Product','item'],['store','Store / Warehouse','location'],['batchNumber','Batch Number'],['quantity','Quantity','number'],['transactionUnit','Transaction Unit','unit'],['serialNumbers','Serial Number(s)','textarea'],['unitPrice','Unit Price','number'],['discount','Discount','number'],['tax','Tax','number'],['dueDate','Due Date','date'],['amountPaid','Amount Paid','number'],['status','Status','select:Draft,Pending,Confirmed,Cancelled']]},
  'sales-adjustment':{title:'Sales Adjustments',section:'salesAdjustments',transaction:true,fields:[['salesReference','Original Sales Reference'],['adjustmentDate','Adjustment Date','date'],['reason','Adjustment Reason'],['previousAmount','Previous Amount','number'],['adjustedAmount','Adjusted Amount','number'],['status','Status','select:Pending,Approved,Rejected']]},
  'sales-return':{title:'Sales Returns',section:'salesReturns',transaction:true,stockEffect:'sales-return',fields:[['salesReference','Original Sales Reference'],['customer','Customer','customer'],['item','Returned Item','item'],['store','Store / Warehouse','location'],['batchNumber','Batch Number'],['quantity','Returned Quantity','number'],['transactionUnit','Transaction Unit','unit'],['serialNumbers','Serial Number(s)','textarea'],['condition','Condition','select:Good,Damaged,Non-restockable'],['reason','Return Reason'],['refundAmount','Refund Amount','number'],['status','Status','select:Draft,Pending,Accepted,Approved,Cancelled']]},
  'purchase-order':{title:'Purchase Orders',section:'purchaseOrders',transaction:true,fields:[['supplier','Supplier','supplier'],['orderDate','Order Date','date'],['expectedDate','Expected Delivery','date'],['item','Item','item'],['quantity','Quantity','number'],['transactionUnit','Transaction Unit','unit'],['unitCost','Unit Cost','number'],['discount','Discount','number'],['tax','Tax','number'],['status','Status','select:Draft,Pending,Confirmed,Cancelled']]},
  'goods-receiving':{title:'Goods Receiving',section:'goodsReceipts',transaction:true,stockEffect:'receive',fields:[['purchaseReference','Purchase Order Reference','purchaseOrder'],['supplier','Supplier','supplier'],['item','Item','item'],['receivedQuantity','Received Quantity','number'],['transactionUnit','Transaction Unit','unit'],['damagedQuantity','Damaged Quantity','number'],['store','Store / Warehouse','location'],['batchNumber','Batch Number'],['serialNumbers','Serial Number(s)','textarea'],['expiryDate','Expiry Date','date'],['receivingDate','Receiving Date','date'],['status','Status','select:Draft,Pending,Confirmed,Cancelled']]},
  'store-request':{title:'Store Requests',section:'storeRequests',transaction:true,fields:[['department','Department'],['employee','Employee','employee'],['item','Required Item','item'],['quantity','Requested Quantity','number'],['transactionUnit','Transaction Unit','unit'],['purpose','Purpose'],['remarks','Remarks'],['requestDate','Request Date','date'],['status','Status','select:Draft,Pending,Approved,Cancelled']]},
  'store-issue':{title:'Store Issues',section:'storeIssues',transaction:true,stockEffect:'issue',fields:[['requestReference','Store Request Reference'],['issuingStore','Issuing Store / Warehouse','location'],['department','Receiving Department'],['item','Item','item'],['batchNumber','Batch Number'],['issuedQuantity','Issued Quantity','number'],['transactionUnit','Transaction Unit','unit'],['serialNumbers','Serial Number(s)','textarea'],['issuingEmployee','Issuing Employee','employee'],['receivingEmployee','Receiving Employee','employee'],['issueDate','Issue Date','date'],['status','Status','select:Draft,Pending,Confirmed,Cancelled']]},
  'store-transfer':{title:'Store Transfers',section:'storeTransfers',transaction:true,stockEffect:'transfer',fields:[['sourceStore','Source Store / Warehouse','location'],['destinationStore','Destination Store / Warehouse','location'],['item','Item','item'],['batchNumber','Batch Number'],['quantity','Quantity','number'],['transactionUnit','Transaction Unit','unit'],['serialNumbers','Serial Number(s)','textarea'],['reason','Transfer Reason'],['authorizedEmployee','Authorized Employee','employee'],['transferDate','Transfer Date','date'],['status','Status','select:Draft,Pending,Confirmed,Cancelled']]},
  'store-return':{title:'Store Returns',section:'storeReturns',transaction:true,stockEffect:'return',fields:[['issueReference','Original Issue Reference'],['employee','Returning Employee','employee'],['store','Store / Warehouse','location'],['item','Item','item'],['batchNumber','Batch Number'],['quantity','Returned Quantity','number'],['transactionUnit','Transaction Unit','unit'],['serialNumbers','Serial Number(s)','textarea'],['condition','Return Condition','select:Good,Damaged,Lost'],['reason','Return Reason'],['returnDate','Return Date','date'],['status','Status','select:Draft,Pending,Confirmed,Cancelled']]},
  'stock-adjustment':{title:'Stock Adjustments',section:'stockAdjustments',transaction:true,stockEffect:'adjust',fields:[['item','Item','item'],['store','Store / Warehouse','location'],['batchNumber','Batch Number'],['systemQuantity','System Quantity','number'],['physicalQuantity','Physical Quantity','number'],['transactionUnit','Transaction Unit','unit'],['reason','Adjustment Reason'],['adjustmentDate','Adjustment Date','date'],['authorizedEmployee','Authorized Employee','employee'],['status','Status','select:Draft,Pending,Approved,Cancelled']]},
  'item-consumption':{title:'Item Consumption',section:'consumptions',transaction:true,stockEffect:'consume',fields:[['department','Department'],['item','Item','item'],['store','Store / Warehouse','location'],['batchNumber','Batch Number'],['quantity','Quantity Consumed','number'],['transactionUnit','Transaction Unit','unit'],['serialNumbers','Serial Number(s)','textarea'],['consumptionDate','Consumption Date','date'],['purpose','Purpose'],['employee','Responsible Employee','employee'],['remarks','Remarks'],['status','Status','select:Draft,Pending,Confirmed,Cancelled']]},
  'opening-balance':{title:'Beginning Balance',section:'openingBalances',transaction:true,stockEffect:'opening',fields:[['item','Item','item'],['store','Store / Warehouse','location'],['date','Beginning Balance Date','date'],['quantity','Opening Quantity','number'],['transactionUnit','Transaction Unit','unit'],['serialNumbers','Serial Number(s)','textarea'],['unitCost','Unit Cost','number'],['batchNumber','Batch Number'],['expiryDate','Expiry Date','date'],['status','Status','select:Draft,Pending,Confirmed,Cancelled']]},
  'supplier-return':{title:'Supplier Returns',section:'supplierReturns',transaction:true,stockEffect:'supplier-return',fields:[['supplier','Supplier','supplier'],['item','Item','item'],['store','Store / Warehouse','location'],['quantity','Returned Quantity','number'],['transactionUnit','Transaction Unit','unit'],['serialNumbers','Serial Number(s)','textarea'],['batchNumber','Batch Number'],['reason','Return Reason'],['returnDate','Return Date','date'],['status','Status','select:Draft,Pending,Confirmed,Cancelled']]}
};

function rowId(row) { return row.id || row.code || row.reference || JSON.stringify(row); }
function getProfileCatalog(data, businessProfile) {
  const type = getBusinessType(businessProfile.businessType);
  return getCatalogRecordsForBusiness(data, type.id, [type.label]);
}
function getCatalogReferences(catalog) {
  return new Set(catalog.flatMap(record => [record.id, record.code, record.name]).filter(Boolean));
}
function belongsToCatalog(record, references) {
  return [record.itemId, record.item, record.productId, record.product, record.itemCode, record.productCode]
    .some(reference => reference && references.has(reference));
}
const approvalStatuses = new Set(['confirmed', 'approved', 'accepted', 'rejected', 'ordered', 'received', 'completed', 'outstanding', 'paid', 'posted', 'reversed']);

export default function GenericModule(){
  const { moduleKey }=useParams();
  if(['item','product','service','employee','customer','supplier'].includes(moduleKey)) return <SystemLibrary moduleKey={moduleKey}/>;
  if(moduleKey==='stock-count') return <PhysicalCount />;
  if(moduleKey==='batch-tracking') return <TrackingRegister type="batch"/>;
  if(moduleKey==='serial-tracking') return <TrackingRegister type="serial"/>;
  return <ConfiguredModule moduleKey={moduleKey}/>;
}

function ConfiguredModule({moduleKey}){
  const data=getData();
  const session=getSession();
  const canCreate=hasPermission(session,moduleKey,'create',data);
  const canEdit=hasPermission(session,moduleKey,'edit',data);
  const canDelete=hasPermission(session,moduleKey,'delete',data);
  const canApprove=hasPermission(session,moduleKey,'approve',data);
  const canExport=hasPermission(session,moduleKey,'export',data);
  const [tick,setTick]=useState(0);
  const [search,setSearch]=useState('');
  const [modal,setModal]=useState(false);
  const [editing,setEditing]=useState(null);
  const [viewOnly,setViewOnly]=useState(false);
  const [statusFilter,setStatusFilter]=useState('');
  const [page,setPage]=useState(1);
  const [sortKey,setSortKey]=useState('reference');
  const [sortDirection,setSortDirection]=useState('desc');

  if(moduleKey==='settings') return <SettingsPanel />;
  if(moduleKey==='messages'||moduleKey==='notifications') return <SimpleInbox type={moduleKey} onChange={()=>setTick(v=>v+1)}/>;
  if(moduleKey==='backup') return <BackupPanel />;
  if(moduleKey==='report-stocks') return <StocksReport />;
  if(moduleKey==='report-sales-management') return <SalesMarketingReport />;
  if(moduleKey.startsWith('report-')) return <Reports keyName={moduleKey} />;

  const config=configs[moduleKey];
  if(!config) return <div className="panel"><div className="empty">Module not found</div></div>;
  const businessProfile=getUserBusinessProfile(session,data.company);
  const businessFeatures=getBusinessFeatures(businessProfile);
  const profileCatalog=getProfileCatalog(data,businessProfile);
  const profileCatalogReferences=getCatalogReferences(profileCatalog);
  const fields=config.fields.filter(([key]) =>
    (key!=='batchNumber'||businessFeatures.batchTracking) &&
    (key!=='expiryDate'||businessFeatures.expirationDates) &&
    (key!=='serialNumbers'||businessFeatures.serialTracking)
  );
  const isExistingRecord = row => !!row?.id && (data[config.section]||[]).some(record=>record.id===row.id);
  const isPosted = row => !!row.postedAt || row.status === 'Posted' || row.status === 'Reversed' ||
    (moduleKey==='purchase-order'&&['Confirmed','Ordered','Received'].includes(row.status)) ||
    (config.stockEffect && (data.stockMovements || []).some(movement => movement.reference === row.reference));
  const moduleRecords=moduleKey==='purchase-order'?(data.purchaseOrders||[]).filter(order=>belongsToCatalog(order,profileCatalogReferences)).map(order=>{
    const references=new Set([order.id,order.reference]);
    const receipts=(data.goodsReceipts||[]).filter(row=>references.has(row.purchaseReference)&&
      belongsToCatalog(row,profileCatalogReferences) &&
      (row.status==='Posted'||(row.status!=='Reversed'&&(data.stockMovements||[]).some(movement=>movement.reference===row.reference))));
    const receivedQuantity=receipts.reduce((sum,row)=>sum+Number(row.baseReceivedQuantity ?? row.receivedQuantity ?? 0),0);
    const orderedQuantity=Number(order.baseQuantity ?? order.quantity ?? 0);
    const item=[...(data.items||[]),...(data.products||[])].find(row=>row.id===order.itemId);
    return {...order,orderedQuantity,baseUnit:item?.baseUnit||item?.uom||item?.unit||'Piece',receivedQuantity,acceptedQuantity:receipts.reduce((sum,row)=>sum+Number(row.baseAcceptedQuantity??row.acceptedQuantity??(Number(row.receivedQuantity ?? 0)-Number(row.damagedQuantity ?? 0))),0),damagedQuantity:receipts.reduce((sum,row)=>sum+Number(row.baseDamagedQuantity ?? row.damagedQuantity ?? 0),0),remainingQuantity:Math.max(0,orderedQuantity-receivedQuantity)};
  }):(data[config.section]||[]).filter(record=>
    !config.transaction || !config.fields.some(([key])=>['item','product','itemId','productId'].includes(key)) ||
    belongsToCatalog(record,profileCatalogReferences)
  );
  const filtered=moduleRecords.filter(r =>
    (!search || JSON.stringify(r).toLowerCase().includes(search.toLowerCase())) &&
    (!statusFilter || String(r.status || '').toLowerCase() === statusFilter.toLowerCase())
  );
  const sorted=[...filtered].sort((a,b)=>{
    const comparison=String(a[sortKey]??'').localeCompare(String(b[sortKey]??''),undefined,{numeric:true,sensitivity:'base'});
    return sortDirection==='asc'?comparison:-comparison;
  });
  const pageSize=10;
  const pageCount=Math.max(1,Math.ceil(sorted.length/pageSize));
  const safePage=Math.min(page,pageCount);
  const rows=sorted.slice((safePage-1)*pageSize,safePage*pageSize);
  const columns=row=>moduleKey==='purchase-order'
    ? ['reference','supplier','item','quantity','transactionUnit','baseUnit','receivedQuantity','acceptedQuantity','damagedQuantity','remainingQuantity','status']
    : Object.keys(row||blank).slice(0,8);
  const blank=Object.fromEntries(fields.map(([k])=>[k,'']));

  const openNew=()=>{const next={...blank}; if(config.transaction){next.id=generateTransactionId();next.reference=generateReferenceNumber(moduleKey.split('-').map(s=>s[0]).join('').toUpperCase());next.status='Draft'} setEditing(next); setViewOnly(false); setModal(true)};
  const save=e=>{
    e.preventDefault();
    if(viewOnly)return;
    const form=Object.fromEntries(new FormData(e.currentTarget).entries());
    const existed=isExistingRecord(editing);
    if(!hasPermission(getSession(),moduleKey,existed?'edit':'create',getData())){alert(`You do not have permission to ${existed?'edit':'create'} records.`);return}
    if(existed&&isPosted(editing)){alert('Posted transactions cannot be edited. Reverse the transaction and create a correction instead.');return}
    const record={...editing,...form};
    if(config.transaction&&config.fields.some(([key])=>['item','product','itemId','productId'].includes(key))&&
      !belongsToCatalog(record,profileCatalogReferences)){
      alert('Select a product assigned to your business profile.');
      return;
    }
    if(config.transaction&&approvalStatuses.has(String(record.status||'').toLowerCase())&&
      !hasPermission(getSession(),moduleKey,'approve',getData())){
      alert('You do not have permission to approve or post this transaction.');
      return;
    }
    record.id=String(existed?record.id:record.id||record.reference||generateTransactionId()).trim();
    record.reference=record.reference||record.id;
    if(moduleKey==='store'||moduleKey==='warehouse') {
      record.name=String(record.name||'').trim();
      record.code=String(record.code||'').trim();
      record.code=record.code||record.id;
      const locations=[...(data.stores||[]),...(data.warehouses||[])];
      const duplicate=locations.some(row=>row.id!==record.id&&(
        (record.name&&normalizeDuplicateKey(row.name)===normalizeDuplicateKey(record.name))||
        (record.code&&normalizeDuplicateKey(row.code)===normalizeDuplicateKey(record.code))
      ));
      const capacity=record.capacity===''||record.capacity===undefined?null:Number(record.capacity);
      if(!record.name||!record.code||duplicate||record.id&&locations.some(row=>normalizeDuplicateKey(row.id)===normalizeDuplicateKey(record.id)&&row.id!==editing?.id)||
        (capacity!==null&&(!Number.isFinite(capacity)||capacity<0))){
        alert(duplicate?'Store and warehouse names/codes must be unique.':capacity!==null&&(!Number.isFinite(capacity)||capacity<0)?'Storage capacity must be a non-negative number.':'Location ID, code, and name must be valid and unique.');
        return;
      }
      if(capacity!==null) record.capacity=capacity;
      record.status=record.status||'Active';
    }
    record.date=record.date||record.receivingDate||record.issueDate||record.transferDate||record.returnDate||record.adjustmentDate||record.consumptionDate||record.orderDate||new Date().toISOString().slice(0,10);
    if(config.transaction){
      if(moduleKey==='cash-sales'||moduleKey==='credit-sales'){
        const subtotal=Number(record.quantity||0)*Number(record.unitPrice||0);
        record.subtotal=subtotal-Number(record.discount||0);
        record.grandTotal=record.subtotal+Number(record.tax||0);
        if(moduleKey==='credit-sales'){
          record.outstandingBalance=Math.max(0,record.grandTotal-Number(record.amountPaid||0));
          record.creditStatus=record.outstandingBalance<=0?'Paid':'Outstanding';
        }
      }
      record.status=record.status||'Draft';
      try {
        saveInventoryTransaction(config.section,record,config.stockEffect||'');
      } catch(error) {
        alert(error.message);
        return;
      }
    } else updateData(config.section, current=>{
      const list=current||[];
      return existed?list.map(r=>r.id===record.id?record:r):[record,...list];
    });
    logActivity(`${existed?'Updated':'Created'} ${config.title} record`,config.title,existed?'Update':'Create',record.reference||record.id);
    setModal(false); setTick(v=>v+1);
  };
  const remove=row=>{
    if(!hasPermission(getSession(),moduleKey,'delete',getData())){alert('You do not have permission to delete records.');return}
    if(isPosted(row)){alert('Posted transactions cannot be deleted. Reverse the transaction instead.');return}
    if(moduleKey==='store'||moduleKey==='warehouse'){
      const locationFields=['store','warehouse','location','issuingStore','sourceStore','destinationStore'];
      const sections=['stockBalances','stockMovements','goodsReceipts','sales','creditSales','salesReturns','storeIssues','storeTransfers','storeReturns','stockAdjustments','consumptions','openingBalances','supplierReturns'];
      const inUse=sections.some(section=>(data[section]||[]).some(record=>
        [record.locationId,record.storeId,record.warehouseId,record.issuingStoreId,record.sourceStoreId,record.destinationStoreId].includes(row.id)||
        locationFields.some(field=>record[field]===row.name)
      ));
      if(inUse){alert('This location is referenced by stock or transactions and cannot be deleted.');return}
    }
    if(!window.confirm(`Delete this ${config.title.toLowerCase()} record?`))return;
    deleteData(config.section,row.id); logActivity(`Deleted ${config.title} record`,config.title,'Delete',row.reference||row.id); setTick(v=>v+1);
  };
  const reverse=row=>{
    if(!hasPermission(getSession(),moduleKey,'approve',getData())){alert('You do not have permission to reverse transactions.');return}
    const reason=window.prompt('Enter the reason for reversing this posted transaction:');
    if(reason===null)return;
    try {
      reverseInventoryTransaction(config.section,row.id,reason,config.stockEffect);
      logActivity(`Reversed ${config.title} record`,config.title,'Reverse',row.reference||row.id);
      setTick(v=>v+1);
    } catch(error) {
      alert(error.message);
    }
  };
  const view=row=>{setEditing(row);setViewOnly(true);setModal(true)};
  const exportExcel=()=>{if(!hasPermission(getSession(),moduleKey,'export',getData())){alert('You do not have permission to export.');return}const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),config.title);XLSX.writeFile(wb,`${config.title}.xlsx`);}
  const exportPdf=()=>{if(!hasPermission(getSession(),moduleKey,'export',getData())){alert('You do not have permission to export.');return}const doc=new jsPDF();doc.text(`NEXORA - ${config.title}`,14,16);autoTable(doc,{head:[Object.keys(rows[0]||blank).slice(0,8)],body:rows.map(r=>Object.values(r).slice(0,8)),startY:22});doc.save(`${config.title}.pdf`);}
  const print=()=>{if(!hasPermission(getSession(),moduleKey,'export',getData())){alert('You do not have permission to print.');return}window.print();}

  return <div><div className="page-heading"><div><p>{config.transaction?'Transactions':'Management'}</p><h1>{config.title}</h1></div><div className="button-row">{canExport&&<><button onClick={exportPdf}>PDF</button><button onClick={exportExcel}>Excel</button><button onClick={print}>Print</button></>}{canCreate&&<button className="primary" onClick={openNew}>+ New</button>}</div></div>
  <section className="panel"><div className="filter-bar"><input placeholder={`Search ${config.title.toLowerCase()}...`} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/><select value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPage(1)}}><option value="">All statuses</option>{['Draft','Pending','In Progress','Confirmed','Approved','Accepted','Posted','Rejected','Cancelled','Reversed','Outstanding','Paid'].map(status=><option key={status}>{status}</option>)}</select><button onClick={()=>{setSearch('');setStatusFilter('');setPage(1)}}>Clear Filter</button></div>
  <div className="table-wrap"><table><thead><tr>{columns(rows[0]||blank).map(k=><th key={k} aria-sort={sortKey===k?(sortDirection==='asc'?'ascending':'descending'):undefined}><button type="button" className="table-sort-button" onClick={()=>{setSortKey(k);setSortDirection(current=>sortKey===k&&current==='asc'?'desc':'asc');setPage(1)}}>{k.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase())}{sortKey===k?(sortDirection==='asc'?' ↑':' ↓'):''}</button></th>) }<th>Actions</th></tr></thead><tbody>{rows.map(r=><tr key={rowId(r)}>{columns(r).map(k=><td key={k}>{k==='status'&&r[k]?<span className={`status ${String(r[k]).toLowerCase().replace(/[^a-z0-9]+/g,'-')}`}>{String(r[k])}</span>:String(r[k]??'')}</td>) }<td className="row-actions"><button onClick={()=>view(r)}>View Details</button>{!isPosted(r)&&canEdit&&<button onClick={()=>{setEditing(r);setViewOnly(false);setModal(true)}}>Edit</button>}{!isPosted(r)&&canDelete&&<button className="danger" onClick={()=>remove(r)}>Delete</button>}{isPosted(r)&&r.status!=='Reversed'&&config.stockEffect&&canApprove&&<button className="danger" onClick={()=>reverse(r)}>Reverse</button>}</td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No records found</div>}</div><div className="pagination"><button disabled={safePage<=1} onClick={()=>setPage(safePage-1)}>Previous</button><span>Page {safePage} of {pageCount}</span><button disabled={safePage>=pageCount} onClick={()=>setPage(safePage+1)}>Next</button></div></section>
  {modal&&  <div className="modal-backdrop"><form className="modal wide" onSubmit={save}><div className="modal-head"><h2>{viewOnly||isPosted(editing)?'View Details':isExistingRecord(editing)?'Edit':'New'} {config.title}</h2><button type="button" onClick={()=>setModal(false)}>×</button></div><div className="form-grid">{editing.reference&&<label>Reference<input name="reference" defaultValue={editing.reference} readOnly/></label>}{fields.map(([key,label,type])=><Field key={key} name={key} label={label} type={type} value={key==='item'?(editing.itemId||editing.item||''):editing[key]||''} data={data} businessFeatures={businessFeatures} businessCatalog={profileCatalog} businessCatalogReferences={profileCatalogReferences} moduleKey={moduleKey} readOnly={viewOnly||isPosted(editing)||(key==='id'&&['store','warehouse'].includes(moduleKey)&&isExistingRecord(editing))} required={(!!config.stockEffect&&['item','store','issuingStore','sourceStore','destinationStore','quantity','issuedQuantity','receivedQuantity','physicalQuantity','purchaseReference'].includes(key))||(config.transaction&&['purchase-order','store-request'].includes(moduleKey)&&['item','quantity'].includes(key))||(key==='supplier'&&['purchase-order','goods-receiving','supplier-return'].includes(key))||(moduleKey==='sales-return'&&['salesReference','condition'].includes(key))||(moduleKey==='store-return'&&['issueReference','condition'].includes(key))||((moduleKey==='store'||moduleKey==='warehouse')&&key==='name')||(config.stockEffect==='adjust'&&key==='reason')}/>)}
  {moduleKey==='employee'&&<><label>Initial password<input name="initialPassword" type="password" autoComplete="new-password" readOnly={viewOnly||isPosted(editing)}/></label><label>Confirm initial password<input name="confirmPassword" type="password" autoComplete="new-password" readOnly={viewOnly||isPosted(editing)}/></label></>}</div><div className="form-actions"><button type="button" onClick={()=>setModal(false)}>Close</button>{!viewOnly&&!isPosted(editing)&&!isExistingRecord(editing)&&canCreate&&<button type="button" onClick={()=>setEditing(blank)}>Clear</button>}{!viewOnly&&!isPosted(editing)&&(isExistingRecord(editing)?canEdit:canCreate)&&<button className="primary">Save</button>}</div></form></div>}
  </div>
}

function PhysicalCount(){
  const [tick,setTick]=useState(0);
  const [form,setForm]=useState({itemId:'',locationId:'',batchNumber:'',employee:'',countDate:new Date().toISOString().slice(0,10),physicalQuantity:'',serialNumbers:'',reason:''});
  const data=getData();
  const session=getSession();
  const businessProfile=getUserBusinessProfile(session,data.company);
  const profileCatalog=getProfileCatalog(data,businessProfile);
  const profileCatalogReferences=getCatalogReferences(profileCatalog);
  const canCreate=hasPermission(session,'stock-count','create',data);
  const canApprove=hasPermission(session,'stock-count','approve',data);
  const items=profileCatalog.filter(item=>![item.state,item.status].some(status=>['Inactive','Archived'].includes(status)));
  const locations=[...(data.stores||[]),...(data.warehouses||[])].filter(location=>![location.state,location.status].some(status=>['Inactive','Archived'].includes(status)));
  const item=items.find(row=>row.id===form.itemId);
  const location=locations.find(row=>row.id===form.locationId);
  const tracking=String(item?.trackingMethod||'').toLowerCase();
  const requiresBatch=['batch','lot','expiry','batch-expiry'].includes(tracking);
  const batches=getBatchRecords(data).filter(row=>belongsToCatalog(row,profileCatalogReferences)&&row.itemId===item?.id&&row.locationId===location?.id);
  const systemQuantity=item&&location?getStockBalance(data,item.id,location.id,form.batchNumber||''):0;
  const saveCount=event=>{
    event.preventDefault();
    if(!hasPermission(getSession(),'stock-count','create',getData())){alert('You do not have permission to create a physical count.');return}
    const physical=Number(form.physicalQuantity);
    if(!item||!location){alert('Select an item and store or warehouse.');return}
    if(!form.employee){alert('Select the employee who performed the count.');return}
    if(form.physicalQuantity===''||!Number.isFinite(physical)||physical<0){alert('Physical quantity must be a non-negative number.');return}
    if(requiresBatch&&!form.batchNumber){alert('Select a batch for this tracked item.');return}
    if(tracking==='serial'&&form.serialNumbers.trim()&&physical-systemQuantity===0){alert('Serial numbers are only needed when the count difference is not zero.');return}
    if(!form.reason.trim()){alert('A count reason is required.');return}
    const reference=generateReferenceNumber('COUNT');
    const record={
      id:generateTransactionId('COUNT'),
      reference,
      itemId:item.id||item.code,
      item:item.name||item.code,
      locationId:location.id,
      location:location.name,
      store:location.name,
      batchNumber:form.batchNumber,
      countDate:form.countDate,
      date:form.countDate,
      employee:form.employee,
      systemQuantity,
      physicalQuantity:physical,
      difference:physical-systemQuantity,
      unit:item.baseUnit||item.uom||item.unit||'Piece',
      serialNumbers:form.serialNumbers,
      reason:form.reason.trim(),
      status:'Counted'
    };
    updateData('stockCounts',rows=>[record,...(rows||[])]);
    setForm({itemId:'',locationId:'',batchNumber:'',employee:'',countDate:new Date().toISOString().slice(0,10),physicalQuantity:'',serialNumbers:'',reason:''});
    setTick(value=>value+1);
  };
  const createAdjustment=count=>{
    if(!hasPermission(getSession(),'stock-count','approve',getData())){alert('You do not have permission to create a stock adjustment.');return}
    if(count.adjustmentReference){alert('An adjustment has already been created for this count.');return}
    const adjustment={
      id:generateTransactionId('ADJ'),
      reference:generateReferenceNumber('ADJ'),
      countReference:count.reference,
      itemId:count.itemId,
      item:count.item,
      locationId:count.locationId,
      store:count.store,
      batchNumber:count.batchNumber||'',
      physicalQuantity:count.physicalQuantity,
      serialNumbers:count.serialNumbers||'',
      systemQuantity:count.systemQuantity,
      reason:`Physical count ${count.reference}: ${count.reason}`,
      adjustmentDate:count.countDate,
      date:count.countDate,
      status:'Pending'
    };
    try{
      saveInventoryTransaction('stockAdjustments',adjustment,'adjust');
      updateData('stockCounts',rows=>(rows||[]).map(row=>row.id===count.id?{...row,status:'Adjustment Pending',adjustmentReference:adjustment.reference}:row));
      setTick(value=>value+1);
    }catch(error){alert(error.message)}
  };
  const counts=(data.stockCounts||[]).filter(count=>belongsToCatalog(count,profileCatalogReferences)).map(count=>{
    const adjustment=(data.stockAdjustments||[]).find(row=>row.countReference===count.reference);
    return {...count,displayStatus:adjustment?.status==='Posted'?'Adjusted':adjustment?.status||count.status};
  });
  return <div>
    <div className="page-heading"><div><p>Inventory Control</p><h1>Physical Stock Count</h1></div><button onClick={()=>setTick(value=>value+1)}>Refresh</button></div>
    <section className="panel"><form className="form-grid" onSubmit={saveCount}><fieldset disabled={!canCreate} className="permission-fieldset">
      <label>Product / Item<select required value={form.itemId} onChange={event=>setForm({...form,itemId:event.target.value,batchNumber:''})}><option value="">Select...</option>{items.map(row=><option key={row.id} value={row.id}>{row.name} ({row.code})</option>)}</select></label>
      <label>Store / Warehouse<select required value={form.locationId} onChange={event=>setForm({...form,locationId:event.target.value,batchNumber:''})}><option value="">Select...</option>{locations.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      {requiresBatch&&<label>Batch Number<select required value={form.batchNumber} onChange={event=>setForm({...form,batchNumber:event.target.value})}><option value="">Select...</option>{batches.map(batch=><option key={batch.id} value={batch.batchNumber}>{batch.batchNumber} ({batch.availableQuantity} available)</option>)}</select></label>}
      <label>Count Date<input required type="date" value={form.countDate} onChange={event=>setForm({...form,countDate:event.target.value})}/></label>
      <label>Employee<select required value={form.employee} onChange={event=>setForm({...form,employee:event.target.value})}><option value="">Select...</option>{(data.employees||[]).map(row=><option key={row.id} value={row.fullName}>{row.fullName}</option>)}</select></label>
      <label>System Quantity ({item?.baseUnit||item?.uom||item?.unit||'base units'})<input readOnly value={systemQuantity}/></label>
      <label>Physical Quantity<input required type="number" min="0" step="any" value={form.physicalQuantity} onChange={event=>setForm({...form,physicalQuantity:event.target.value})}/></label>
      <label>Difference<input readOnly value={form.physicalQuantity===''?'':Number(form.physicalQuantity)-systemQuantity}/></label>
      {tracking==='serial'&&<label>Serial Number(s) to Add / Remove<textarea value={form.serialNumbers} onChange={event=>setForm({...form,serialNumbers:event.target.value})}/></label>}
      <label>Adjustment Reason<textarea required value={form.reason} onChange={event=>setForm({...form,reason:event.target.value})}/></label>
      {canCreate&&<div className="form-actions"><button className="primary">Save Count</button></div>}
    </fieldset></form></section>
    <section className="panel"><h2>Count History</h2><DataTable
      columns={[
        { key: 'reference', label: 'Reference' },
        { key: 'countDate', label: 'Date' },
        { key: 'employee', label: 'Employee' },
        { key: 'item', label: 'Item' },
        { key: 'location', label: 'Location' },
        { key: 'batchNumber', label: 'Batch' },
        { key: 'systemQuantity', label: 'System' },
        { key: 'physicalQuantity', label: 'Physical' },
        { key: 'difference', label: 'Difference' },
        { key: 'reason', label: 'Reason' },
        { key: 'displayStatus', label: 'Status', status: true },
        { key: 'adjustmentReference', label: 'Adjustment', render: (value, count) => value || (count.difference === 0 ? 'No difference' : canApprove ? <button onClick={() => createAdjustment(count)}>Create adjustment</button> : 'Pending review') }
      ]}
      rows={counts}
      searchPlaceholder="Search stock counts..."
      emptyMessage="No physical counts recorded."
    /></section>
  </div>;
}

function TrackingRegister({type}){
  const [tick,setTick]=useState(0);
  const data=getData();
  const businessProfile=getUserBusinessProfile(getSession(),data.company);
  const profileCatalogReferences=getCatalogReferences(getProfileCatalog(data,businessProfile));
  const isBatch=type==='batch';
  const rows=(isBatch?getBatchRecords(data):(data.serialNumbers||[])).filter(row=>belongsToCatalog(row,profileCatalogReferences));
  const columns=isBatch
    ? ['batchNumber','item','supplier','grnReference','receivingDate','expiryDate','receivedQuantity','availableQuantity','location']
    : ['serialNumber','item','batchNumber','receivingReference','location','status','lastTransactionReference'];
  return <div data-refresh={tick}><div className="page-heading"><div><p>Inventory Tracking</p><h1>{isBatch?'Batch / Lot Register':'Serial Number Register'}</h1></div><button onClick={()=>setTick(value=>value+1)}>Refresh</button></div>
    <section className="panel"><DataTable
      columns={columns.map(column => ({ key: column, label: column.replace(/([A-Z])/g,' $1').replace(/^./,char=>char.toUpperCase()), status: column === 'status' }))}
      rows={rows}
      searchPlaceholder="Search tracking records..."
      emptyMessage="No tracking records found."
    /></section>
  </div>;
}

function Field({name,label,type='',value,data,businessFeatures,businessCatalog=[],businessCatalogReferences,moduleKey,required=false,readOnly=false}){
  if(type?.startsWith('select:')) return <label>{label}<select name={name} defaultValue={value} required={required} disabled={readOnly}><option value="">Select...</option>{type.slice(7).split(',').map(v=><option key={v}>{v}</option>)}</select></label>;
  if(type==='textarea') return <label>{label}<textarea name={name} defaultValue={value} required={required} readOnly={readOnly}/></label>;
  if(type==='purchaseOrder'){
    const orders=(data.purchaseOrders||[]).filter(order=>order.status!=='Cancelled'&&belongsToCatalog(order,businessCatalogReferences));
    const selected=orders.find(order=>order.id===value||order.reference===value);
    return <label>{label}<select name={name} defaultValue={selected?.id||''} required={required} disabled={readOnly}><option value="">Select...</option>{orders.map(order=><option key={order.id} value={order.id}>{order.reference} — {order.item} ({order.quantity})</option>)}</select></label>;
  }
  if(type==='unit'){
    const units=(data.units||[]).filter(unit=>unit.state!=='Inactive');
    const current=value&&!units.some(unit=>unit.name===value)?[value]:[];
    return <label>{label}<select name={name} defaultValue={value} disabled={readOnly}><option value="">Use item default</option>{[...units.map(unit=>unit.name),...current].map(unit=><option key={unit}>{unit}</option>)}</select></label>;
  }
  if(type==='location'){
    const options=[
      ...(data.stores||[]).map(row=>({...row,locationType:'store'})),
      ...(businessFeatures?.warehouses ? (data.warehouses||[]).map(row=>({...row,locationType:'warehouse'})) : [])
    ].filter(row=>!['Inactive','Archived'].includes(row.status)&&!['Inactive','Archived'].includes(row.state));
    const selected=options.find(row=>row.id===value||row.name===value);
    return <label>{label}<select name={name} defaultValue={selected?.id||''} required={required} disabled={readOnly}><option value="">Select...</option>{options.map(row=><option key={row.id} value={row.id}>{row.name}{row.locationType==='warehouse'?' (Warehouse)':''}</option>)}</select></label>;
  }
  if(type==='item'||type==='customer'||type==='supplier'||type==='employee'){
    const section=type==='item'?['items','products']:type==='customer'?['customers']:type==='supplier'?['suppliers']:['employees'];
    let options=type==='item'?businessCatalog:[].concat(...section.map(s=>data[s]||[]));
    if(type==='item'&&['cash-sales','credit-sales','sales-return'].includes(moduleKey)){
      options=options.filter(row=>data.products?.some(product=>product.id===row.id)||row.isSellable===true);
    }
    options=options.filter(row=>!['Inactive','Archived'].includes(row.state)&&!['Inactive','Archived'].includes(row.status));
    const selected=options.find(row=>row.id===value||row.code===value||row.name===value||row.fullName===value);
    return <label>{label}<select name={name} defaultValue={selected?.id||selected?.code||''} required={required} disabled={readOnly}><option value="">Select...</option>{options.map((o,i)=><option key={o.id||i} value={o.id||o.code}>{o.name||o.fullName||o.code}</option>)}</select></label>;
  }
  return <label>{label}<input name={name} type={type||'text'} defaultValue={value} required={required} readOnly={readOnly}/></label>;
}

function SimpleInbox({type,onChange}) {
  const data=getData();
  const session=getSession();
  const canCreate=hasPermission(session,type,'create',data);
  const canEdit=hasPermission(session,type,'edit',data);
  const [text,setText]=useState('');
  const rows=data[type]||[];
  const create=e=>{e.preventDefault();if(!hasPermission(getSession(),type,'create',getData())){alert('You do not have permission to create messages.');return}updateData(type,[{id:generateReferenceNumber(type[0].toUpperCase()),subject:type==='messages'?text:'Local notification',body:type==='messages'?text:'Important application reminder',date:new Date().toISOString(),read:false},...rows]);setText('');onChange();logActivity(`${type==='messages'?'Message':'Notification'} created`,type==='messages'?'Messages':'Notifications','Create')};
  const markRead=row=>{if(!hasPermission(getSession(),type,'edit',getData()))return;updateData(type,(rows||[]).map(r=>r.id===row.id?{...r,read:true}:r));onChange()};
  return <div><div className="page-heading"><div><p>Communication</p><h1>{type==='messages'?'Messages':'Notifications'}</h1></div></div><section className="panel">{canCreate&&<form className="filter-bar" onSubmit={create}><input required placeholder={type==='messages'?'New demonstration message':'New reminder'} value={text} onChange={e=>setText(e.target.value)}/><button className="primary">Create</button></form>}<div className="message-list">{rows.map(r=><button disabled={!canEdit} className={`message-row ${r.read?'':'unread'}`} key={r.id} onClick={()=>markRead(r)}><span>{r.subject?.[0]||'N'}</span><div><b>{r.subject}</b><small>{r.body}</small></div><time>{r.date?.slice(0,10)}</time></button>)}</div>{!rows.length&&<div className="empty">No {type}</div>}</section></div>
}

function SettingsPanel(){
  const { t } = useTranslation();
  const data=getData();
  const [company,setCompany]=useState(data.company||{name:'',branch:'',businessType:'generalRetail',featureOverrides:{}});
  const [permissions,setPermissions]=useState(data.permissions||{userOverrides:{}});
  const [userRoles,setUserRoles]=useState(()=>Object.fromEntries((data.users||[]).map(user=>[user.username,getUserRoles(user)])));
  const [userBusinessTypes,setUserBusinessTypes]=useState(()=>Object.fromEntries((data.users||[]).map(user=>[user.username,getBusinessType(user.businessType||data.company?.businessType).id])));
  const [selectedUser,setSelectedUser]=useState(data.users?.[0]?.username||'');
  const [permissionModuleSearch,setPermissionModuleSearch]=useState('');
  const [message,setMessage]=useState('');
  const session=getSession();
  const canManage=hasPermission(session,'settings','manageSettings',data);
  const features=getBusinessFeatures(company);
  const selectedUserRecord=(data.users||[]).find(user=>user.username===selectedUser);
  const selectedRoles=userRoles[selectedUser] || getUserRoles(selectedUserRecord);
  const selectedBusinessType=getBusinessType(userBusinessTypes[selectedUser] || selectedUserRecord?.businessType || company.businessType).id;
  const permissionUser=selectedUserRecord
    ? {...selectedUserRecord,role:selectedRoles[0]||'',roles:selectedRoles}
    : null;
  const permissionData={...data,permissions};
  const save=e=>{
    e.preventDefault();
    if(!hasPermission(getSession(),'settings','manageSettings',getData())){setMessage(t('common.noPermission'));return}
    if(selectedUser && selectedRoles.length===0){setMessage(t('settings.roleRequired'));return}
    const current=getData();
    current.company={...current.company,...company,onboardingComplete:true};
    current.permissions={...current.permissions,userOverrides:permissions.userOverrides||{}};
    current.users=(current.users||[]).map(user=>user.username===selectedUser
      ? {...user,role:selectedRoles[0],roles:selectedRoles,businessType:selectedBusinessType}
      : user);
    current.employees=(current.employees||[]).map(employee=>employee.username===selectedUser
      ? {...employee,role:selectedRoles[0],roles:selectedRoles,businessType:selectedBusinessType}
      : employee);
    saveData(current);
    setMessage(t('settings.saved'));
    logActivity('Business profile and permissions updated','Settings','Update');
  };
  const toggleFeature=key=>setCompany(current=>({...current,featureOverrides:{...current.featureOverrides,[key]:!features[key]}}));
  const setPermission=(module,action,enabled)=>{
    setPermissions(current=>({
      ...current,
      userOverrides:{
        ...(current.userOverrides||{}),
        [selectedUser]:{
          ...(current.userOverrides?.[selectedUser]||{}),
          [`${module}.${action}`]:enabled
        }
      }
    }));
  };
  const toggleRole=role=>setUserRoles(current=>{
    const roles=current[selectedUser] || getUserRoles(selectedUserRecord);
    return {
      ...current,
      [selectedUser]:roles.includes(role)
        ? roles.filter(value=>value!==role)
        : [...roles,role]
    };
  });
  const setBusinessType=businessType=>setCompany(current=>({...current,businessType,featureOverrides:{}}));
  return <div>
    <div className="page-heading"><div><p>{t('settings.configuration')}</p><h1>{t('settings.applicationSettings')}</h1></div></div>
    <section className="panel security-panel" id="business-settings">
      <form className="form-grid" onSubmit={save}>
        <label>{t('settings.companyName')}<input value={company.name||''} onChange={e=>setCompany({...company,name:e.target.value})} disabled={!canManage}/></label>
        <label>{t('settings.businessBranch')}<input value={company.branch||''} onChange={e=>setCompany({...company,branch:e.target.value})} disabled={!canManage}/></label>
        <label>{t('settings.businessType')}<select value={getBusinessType(company.businessType).id} onChange={e=>setBusinessType(e.target.value)} disabled={!canManage}>{BUSINESS_TYPES.map(type=><option key={type.id} value={type.id}>{t(`businessTypes.${type.id}`)}</option>)}</select></label>
        <LanguageSelector />
        <div className="settings-feature-section">
          <h2>{t('settings.enabledFeatures')}</h2>
          <p>{t('settings.featureChangeNotice')}</p>
          <div className="feature-toggle-list settings-feature-list">{Object.keys(getBusinessType(company.businessType).features).map(key=><label key={key}>
            <span>{t(`features.${key}`)}</span>
            <input type="checkbox" checked={!!features[key]} disabled={!canManage} onChange={()=>toggleFeature(key)}/>
          </label>)}</div>
        </div>
        <div className="settings-permission-section" id="users-permissions">
          <h2>{t('settings.userPermissions')}</h2>
          <p>{t('settings.permissionDescription')}</p>
          <label>{t('settings.userAccount')}<select value={selectedUser} onChange={e=>setSelectedUser(e.target.value)} disabled={!canManage}>{(data.users||[]).map(user=><option key={user.username} value={user.username}>{user.employeeName||user.username} — {getUserRoles(user).join(', ')} — {t(`businessTypes.${getBusinessType(user.businessType||company.businessType).id}`)}</option>)}</select></label>
          {selectedUserRecord ? <>
          <label>{t('settings.userBusinessProfile')}<select value={selectedBusinessType} onChange={event=>setUserBusinessTypes(current=>({...current,[selectedUser]:event.target.value}))} disabled={!canManage}>{BUSINESS_TYPES.map(type=><option key={type.id} value={type.id}>{t(`businessTypes.${type.id}`)}</option>)}</select></label>
          <fieldset className="permission-role-list" disabled={!canManage}>
            <legend>{t('settings.assignedRoles')}</legend>
            {USER_ROLES.map(role=><label key={role}><input type="checkbox" checked={selectedRoles.includes(role)} onChange={()=>toggleRole(role)}/>{role}</label>)}
          </fieldset>
          <label className="permission-search">{t('settings.filterModules')}<input type="search" value={permissionModuleSearch} onChange={event=>setPermissionModuleSearch(event.target.value)} placeholder={t('settings.searchPermissions')}/></label>
          <div className="table-wrap permission-table-wrap"><table className="permission-table">
            <thead><tr><th>Module</th>{getPermissionActions().map(action=><th key={action}>{action}</th>)}</tr></thead>
            <tbody>{getPermissionModules().filter(module=>module.replace(/-/g,' ').toLowerCase().includes(permissionModuleSearch.toLowerCase())).map(module=><tr key={module}><th>{module.replace(/-/g,' ')}</th>{getPermissionActions().map(action=>{
              const isOwnSettingsGuard=selectedUser===session?.username&&module==='settings'&&action==='manageSettings';
              return <td key={action}><input type="checkbox" aria-label={`${module} ${action}`} checked={hasPermission(permissionUser,module,action,permissionData)} disabled={!canManage||isOwnSettingsGuard} onChange={event=>setPermission(module,action,event.target.checked)}/></td>;
            })}</tr>)}</tbody>
          </table></div></> : <div className="empty">{t('settings.noUsers')}</div>}
        </div>
        {message&&<div className="settings-message" role="status">{message}</div>}
        <div className="form-actions"><button className="primary" disabled={!canManage}>{t('common.saveChanges')}</button></div>
      </form>
    </section>
  </div>
}

function BackupPanel(){
  const [result,setResult]=useState('');
  const session=getSession();
  const data=getData();
  const canExport=hasPermission(session,'backup','export',data);
  const canImport=hasPermission(session,'backup','edit',data);
  const canClear=hasPermission(session,'backup','delete',data);
  const exportBackup=()=>{
    if(!hasPermission(getSession(),'backup','export',getData())){setResult('You do not have permission to export a backup.');return}
    const blob=new Blob([JSON.stringify(getData(),null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`nexora-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);setResult('Backup downloaded.');
  };
  const importBackup=e=>{
    if(!hasPermission(getSession(),'backup','edit',getData())){setResult('You do not have permission to restore a backup.');return}
    const file=e.target.files?.[0];if(!file)return;
    const reader=new FileReader();reader.onload=()=>{
      try{
        const parsed=JSON.parse(reader.result);if(!parsed||typeof parsed!=='object'||!parsed.company||!Array.isArray(parsed.users))throw new Error('Invalid structure');
        if(!window.confirm('Restore this backup? Existing application data will be replaced.'))return;
        saveData(parsed);setResult('Backup restored successfully.');window.location.reload();
      }catch(err){setResult('Invalid backup file: '+err.message)}
    };reader.readAsText(file);
  };
  const clearAll=()=>{if(!hasPermission(getSession(),'backup','delete',getData())){setResult('You do not have permission to clear application data.');return}if(!window.confirm('Clear all demo data? This cannot be undone.'))return;clearData();setResult('All demo data cleared.');window.location.reload()};
  return <div><div className="page-heading"><div><p>System</p><h1>Backup & Restore</h1></div></div><section className="panel backup-panel">{result&&<div className="success-banner">{result}</div>}{canExport&&<div className="backup-card"><b>Export backup</b><p>Download all NEXORA data as a JSON file.</p><button className="primary" onClick={exportBackup}>Export Backup</button></div>}{canImport&&<div className="backup-card"><b>Import backup</b><p>Restore a previously exported backup.</p><label className="file-button">Import Backup<input type="file" accept=".json,application/json" onChange={importBackup}/></label></div>}{canClear&&<div className="backup-card danger-card"><b>Clear all demo data</b><p>This permanently replaces the local demo dataset.</p><button className="danger" onClick={clearAll}>Clear All Demo Data</button></div>}</section></div>
}

const stockReportTabs = [
  ['Stock Balance', 'report-stock-balance'],
  ['Bin Cards', 'report-bin-cards'],
  ['Stock Ledger', 'report-stock-ledger'],
  ['Minimum Stock', 'report-minimum-stock'],
  ['Expiry Report', 'report-expiry'],
  ['Beginning Balance', 'report-beginning-balance'],
  ['Physical Count Differences', 'report-stock-counts'],
  ['Batch / Lot Report', 'report-batches'],
  ['Serial Number Report', 'report-serial-tracking']
];

function StocksReport(){
  const [activeReport,setActiveReport]=useState(stockReportTabs[0][1]);
  const data=getData();
  const businessProfile=getUserBusinessProfile(getSession(),data.company);
  const visibleReports=stockReportTabs.filter(([,key])=>isBusinessModuleEnabled(businessProfile,key));
  return <div>
    <div className="page-heading"><div><p>Inventory Reports</p><h1>Stocks Report</h1></div></div>
    <nav className="stock-report-tabs" aria-label="Inventory report tabs">
      {visibleReports.map(([label,key])=><button key={key} className={activeReport===key?'active':''} onClick={()=>setActiveReport(key)}>{label}</button>)}
    </nav>
    <Reports key={activeReport} keyName={visibleReports.some(([,key])=>key===activeReport)?activeReport:visibleReports[0]?.[1]||'report-stock-balance'}/>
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
    <div className="page-heading"><div><p>Sales & Marketing Reports</p><h1>Sales and Marketing Management System Report</h1></div></div>
    <div className="sales-report-layout">
      <nav className="sales-report-list" aria-label="Sales and marketing reports">
        <h2>Reports</h2>
        {salesReportTabs.map(([label,key],index)=><button key={key} className={activeReport===key?'active':''} onClick={()=>setActiveReport(key)}><span>{String(index+1).padStart(2,'0')}</span><b>{label}</b><em>›</em></button>)}
      </nav>
      <div className="sales-report-content"><Reports key={activeReport} keyName={activeReport}/></div>
    </div>
  </div>;
}

function Reports({keyName}){
  const data=getData();
  const session=getSession();
  const canExport=hasPermission(session,keyName,'export',data);
  const businessProfile=getUserBusinessProfile(session,data.company);
  const profileCatalogReferences=getCatalogReferences(getProfileCatalog(data,businessProfile));
  const sales=[...(data.sales||[]),...(data.creditSales||[])].filter(row=>belongsToCatalog(row,profileCatalogReferences));
  const salesReferences=new Set(sales.flatMap(row=>[row.id,row.reference]).filter(Boolean));
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('');
  const title=keyName.replace('report-','').replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  let rows=[];
  if(keyName==='report-cash-sales') rows=(data.sales||[]).filter(row=>belongsToCatalog(row,profileCatalogReferences));
  else if(keyName==='report-credit-sales') rows=(data.creditSales||[]).filter(row=>belongsToCatalog(row,profileCatalogReferences));
  else if(keyName==='report-sales-adjustment') rows=(data.salesAdjustments||[]).filter(row=>salesReferences.has(row.salesReference));
  else if(keyName==='report-sales-return') rows=(data.salesReturns||[]).filter(row=>belongsToCatalog(row,profileCatalogReferences));
  else if(keyName==='report-customer-sales'){
    const totals={};
    sales.forEach(row=>{const customer=row.customer||'Walk-in';totals[customer]=(totals[customer]||0)+Number(row.grandTotal||row.totalAmount||0)});
    rows=Object.entries(totals).map(([customer,total])=>({customer,total}));
  }else if(keyName==='report-product-sales'){
    const totals={};
    sales.forEach(row=>{const item=row.item||'Unknown';totals[item]=(totals[item]||0)+Number(row.quantity||0)});
    rows=Object.entries(totals).map(([item,quantity])=>({item,quantity}));
  }else if(keyName==='report-daily-sales'){
    const today=new Date().toISOString().slice(0,10);
    rows=sales.filter(row=>(row.date||row.salesDate||'').slice(0,10)===today);
  }else if(keyName==='report-monthly-sales'){
    const month=new Date().toISOString().slice(0,7);
    rows=sales.filter(row=>(row.date||row.salesDate||'').startsWith(month));
  }else if(keyName==='report-annual-sales'){
    const year=new Date().getFullYear().toString();
    rows=sales.filter(row=>(row.date||row.salesDate||'').startsWith(year));
  }else if(keyName==='report-sales-performance'){
    rows=sales;
  }else if(keyName==='report-stock-transactions'){
    rows=[...(data.purchaseOrders||[]),...(data.goodsReceipts||[]),...(data.storeRequests||[]),...(data.storeIssues||[]),...(data.storeTransfers||[]),...(data.storeReturns||[]),...(data.stockAdjustments||[]),...(data.consumptions||[]),...(data.supplierReturns||[])].filter(row=>belongsToCatalog(row,profileCatalogReferences));
  }else if(keyName==='report-stock-balance'){
    rows=(data.stockBalances||[]).filter(balance=>belongsToCatalog(balance,profileCatalogReferences)).map(balance=>{
      const sameItem=row=>balance.itemId&&row.itemId?row.itemId===balance.itemId:row.item===balance.item;
      const sameLocation=row=>balance.locationId&&row.locationId?row.locationId===balance.locationId:(row.store===balance.store&&row.warehouse===balance.warehouse);
      const sameBatch=row=>(row.batchNumber||'')===(balance.batchNumber||'');
      const opening=(data.openingBalances||[]).filter(row=>belongsToCatalog(row,profileCatalogReferences)&&sameItem(row)&&sameLocation(row)&&sameBatch(row)&&
        (row.status==='Posted'||(data.stockMovements||[]).some(movement=>movement.reference===row.reference))).reduce((sum,row)=>sum+Number(row.quantity||0),0);
      const movement=(data.stockMovements||[]).filter(row=>belongsToCatalog(row,profileCatalogReferences)&&sameItem(row)&&sameLocation(row)&&sameBatch(row));
      return {itemCode:balance.item,itemName:balance.item,store:balance.store||balance.warehouse, batchNumber:balance.batchNumber||'', openingQuantity:opening,totalReceived:movement.filter(row=>row.transactionType!=='opening'&&row.description!=='opening').reduce((sum,row)=>sum+Number(row.received||0),0),totalIssued:movement.reduce((sum,row)=>sum+Number(row.issued||0),0),closingQuantity:balance.quantity};
    });
  }else if(keyName==='report-bin-cards'||keyName==='report-stock-ledger'){
    rows=(data.stockMovements||[]).filter(row=>belongsToCatalog(row,profileCatalogReferences));
  }else if(keyName==='report-beginning-balance'){
    rows=(data.openingBalances||[]).filter(row=>belongsToCatalog(row,profileCatalogReferences)&&(row.status==='Posted'||(data.stockMovements||[]).some(movement=>movement.reference===row.reference)));
  }else if(keyName==='report-minimum-stock'){
    rows=getReorderRecommendations(data).filter(row=>belongsToCatalog(row,profileCatalogReferences));
  }else if(keyName==='report-expiry'){
    rows=getExpiryAlerts(data).filter(row=>belongsToCatalog(row,profileCatalogReferences));
  }else if(keyName==='report-stock-counts'){
    rows=(data.stockCounts||[]).filter(row=>belongsToCatalog(row,profileCatalogReferences));
  }else if(keyName==='report-batches'){
    rows=getBatchRecords(data).filter(row=>belongsToCatalog(row,profileCatalogReferences));
  }else if(keyName==='report-serial-tracking'){
    rows=(data.serialNumbers||[]).filter(row=>belongsToCatalog(row,profileCatalogReferences));
  }
  rows=rows.filter(row=>{
    const date=String(row.date||row.salesDate||row.receivingDate||row.issueDate||row.transferDate||row.returnDate||row.adjustmentDate||row.consumptionDate||row.orderDate||'');
    return (keyName==='report-customer-sales'||belongsToCatalog(row,profileCatalogReferences))&&(!from||date.slice(0,10)>=from)&&(!to||date.slice(0,10)<=to)&&(!search||JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))&&(!status||String(row.status||'').toLowerCase()===status.toLowerCase());
  });
  const reportColumns=Object.keys(rows[0]||{reference:'',date:'',status:''}).slice(0,10).map(key=>({
    key,
    label:key.replace(/([A-Z])/g,' $1').replace(/^./,char=>char.toUpperCase()),
    status:key==='status'||key==='state',
    render:value=>value&&typeof value==='object'?JSON.stringify(value):value??'-'
  }));
  reportColumns.forEach(column=>{if(column.status)delete column.render});
  const exportExcel=()=>{if(!hasPermission(getSession(),keyName,'export',getData())){alert('You do not have permission to export.');return}const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),title);XLSX.writeFile(wb,`${title}.xlsx`)}
  const exportPdf=()=>{if(!hasPermission(getSession(),keyName,'export',getData())){alert('You do not have permission to export.');return}const doc=new jsPDF();doc.text(`NEXORA - ${title}`,14,16);const keys=Object.keys(rows[0]||{reference:'',date:'',status:''}).slice(0,10);autoTable(doc,{head:[keys],body:rows.map(r=>keys.map(k=>r[k]??'')),startY:22});doc.save(`${title}.pdf`)}
  return <div><div className="page-heading"><div><p>Reports</p><h1>{title}</h1></div><div className="button-row">{canExport&&<><button onClick={exportPdf}>PDF</button><button onClick={exportExcel}>Excel</button><button onClick={()=>{if(hasPermission(getSession(),keyName,'export',getData()))window.print()}}>Print</button></>}</div></div><section className="panel"><DataTable
    columns={reportColumns}
    rows={rows}
    searchable={false}
    toolbar={<div className="filter-bar report-filter-bar"><input type="date" value={from} onChange={e=>setFrom(e.target.value)} title="From date" aria-label="From date"/><input type="date" value={to} onChange={e=>setTo(e.target.value)} title="To date" aria-label="To date"/><input placeholder="Search report..." value={search} onChange={e=>setSearch(e.target.value)}/><select value={status} onChange={e=>setStatus(e.target.value)} aria-label="Filter by status"><option value="">All statuses</option><option>Draft</option><option>Pending</option><option>Confirmed</option><option>Approved</option><option>Accepted</option><option>Posted</option><option>Rejected</option><option>Cancelled</option><option>Reversed</option><option>Outstanding</option><option>Paid</option></select></div>}
    emptyMessage="No report data available."
  /></section></div>
}
