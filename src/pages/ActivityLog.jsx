import React, { useMemo, useState } from 'react';
import { getData } from '../services/storage';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export default function ActivityLog() {
  const data = getData();
  const [search,setSearch]=useState(''); const [employee,setEmployee]=useState('');
  const [from,setFrom]=useState(''); const [to,setTo]=useState('');
  const rows = useMemo(() => (data.activities||[]).filter(r =>
    (!search || JSON.stringify(r).toLowerCase().includes(search.toLowerCase())) &&
    (!employee || r.employeeName===employee) &&
    (!from || r.date>=from) && (!to || r.date<=to)
  ),[data,search,employee,from,to]);
  const exportExcel=()=>{const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),'Activity Log'); XLSX.writeFile(wb,'activity-log.xlsx');};
  const exportPdf=()=>{const doc=new jsPDF(); doc.text('NEXORA Activity Log',14,16); autoTable(doc,{head:[['ID','Employee','Module','Activity','Action','Date','Time']],body:rows.map(r=>[r.id,r.employeeName,r.moduleName,r.description,r.action,r.date,r.time]),startY:22}); doc.save('activity-log.pdf');};
  return <div><div className="page-heading"><div><p>System</p><h1>Activity Log</h1></div><div className="button-row"><button onClick={exportPdf}>PDF</button><button onClick={exportExcel}>Excel</button><button onClick={()=>window.print()}>Print</button></div></div>
    <section className="panel"><div className="filter-bar"><input placeholder="Search activities..." value={search} onChange={e=>setSearch(e.target.value)}/><select value={employee} onChange={e=>setEmployee(e.target.value)}><option value="">All employees</option>{[...new Set((data.activities||[]).map(r=>r.employeeName))].map(n=><option key={n}>{n}</option>)}</select><input type="date" value={from} onChange={e=>setFrom(e.target.value)}/><input type="date" value={to} onChange={e=>setTo(e.target.value)}/></div>
    <div className="table-wrap"><table><thead><tr><th>ID</th><th>Employee</th><th>Username</th><th>Module</th><th>Description</th><th>Action</th><th>Reference</th><th>Date</th><th>Time</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.id}</td><td>{r.employeeName}</td><td>{r.username}</td><td>{r.moduleName}</td><td>{r.description}</td><td>{r.action}</td><td>{r.reference}</td><td>{r.date}</td><td>{r.time}</td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No activities found</div>}</div></section></div>
}
