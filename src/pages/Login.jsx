import React, { useState } from 'react';
import { getData, saveData, startSession } from '../services/storage';
import { createPasswordCredential, verifyPassword } from '../services/auth';
import { isEmployeeOnlySession } from '../services/permissions';
import { useTranslation } from '../i18n';
import LanguageSelector from '../components/LanguageSelector';

export default function Login({ onLogin }) {
  const { t } = useTranslation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [shift, setShift] = useState(false);
  const [activeField, setActiveField] = useState('username');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState('');

  const submit = async e => {
    e.preventDefault();
    if (recoveryMode) {
      setRecoveryNotice(t('login.passwordRecoveryUnavailable'));
      return;
    }
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const data = getData();
      const normalizedUsername = username.trim().toLowerCase();
      let user = (data.users || []).find(account =>
        String(account.username || '').trim().toLowerCase() === normalizedUsername
      );
      const employee = user && (data.employees || []).find(record =>
        String(record.username || '').trim().toLowerCase() === normalizedUsername
      );
      const inactive = [user?.status, user?.state, employee?.status, employee?.state]
        .some(status => ['inactive', 'archived'].includes(String(status || '').trim().toLowerCase()));
      if (!user || inactive || (isEmployeeOnlySession(user) && !employee) || !(await verifyPassword(password, user))) {
        setError(t('login.invalidCredentials'));
        return;
      }
      if (typeof user.password === 'string') {
        const credential = await createPasswordCredential(password);
        const migratedUser = { ...user, ...credential };
        delete migratedUser.password;
        data.users = data.users.map(account => account === user ? migratedUser : account);
        saveData(data);
        user = migratedUser;
      }
      onLogin(startSession(user));
    } catch (verificationError) {
      console.error('NEXORA could not verify the sign-in credentials.', verificationError);
      setError(t('login.signInFailed'));
    } finally {
      setBusy(false);
    }
  };

  const updateActiveField = update => {
    if (activeField === 'username') setUsername(update);
    else setPassword(update);
  };

  const typeKey = key => {
    if (key === 'BACKSPACE') updateActiveField(v => v.slice(0, -1));
    else if (key === 'SPACE') updateActiveField(v => v + ' ');
    else if (key === 'ENTER') submit({ preventDefault() {} });
    else { const value = shift ? key.toUpperCase() : key.toLowerCase(); updateActiveField(v => v + value); setShift(false); }
  };

  const keys = ['qwertyuiop'.split(''), 'asdfghjkl'.split(''), 'zxcvbnm'.split(''), ['1','2','3','4','5','6','7','8','9','0']];
  const savedCompany = getData().company || {};
  const company = {
    ...savedCompany,
    name: savedCompany.name === 'Erkab Store' ? '' : savedCompany.name,
    branch: savedCompany.branch === 'Main Branch' ? '' : savedCompany.branch
  };

  return (
    <div className="login-page">
      <LanguageSelector />
      <section className="login-brand-panel">
        <div className="login-full-brand">
          <span className="brand-mark full-brand-mark">N</span>
          <div><h1>NEXORA</h1><p>{t('login.tagline')}</p></div>
        </div>
        <div className="login-company">
          <span>{t('login.welcomeTo')}</span>
          <h2>{company.name || 'NEXORA ERP'}</h2>
          {company.branch && <p>{company.branch}</p>}
        </div>
        <div className="login-brand-footer">{t('login.footer')}</div>
      </section>
      <form className="login-card" onSubmit={submit} autoComplete="off">
        <div className="login-form-heading">
          <span>{t('login.accountAccess')}</span>
          <h2>{recoveryMode ? t('login.passwordRecoveryTitle') : t('login.welcomeBack')}</h2>
          <p>{recoveryMode ? t('login.passwordRecoveryPrompt') : t('login.signInPrompt')}</p>
        </div>
        <div className="login-avatar">A</div>
        {recoveryMode ? <>
          {recoveryNotice && <div className="recovery-notice" role="status">{recoveryNotice}</div>}
          <label>{t('login.recoveryIdentifier')}
            <input
              type="text"
              value={recoveryIdentifier}
              onChange={e => { setRecoveryIdentifier(e.target.value); setRecoveryNotice(''); }}
              autoComplete="email"
              required
            />
          </label>
          <button className="primary login-button" type="submit">{t('login.recoveryContinue')}</button>
          <button className="login-setup-button" type="button" onClick={() => { setRecoveryMode(false); setRecoveryNotice(''); }}>{t('login.backToLogin')}</button>
        </> : <>
          {error && <div className="error-banner" role="alert">{error}</div>}
          <label>{t('login.username')}
            <input required value={username} onFocus={() => setActiveField('username')} onChange={e => setUsername(e.target.value)} autoComplete="username" />
          </label>
          <label>{t('login.password')}
            <div className="password-row"><input type={showPassword ? 'text' : 'password'} value={password} onFocus={() => setActiveField('password')} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required /><button type="button" onClick={() => setShowPassword(v => !v)}>{showPassword ? t('login.hidePassword') : t('login.showPassword')}</button></div>
          </label>
          <button className="forgot-password-button" type="button" onClick={() => { setRecoveryMode(true); setKeyboard(false); setError(''); setRecoveryNotice(''); }}>{t('login.forgotPassword')}</button>
          <button className="primary login-button" type="submit" disabled={busy}>{t('login.submit')}</button>
        </>}
      </form>
      {!recoveryMode && <button className="keyboard-toggle" onClick={() => setKeyboard(v => !v)} aria-label={t('login.openKeyboard')}>⌨</button>}
      {!recoveryMode && keyboard && <div className="virtual-keyboard">
        <div className="keyboard-head"><b>{t('login.onScreenKeyboard')}</b><button onClick={() => setKeyboard(false)}>{t('common.close')}</button></div>
        {keys.map((row, i) => <div className="key-row" key={i}>{row.map(k => <button type="button" key={k} onClick={() => typeKey(k)}>{shift ? k.toUpperCase() : k}</button>)}</div>)}
        <div className="key-row"><button type="button" onClick={() => setShift(v => !v)}>{t('login.shift')}</button><button type="button" onClick={() => typeKey('SPACE')}>{t('login.space')}</button><button type="button" onClick={() => typeKey('BACKSPACE')}>{t('login.backspace')}</button><button type="button" onClick={() => typeKey('ENTER')}>{t('login.enter')}</button></div>
      </div>}
    </div>
  );
}
