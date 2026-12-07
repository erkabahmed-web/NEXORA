import React, { useState } from 'react';
import { getData, saveData, logActivity } from '../services/storage';
import { createPasswordCredential, verifyPassword } from '../services/auth';
import { useTranslation } from '../i18n';
export default function Security({ session }) {
  const { t } = useTranslation();
  const [form,setForm]=useState({oldPassword:'',newPassword:'',confirmPassword:''});
  const [message,setMessage]=useState('');
  const [saving,setSaving]=useState(false);
  const submit=async e=>{
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const data=getData(); const user=data.users.find(u=>u.username===session.username);
    try {
      if(!user||!(await verifyPassword(form.oldPassword,user))){setMessage(t('security.oldPasswordIncorrect'));return;}
      if(form.newPassword.length<8){setMessage(t('security.passwordMinLength'));return;}
      if(form.newPassword!==form.confirmPassword){setMessage(t('security.passwordMismatch'));return;}
      Object.assign(user, await createPasswordCredential(form.newPassword));
      delete user.password;
      saveData(data); logActivity('Password changed','Security','Update');
      setForm({oldPassword:'',newPassword:'',confirmPassword:''}); setMessage(t('security.passwordUpdated'));
    } catch (error) {
      console.error('NEXORA could not update the account password.', error);
      setMessage(t('security.passwordUpdateFailed'));
    } finally {
      setSaving(false);
    }
  };
  return <div><div className="page-heading"><div><p>{t('security.account')}</p><h1>{t('security.changePassword')}</h1></div></div><section className="panel security-panel"><div className="security-user"><div className="avatar large-avatar">{session.employeeName?.[0]}</div><div><b>{session.employeeName}</b><small>{session.username}</small></div></div>{message&&<div className={message===t('security.passwordUpdated')?'success-banner':'error-banner'}>{message}</div>}<form className="form-grid" onSubmit={submit}><label>{t('security.oldPassword')}<input type="password" required value={form.oldPassword} onChange={e=>setForm({...form,oldPassword:e.target.value})}/></label><label>{t('security.newPassword')}<input type="password" required value={form.newPassword} onChange={e=>setForm({...form,newPassword:e.target.value})}/></label><label>{t('security.confirmNewPassword')}<input type="password" required value={form.confirmPassword} onChange={e=>setForm({...form,confirmPassword:e.target.value})}/></label><div className="form-actions"><button className="primary" disabled={saving}>{t('security.apply')}</button></div></form></section></div>
}
