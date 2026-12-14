import React, { useMemo, useState } from 'react';
import {
  Building2, CheckCircle2, CircleDollarSign, Copy, Edit3, Eye, EyeOff, Plus, Search, ShieldCheck, UserRound, UsersRound
} from 'lucide-react';
import {
  getCompanies, getSuperAdminCredentials, initializeTenantRegistry, registerCompany,
  startSuperAdminSession, updateCompany
} from '../services/storage';

export function SuperAdminLogin({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const submit = event => {
    event.preventDefault();
    initializeTenantRegistry();
    const credentials = getSuperAdminCredentials();
    const submittedIdentity = String(username).trim().toLowerCase();
    if (submittedIdentity !== String(credentials.username).toLowerCase()
      && submittedIdentity !== String(credentials.email || '').toLowerCase()
      || password !== credentials.password) {
      setError('Invalid Super Admin username or password.');
      return;
    }
    onLogin(startSuperAdminSession(credentials));
  };

  return <div className="login-page super-admin-login-page">
    <section className="login-brand-panel">
      <div className="login-full-brand"><span className="brand-mark full-brand-mark">N</span><div><h1>NEXORA</h1><p>SMART BUSINESS &amp; INVENTORY MANAGEMENT</p></div></div>
      <div className="login-company"><span>PLATFORM MANAGEMENT</span><h2>Super Admin</h2><p>Companies, subscriptions, and platform access</p></div>
    </section>
    <form className="login-card" onSubmit={submit}>
      <div className="login-form-heading"><span>SECURE ADMINISTRATION</span><h2>Super Admin Login</h2><p>Exclusive access to NEXORA platform management.</p></div>
      <div className="login-avatar"><ShieldCheck /></div>
      {error && <div className="error-banner" role="alert">{error}</div>}
      <label>Username or Email<input className="login-credential-input" value={username} onChange={event => setUsername(event.target.value)} placeholder="Enter username or email" required /></label>
      <label>Password
        <div className="password-row">
          <input className="login-credential-input" type={showPassword ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter password" required />
          <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff /> : <Eye />}</button>
        </div>
      </label>
      <button className="primary login-button" type="submit">Login</button>
    </form>
  </div>;
}

const emptyForm = {
  name: '', logo: '', email: '', phone: '', address: '', country: '', businessType: 'Private Limited Company (PLC)',
  tinNumber: '', subscriptionPlan: 'Standard', subscriptionStartDate: '', subscriptionExpiryDate: '',
  subscriptionStatus: 'Active', status: 'Active', systemAdminFullName: '', systemAdminUsername: '',
  systemAdminEmail: '', initialPassword: ''
};

export default function SuperAdmin({ onLogout }) {
  const [companies, setCompanies] = useState(() => getCompanies());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modal, setModal] = useState(null);
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [activeView, setActiveView] = useState('overview');
  const [generatedCompany, setGeneratedCompany] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');

  const refresh = () => setCompanies(getCompanies());
  const notify = (text, type = 'success') => { setMessage(text); setMessageType(type); };

  const metrics = useMemo(() => ({
    total: companies.length,
    active: companies.filter(company => company.status === 'Active').length,
    inactive: companies.filter(company => company.status !== 'Active').length,
    subscribed: companies.filter(company => company.subscriptionStatus === 'Active').length
  }), [companies]);

  const visible = companies.filter(company => {
    const matchesSearch = !search || `${company.id} ${company.name} ${company.email}`.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = !statusFilter || company.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const openCreate = () => { setForm(emptyForm); setModal({ mode: 'create' }); setMessage(''); };
  const openEdit = company => {
    setForm({
      ...emptyForm,
      name: company.name || '', logo: company.logo || '', email: company.email || '', phone: company.phone || '',
      address: company.address || '', country: company.country || '', businessType: company.businessType || '',
      tinNumber: company.tinNumber || '', subscriptionPlan: company.subscriptionPlan || 'Standard',
      subscriptionStartDate: company.subscriptionStartDate || '', subscriptionExpiryDate: company.subscriptionExpiryDate || '',
      subscriptionStatus: company.subscriptionStatus || 'Active', status: company.status || 'Active'
    });
    setModal({ mode: 'edit', company });
  };

  const submit = event => {
    event.preventDefault();
    try {
      if (modal.mode === 'create') {
        const company = registerCompany(form);
        setGeneratedCompany(company);
        notify(`Company ${company.name} registered with ID ${company.id}.`);
      } else {
        updateCompany(modal.company.id, form);
        notify(`Company ${form.name} updated.`);
      }
      refresh();
      setModal(null);
    } catch (error) {
      notify(error.message || 'Could not save company.', 'error');
    }
  };

  const setCompanyStatus = (company, status) => {
    updateCompany(company.id, { status });
    refresh();
    notify(`${company.name} is now ${status.toLowerCase()}.`);
  };

  const copyVerificationCode = async code => {
    try {
      await navigator.clipboard.writeText(code);
      notify(`Copied ${code}`);
    } catch {
      notify('Clipboard access is unavailable in this browser.', 'error');
    }
  };

  return <div className="super-admin-page">
    <header className="super-admin-header">
      <div><span><ShieldCheck /> NEXORA PLATFORM</span><h1>Super Admin Dashboard</h1></div>
      <button className="super-admin-logout" type="button" onClick={onLogout}>Logout</button>
    </header>
    <nav className="super-admin-nav" aria-label="Super Admin navigation">
      <button type="button" className={activeView === 'overview' ? 'active' : ''} onClick={() => setActiveView('overview')}>Dashboard Overview</button>
      <button type="button" className={activeView === 'companies' ? 'active' : ''} onClick={() => setActiveView('companies')}>Company Management</button>
      <button type="button" onClick={openCreate}>Register New Company</button>
      <button type="button" className={activeView === 'codes' ? 'active' : ''} onClick={() => setActiveView('codes')}>Verification Codes</button>
      <button type="button" className={activeView === 'account' ? 'active' : ''} onClick={() => setActiveView('account')}>Account Settings</button>
    </nav>
    {message && <div className={messageType === 'error' ? 'error-banner' : 'success-banner'} role={messageType === 'error' ? 'alert' : 'status'}>{message}</div>}
    {generatedCompany && <section className="cvc-success">
      <div><small>Company registered · C{String(generatedCompany.registrationNumber).padStart(3, '0')}</small><h2>{generatedCompany.name}</h2><strong>Company Verification Code (CVC)</strong><code>{generatedCompany.verificationCode}</code></div>
      <button type="button" onClick={() => copyVerificationCode(generatedCompany.verificationCode)}><Copy /> Copy</button>
    </section>}
    {activeView !== 'account' && activeView !== 'codes' && <section className="super-admin-metrics">
      <article><span><Building2 /></span><div><small>Total Registered Companies</small><strong>{metrics.total}</strong></div></article>
      <article><span><CheckCircle2 /></span><div><small>Active Companies</small><strong>{metrics.active}</strong></div></article>
      <article><span><UsersRound /></span><div><small>Inactive Companies</small><strong>{metrics.inactive}</strong></div></article>
      <article><span><CircleDollarSign /></span><div><small>Subscribed Companies</small><strong>{metrics.subscribed}</strong></div></article>
    </section>}
    {activeView === 'account' ? <section className="panel super-admin-account"><h2>Account Settings</h2><p>Super Administrator account</p><dl><dt>Username</dt><dd>{getSuperAdminCredentials().username}</dd><dt>Role</dt><dd>Super Administrator</dd></dl></section>
    : activeView === 'codes' ? <section className="panel super-admin-codes"><div className="panel-head"><div><h2>Company Verification Codes</h2><p>Frontend demonstration codes; permanent uniqueness must be enforced by a backend.</p></div></div><div className="table-wrap"><table className="super-admin-table"><thead><tr><th>Registration</th><th>Company</th><th>Company Verification Code (CVC)</th><th>Copy</th></tr></thead><tbody>{companies.map(company => <tr key={company.id}><td>C{String(company.registrationNumber || 1).padStart(3, '0')}</td><td>{company.name}</td><td><code>{company.verificationCode || 'Not generated'}</code></td><td>{company.verificationCode && <button type="button" onClick={() => copyVerificationCode(company.verificationCode)}><Copy /> Copy</button>}</td></tr>)}</tbody></table></div></section>
    : <section className="panel super-admin-company-panel">
      <div className="panel-head"><div><h2>Company Management</h2><p>Search, register, activate, deactivate, and manage subscriptions.</p></div><button className="primary" type="button" onClick={openCreate}><Plus /> Register Company</button></div>
      <div className="filter-bar super-admin-filters">
        <label><Search /><input aria-label="Search companies" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search company name, ID, or email" /></label>
        <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">All statuses</option><option>Active</option><option>Inactive</option></select>
      </div>
      <div className="table-wrap">
        <table className="super-admin-table"><thead><tr><th>Company</th><th>Registration / CVC</th><th>Subscription</th><th>Status</th><th>System Admin</th><th>Actions</th></tr></thead>
          <tbody>{visible.map(company => <tr key={company.id}>
            <td><b>{company.name}</b><small>{company.email || 'No email'}</small></td>
            <td><b>C{String(company.registrationNumber || 1).padStart(3, '0')}</b><code>{company.verificationCode || 'Not generated'}</code></td>
            <td><b>{company.subscriptionPlan}</b><small>{company.subscriptionStatus}{company.subscriptionExpiryDate ? ` · Exp ${company.subscriptionExpiryDate}` : ''}</small></td>
            <td><span className={`status-pill ${company.status === 'Active' ? 'active' : 'inactive'}`}>{company.status}</span></td>
            <td><b>{company.systemAdmin?.fullName || '-'}</b><small>{company.systemAdmin?.username || '-'}</small></td>
            <td><button type="button" onClick={() => setSelectedCompany(company)}>Details</button><button type="button" onClick={() => openEdit(company)}><Edit3 /> Edit</button>{company.status === 'Active'
              ? <button type="button" onClick={() => setCompanyStatus(company, 'Inactive')}>Deactivate</button>
              : <button type="button" onClick={() => setCompanyStatus(company, 'Active')}>Activate</button>}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>}
    {selectedCompany && <div className="modal-backdrop" role="presentation"><section className="modal-card super-admin-modal" role="dialog" aria-modal="true" aria-label="Company details">
      <div className="modal-head"><div><h2>{selectedCompany.name}</h2><p>Registration C{String(selectedCompany.registrationNumber || 1).padStart(3, '0')} · {selectedCompany.status}</p></div><button type="button" onClick={() => setSelectedCompany(null)} aria-label="Close">×</button></div>
      <dl className="company-details-grid"><dt>Company Verification Code (CVC)</dt><dd><code>{selectedCompany.verificationCode || 'Not generated'}</code></dd><dt>Email</dt><dd>{selectedCompany.email || '-'}</dd><dt>Phone</dt><dd>{selectedCompany.phone || '-'}</dd><dt>Address</dt><dd>{selectedCompany.address || '-'}</dd><dt>Country</dt><dd>{selectedCompany.country || '-'}</dd><dt>Subscription</dt><dd>{selectedCompany.subscriptionPlan} · {selectedCompany.subscriptionStatus}</dd><dt>System Admin</dt><dd>{selectedCompany.systemAdmin?.fullName || '-'} ({selectedCompany.systemAdmin?.username || '-'})</dd></dl>
      {selectedCompany.verificationCode && <button className="primary" type="button" onClick={() => copyVerificationCode(selectedCompany.verificationCode)}><Copy /> Copy CVC</button>}
    </section></div>}
    {modal && <div className="modal-backdrop" role="presentation"><section className="modal-card super-admin-modal" role="dialog" aria-modal="true" aria-label={modal.mode === 'create' ? 'Register company' : 'Edit company'}>
      <div className="modal-head"><div><h2>{modal.mode === 'create' ? 'Register Company' : 'Edit Company'}</h2><p>{modal.mode === 'create' ? 'Add a tenant and initial System Admin account.' : `Manage ${modal.company.name}`}</p></div><button type="button" onClick={() => setModal(null)} aria-label="Close">×</button></div>
      <form className="super-admin-form" onSubmit={submit}>
        <div className="form-grid">
          <label>Company Name *<input value={form.name} onChange={event => setForm({...form, name: event.target.value})} required /></label>
          <label>Company Logo<input type="file" accept="image/*" onChange={event => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => setForm(current => ({...current, logo: reader.result})); reader.readAsDataURL(file); }} /></label>
          <label>Company Email<input type="email" value={form.email} onChange={event => setForm({...form, email: event.target.value})} /></label>
          <label>Phone Number<input value={form.phone} onChange={event => setForm({...form, phone: event.target.value})} /></label>
          <label>Address<input value={form.address} onChange={event => setForm({...form, address: event.target.value})} /></label>
          <label>Country<input value={form.country} onChange={event => setForm({...form, country: event.target.value})} /></label>
          <label>Business Type<input value={form.businessType} onChange={event => setForm({...form, businessType: event.target.value})} /></label>
          <label>TIN Number<input value={form.tinNumber} onChange={event => setForm({...form, tinNumber: event.target.value})} /></label>
          <label>Subscription Plan<select value={form.subscriptionPlan} onChange={event => setForm({...form, subscriptionPlan: event.target.value})}><option>Standard</option><option>Professional</option><option>Enterprise</option></select></label>
          <label>Subscription Start Date<input type="date" value={form.subscriptionStartDate} onChange={event => setForm({...form, subscriptionStartDate: event.target.value})} /></label>
          <label>Subscription Expiry Date<input type="date" value={form.subscriptionExpiryDate} onChange={event => setForm({...form, subscriptionExpiryDate: event.target.value})} /></label>
          <label>Subscription Status<select value={form.subscriptionStatus} onChange={event => setForm({...form, subscriptionStatus: event.target.value})}><option>Active</option><option>Expired</option><option>Suspended</option></select></label>
          <label>Company Status<select value={form.status} onChange={event => setForm({...form, status: event.target.value})}><option>Active</option><option>Inactive</option></select></label>
          {modal.mode === 'create' && <>
            <label>System Admin Full Name *<input value={form.systemAdminFullName} onChange={event => setForm({...form, systemAdminFullName: event.target.value})} required /></label>
            <label>System Admin Username *<input value={form.systemAdminUsername} onChange={event => setForm({...form, systemAdminUsername: event.target.value})} required /></label>
            <label>System Admin Email<input type="email" value={form.systemAdminEmail} onChange={event => setForm({...form, systemAdminEmail: event.target.value})} /></label>
            <label>Initial Password *<input type="password" value={form.initialPassword} onChange={event => setForm({...form, initialPassword: event.target.value})} required /></label>
          </>}
        </div>
        <div className="button-row modal-actions"><button type="button" onClick={() => setModal(null)}>Cancel</button><button className="primary" type="submit">{modal.mode === 'create' ? 'Register Company' : 'Save Changes'}</button></div>
      </form>
    </section></div>}
  </div>;
}
