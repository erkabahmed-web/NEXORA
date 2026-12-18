import React, { useEffect, useMemo, useState } from 'react';
import { getData, getSession, hasPermission } from '../services/storage';

export default function ActivityLog({ title = 'Activity Log', moduleId = 'activity-log' }) {
  const data = getData();
  const username = getSession()?.username;
  const canPrint = hasPermission(username, moduleId, 'print');
  const canExport = hasPermission(username, moduleId, 'export');
  const [search, setSearch] = useState('');
  const [user, setUser] = useState('');
  const [department, setDepartment] = useState('');
  const [module, setModule] = useState('');
  const [action, setAction] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const usersByName = new Map((data.users || []).map(account => [account.username?.toLowerCase(), account]));
  const employeesByUsername = new Map((data.employees || []).filter(employee => employee.username)
    .map(employee => [employee.username.toLowerCase(), employee]));
  const normalizedRows = useMemo(() => (data.activities || []).map(row => {
    const account = usersByName.get(String(row.username || '').toLowerCase());
    const employee = employeesByUsername.get(String(row.username || '').toLowerCase());
    return {
      ...row,
      employeeName: row.employeeName || account?.employeeName || employee?.fullName || row.username || 'Unknown user',
      department: row.department || account?.department || employee?.department || '—',
      status: row.status || 'Success'
    };
  }), [data.activities, data.users, data.employees]);
  const rows = useMemo(() => normalizedRows.filter(row => {
    const queryMatch = !search || JSON.stringify(row).toLowerCase().includes(search.toLowerCase());
    return queryMatch
      && (!user || row.username === user)
      && (!department || row.department === department)
      && (!module || row.moduleName === module)
      && (!action || row.action === action)
      && (!status || row.status === status)
      && (!from || row.date >= from)
      && (!to || row.date <= to);
  }), [normalizedRows, search, user, department, module, action, status, from, to]);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [search, user, department, module, action, status, from, to]);

  const exportExcel = async () => {
    if (!canExport) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Activity Log');
    XLSX.writeFile(wb, 'activity-log.xlsx');
  };
  const exportPdf = async () => {
    if (!canExport) return;
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable')
    ]);
    const doc = new jsPDF();
    doc.text(`NEXORA ${title}`, 14, 16);
    autoTable(doc, {
      head: [['User', 'Department', 'Activity', 'Module', 'Action', 'Date', 'Time', 'Status']],
      body: rows.map(row => [row.username, row.department, row.description, row.moduleName, row.action, row.date, row.time, row.status]),
      startY: 22
    });
    doc.save(`${title.toLowerCase().replace(/\s+/g, '-')}.pdf`);
  };

  return <div>
    <div className="page-heading"><div><p>System</p><h1>{title}</h1></div><div className="button-row">
      <button disabled={!canExport} onClick={exportPdf}>PDF</button>
      <button disabled={!canExport} onClick={exportExcel}>Excel</button>
      <button disabled={!canPrint} onClick={() => window.print()}>Print</button>
    </div></div>
    <section className="panel">
      <p className="settings-help">Activity history records what users actually did; it is separate from permissions that define what they can do. Frontend permissions are for demonstration until server authorization is implemented.</p>
      <div className="filter-bar access-filters">
        <input aria-label="Search activities" placeholder="Search activities..." value={search} onChange={event => setSearch(event.target.value)} />
        <select aria-label="Filter by user" value={user} onChange={event => setUser(event.target.value)}><option value="">All users</option>{[...new Set(normalizedRows.map(row => row.username).filter(Boolean))].map(name => <option key={name}>{name}</option>)}</select>
        <select aria-label="Filter by department" value={department} onChange={event => setDepartment(event.target.value)}><option value="">All departments</option>{[...new Set(normalizedRows.map(row => row.department).filter(Boolean))].map(name => <option key={name}>{name}</option>)}</select>
        <select aria-label="Filter by module" value={module} onChange={event => setModule(event.target.value)}><option value="">All modules</option>{[...new Set(normalizedRows.map(row => row.moduleName).filter(Boolean))].map(name => <option key={name}>{name}</option>)}</select>
        <select aria-label="Filter by action" value={action} onChange={event => setAction(event.target.value)}><option value="">All actions</option>{[...new Set(normalizedRows.map(row => row.action).filter(Boolean))].map(name => <option key={name}>{name}</option>)}</select>
        <select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{[...new Set(normalizedRows.map(row => row.status).filter(Boolean))].map(name => <option key={name}>{name}</option>)}</select>
        <label>From<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
        <label>To<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
      </div>
      <div className="table-wrap"><table><thead><tr><th>User</th><th>Department</th><th>Activity</th><th>Module</th><th>Action</th><th>Date</th><th>Time</th><th>Status</th></tr></thead><tbody>
        {visibleRows.map(row => <tr key={row.id}><td>{row.employeeName}<small className="access-secondary">{row.username}</small></td><td>{row.department}</td><td>{row.description}</td><td>{row.moduleName}</td><td>{row.action}</td><td>{row.date}</td><td>{row.time}</td><td>{row.status}</td></tr>)}
      </tbody></table>{!rows.length && <div className="empty">No activities found</div>}</div>
      {rows.length > 0 && <div className="pagination"><button disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>Previous</button><span>Page {safePage} of {pageCount}</span><button disabled={safePage === pageCount} onClick={() => setPage(safePage + 1)}>Next</button></div>}
    </section>
  </div>;
}
