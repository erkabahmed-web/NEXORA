import React, { useMemo, useState } from 'react';
import { getData, updateData, generateReferenceNumber, logActivity } from '../services/storage';

export default function Dashboard() {
  const [tick, setTick] = useState(0);
  const data = getData();
  const quantityForItem = item => (data.stockBalances || [])
    .filter(row => row.item === (item.name || item.code))
    .reduce((sum, row) => sum + Number(row.quantity || 0), 0);
  const low = (data.items || []).filter(i => Number(i.minimumStock || 0) > quantityForItem(i));
  const now = new Date();
  const in30 = new Date(now); in30.setDate(now.getDate() + 30);
  const expiring = (data.items || []).filter(i => i.expiryDate && new Date(i.expiryDate) <= in30);
  const [taskOpen, setTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [task, setTask] = useState({ task: '', status: 'Pending', remark: '', employee: '' });

  const saveTask = e => {
    e.preventDefault();
    if (editingTask) {
      updateData('tasks', current => (current || []).map(row => row.id === editingTask.id ? { ...row, ...task } : row));
      logActivity(`Updated task: ${task.task}`, 'Dashboard', 'Update', editingTask.id);
    } else {
      updateData('tasks', current => [{ ...task, id: generateReferenceNumber('TASK') }, ...(current || [])]);
      logActivity(`Added task: ${task.task}`, 'Dashboard', 'Create');
    }
    setTask({ task: '', status: 'Pending', remark: '', employee: '' }); setTaskOpen(false); setTick(v => v + 1);
    setEditingTask(null);
  };
  const editTask = row => { setEditingTask(row); setTask({ task: row.task, status: row.status, remark: row.remark || '', employee: row.employee || '' }); setTaskOpen(true); };
  const deleteTask = row => {
    if (!window.confirm('Delete this task?')) return;
    updateData('tasks', current => (current || []).filter(taskRow => taskRow.id !== row.id));
    logActivity(`Deleted task: ${row.task}`, 'Dashboard', 'Delete', row.id);
    setTick(v => v + 1);
  };

  const salesTotal = useMemo(() => (data.sales || []).reduce((sum, s) => sum + Number(s.grandTotal || s.totalAmount || 0), 0), [tick]);

  return (
    <div className="dashboard">
      <div className="page-heading"><div><p>Overview</p><h1>Business Dashboard</h1></div><button className="icon-button refresh-button" onClick={() => setTick(v => v + 1)} title="Refresh dashboard" aria-label="Refresh dashboard"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5"/><path d="M19 12a7 7 0 1 1-2-5"/></svg><span>Refresh</span></button></div>
      <div className="metric-grid">
        <div className="metric-card lime"><span>Minimum Stock</span><strong>{low.length}</strong><small>Items require replenishment</small></div>
        <div className="metric-card red"><span>Expired / Expiring</span><strong>{expiring.length}</strong><small>{expiring.filter(i => i.expiryDate && new Date(i.expiryDate) < now).length} expired</small></div>
        <div className="metric-card blue"><span>Sales Total</span><strong>{salesTotal.toLocaleString()}</strong><small>{(data.sales || []).length} cash transactions</small></div>
        <div className="metric-card yellow"><span>Open Tasks</span><strong>{(data.tasks || []).filter(t => t.status !== 'Completed').length}</strong><small>{(data.tasks || []).length} total tasks</small></div>
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head"><h2>Minimum Stock Levels</h2><button onClick={() => document.querySelector('#low-list')?.scrollIntoView()}>View details</button></div>
          <div id="low-list" className="alert-list">{low.length ? low.map(i => <div className="alert-row" key={i.id}><span className="warning-dot"></span><div><b>{i.name}</b><small>{i.code}</small></div><strong>{quantityForItem(i)} / {i.minimumStock}</strong></div>) : <div className="empty">No replenishment alerts</div>}</div>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Expiry Date Notifications</h2></div>
          <div className="alert-list">{expiring.length ? expiring.map(i => {
            const expired = i.expiryDate && new Date(i.expiryDate) < now;
            return <div className="alert-row" key={i.id}><span className={expired ? 'danger-dot' : 'orange-dot'}></span><div><b>{i.name}</b><small>{i.batchNumber || 'No batch'}</small></div><strong>{i.expiryDate}</strong></div>
          }) : <div className="empty">No expiry warnings</div>}</div>
        </section>
        <section className="panel task-panel">
          <div className="panel-head"><h2>Tasks</h2><button onClick={() => setTaskOpen(true)}>+ Add Task</button></div>
          <table><thead><tr><th>Task</th><th>Status</th><th>Remark</th><th>Actions</th></tr></thead><tbody>{(data.tasks || []).map(t => <tr key={t.id}><td>{t.task}</td><td><span className={`status ${(t.status || '').toLowerCase().replace(' ','-')}`}>{t.status}</span></td><td>{t.remark}</td><td><button onClick={() => editTask(t)}>Edit</button> <button className="danger" onClick={() => deleteTask(t)}>Delete</button></td></tr>)}</tbody></table>
          {!data.tasks?.length && <div className="empty">No tasks</div>}
        </section>
      </div>
      {taskOpen && <div className="modal-backdrop"><form className="modal" onSubmit={saveTask}><div className="modal-head"><h2>{editingTask ? 'Edit Task' : 'Add Task'}</h2><button type="button" onClick={() => { setTaskOpen(false); setEditingTask(null); }}>×</button></div><label>Task<input required value={task.task} onChange={e => setTask({ ...task, task: e.target.value })}/></label><label>Status<select value={task.status} onChange={e => setTask({ ...task, status: e.target.value })}><option>Pending</option><option>In Progress</option><option>Completed</option></select></label><label>Assign Employee<select value={task.employee} onChange={e => setTask({ ...task, employee: e.target.value })}><option value="">Unassigned</option>{data.employees?.map(e => <option key={e.id}>{e.fullName}</option>)}</select></label><label>Remark<textarea value={task.remark} onChange={e => setTask({ ...task, remark: e.target.value })}/></label><div className="form-actions"><button type="button" onClick={() => { setTaskOpen(false); setEditingTask(null); }}>Cancel</button><button className="primary">Save</button></div></form></div>}
    </div>
  );
}
