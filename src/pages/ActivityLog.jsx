import React, { useMemo, useState } from 'react';
import { getData, getSession } from '../services/storage';
import { hasPermission } from '../services/permissions';
import DataTable from '../components/DataTable';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { useTranslation } from '../i18n';

export default function ActivityLog() {
  const { t } = useTranslation();
  const data = getData();
  const canExport = hasPermission(getSession(), 'activity-log', 'export', data);
  const [search,setSearch]=useState(''); const [employee,setEmployee]=useState('');
  const [from,setFrom]=useState(''); const [to,setTo]=useState('');
  const rows = useMemo(() => (data.activities||[]).filter(r =>
    (!search || JSON.stringify(r).toLowerCase().includes(search.toLowerCase())) &&
    (!employee || r.employeeName===employee) &&
    (!from || r.date>=from) && (!to || r.date<=to)
  ),[data,search,employee,from,to]);
  const exportExcel=()=>{if(!hasPermission(getSession(),'activity-log','export',getData())){alert(t('activity.exportDenied'));return}const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),t('activity.title')); XLSX.writeFile(wb,'activity-log.xlsx');};
  const exportPdf=()=>{if(!hasPermission(getSession(),'activity-log','export',getData())){alert(t('activity.exportDenied'));return}const doc=new jsPDF(); doc.text(`NEXORA — ${t('activity.title')}`,14,16); autoTable(doc,{head:[[t('common.code'),t('activity.employee'),t('dashboard.module'),t('dashboard.activity'),t('common.actions'),t('common.date'),t('common.time')]],body:rows.map(r=>[r.id,r.employeeName,r.moduleName,r.description,r.action,r.date,r.time]),startY:22}); doc.save('activity-log.pdf');};
  const print=()=>{if(!hasPermission(getSession(),'activity-log','export',getData())){alert(t('activity.printDenied'));return}window.print();};
  return <div><div className="page-heading"><div><p>{t('activity.system')}</p><h1>{t('activity.title')}</h1></div>{canExport&&<div className="button-row"><button onClick={exportPdf}>PDF</button><button onClick={exportExcel}>Excel</button><button onClick={print}>Print</button></div>}</div>
    <section className="panel"><div className="filter-bar"><input placeholder={t('activity.search')} aria-label={t('activity.search')} value={search} onChange={e=>setSearch(e.target.value)}/><select value={employee} onChange={e=>setEmployee(e.target.value)}><option value="">{t('activity.allEmployees')}</option>{[...new Set((data.activities||[]).map(r=>r.employeeName))].map(n=><option key={n}>{n}</option>)}</select><input type="date" aria-label={t('common.fromDate')} value={from} onChange={e=>setFrom(e.target.value)}/><input type="date" aria-label={t('common.toDate')} value={to} onChange={e=>setTo(e.target.value)}/></div>
    <DataTable
      columns={[
        { key: 'id', label: t('common.code') },
        { key: 'employeeName', label: t('activity.employee') },
        { key: 'username', label: t('activity.username') },
        { key: 'moduleName', label: t('dashboard.module') },
        { key: 'description', label: t('common.description') },
        { key: 'action', label: t('common.actions') },
        { key: 'reference', label: t('dashboard.reference') },
        { key: 'date', label: t('common.date') },
        { key: 'time', label: t('common.time') }
      ]}
      rows={rows}
      searchable={false}
      emptyMessage={t('activity.noActivities')}
    /></section></div>
}
