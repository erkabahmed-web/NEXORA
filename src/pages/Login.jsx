import React, { useState } from 'react';
import { Keyboard } from 'lucide-react';
import { getData, getPasswordPolicy, saveData, startSession, validatePassword } from '../services/storage';
import AppFooter from '../components/AppFooter';

export default function Login({ onLogin }) {
  const [firstRun, setFirstRun] = useState(false);
  const [username, setUsername] = useState('SYSTEM ADMIN');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [shift, setShift] = useState(false);
  const [activeField, setActiveField] = useState('username');
  const [error, setError] = useState('');
  const passwordPolicy = getPasswordPolicy(getData().settings);

  const submit = e => {
    e.preventDefault();
    const data = getData();
    if (firstRun) {
      const accountName = username.trim();
      if (!accountName) { setError('Enter an administrator username.'); return; }
      const passwordError = validatePassword(password, passwordPolicy);
      if (passwordError) { setError(passwordError); return; }
      if (password !== confirmPassword) { setError('Passwords do not match.'); return; }
      const user = { username: accountName, password, employeeName: 'System Administrator', role: 'System Administrator', photo: '' };
      data.users = [user];
      data.employees = (data.employees || []).map(employee =>
        employee.id === 'EMP-001' ? { ...employee, username: accountName } : employee
      );
      saveData(data);
      setFirstRun(false);
      onLogin(startSession(user));
      return;
    }
    const user = data.users.find(u => u.username.toLowerCase() === username.toLowerCase() && u.password === password);
    if (!user) { setError('Invalid username or password.'); return; }
    if (user.isActive === false || String(user.status || user.state || 'Active').toLowerCase() === 'inactive') {
      setError('This account is inactive. Contact a system administrator.');
      return;
    }
    onLogin(startSession(user));
  };

  const updateActiveField = update => {
    if (activeField === 'username') setUsername(update);
    else if (activeField === 'confirmPassword') setConfirmPassword(update);
    else setPassword(update);
  };

  const typeKey = key => {
    if (key === 'BACKSPACE') updateActiveField(v => v.slice(0, -1));
    else if (key === 'SPACE') updateActiveField(v => v + ' ');
    else if (key === 'ENTER') submit({ preventDefault() {} });
    else { const value = shift ? key.toUpperCase() : key.toLower(); updateActiveField(v => v + value); setShift(false); }
  };

  const keys = ['qwertyuiop'.split(''), 'asdfghjkl'.split(''), 'zxcvbnm'.split(''), ['1','2','3','4','5','6','7','8','9','0']];
  const company = getData().company || { name: 'Erkab Store', branch: 'Main Branch' };

  return (
    <div className="login-page">
      <section className="login-brand-panel">
        <div className="login-full-brand">
          <span className="brand-mark full-brand-mark">N</span>
          <div><h1>NEXORA</h1><p>SMART BUSINESS & INVENTORY MANAGEMENT</p></div>
        </div>
        <div className="login-company">
          <span>WELCOME TO</span>
          <h2>{company.name}</h2>
          <p>{company.branch}</p>
        </div>
        <div className="login-brand-footer">Smarter operations. Clearer decisions.</div>
      </section>
      <form className="login-card" onSubmit={submit} autoComplete="off">
        <div className="login-form-heading"><span>{firstRun ? 'FIRST-TIME SETUP' : 'ACCOUNT ACCESS'}</span><h2>{firstRun ? 'Create administrator' : 'Welcome back'}</h2><p>{firstRun ? 'Set up the administrator account for this browser.' : 'Sign in to continue to your workspace.'}</p></div>
        <div className="login-avatar">A</div>
        {error && <div className="error-banner">{error}</div>}
        <label>{firstRun ? 'Administrator username' : 'Username'}
          <input className="login-credential-input" placeholder="Enter username" value={username} onFocus={() => setActiveField('username')} onChange={e => setUsername(e.target.value)} autoComplete="off" />
        </label>
        <label>Password
          <div className="password-row"><input className="login-credential-input" type={showPassword ? 'text' : 'password'} placeholder="Enter password" value={password} onFocus={() => setActiveField('password')} onChange={e => setPassword(e.target.value)} autoComplete="new-password" minLength={firstRun ? passwordPolicy.minLength : undefined} required /><button type="button" onClick={() => setShowPassword(v => !v)}>{showPassword ? 'Hide' : 'Show'}</button></div>
        </label>
        {firstRun && <label>Confirm password
          <input type={showPassword ? 'text' : 'password'} value={confirmPassword} onFocus={() => setActiveField('confirmPassword')} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={passwordPolicy.minLength} required />
        </label>}
        <button className="primary login-button" type="submit">{firstRun ? 'Create administrator' : 'Login'}</button>
      </form>
      <button className="keyboard-toggle" onClick={() => setKeyboard(v => !v)} aria-label="Open keyboard"><Keyboard className="keyboard-icon" aria-hidden="true" /></button>
      {keyboard && <div className="virtual-keyboard">
        <div className="keyboard-head"><b>On-screen keyboard</b><button onClick={() => setKeyboard(false)}>Close</button></div>
        {keys.map((row, i) => <div className="key-row" key={i}>{row.map(k => <button type="button" key={k} onClick={() => typeKey(k)}>{shift ? k.toUpperCase() : k}</button>)}</div>)}
        <div className="key-row"><button type="button" onClick={() => setShift(v => !v)}>Shift</button><button type="button" onClick={() => typeKey('SPACE')}>Space</button><button type="button" onClick={() => typeKey('BACKSPACE')}>Backspace</button><button type="button" onClick={() => typeKey('ENTER')}>Enter</button></div>
      </div>}
      <AppFooter className="login-copyright" />
    </div>
  );
}
