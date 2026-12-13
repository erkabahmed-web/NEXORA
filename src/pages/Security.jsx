import React, { useState } from 'react';
import { getData, getPasswordPolicy, saveData, logActivity, validatePassword } from '../services/storage';

export default function Security({ session }) {
  const [form,setForm]=useState({oldPassword:'',newPassword:'',confirmPassword:''});
  const [message,setMessage]=useState('');
  const submit=e=>{
    e.preventDefault();
    const data=getData(); const user=data.users.find(u=>u.username===session.username);
    if(!user||user.password!==form.oldPassword){setMessage('The old password is incorrect.');return;}
    const passwordError=validatePassword(form.newPassword,getPasswordPolicy(data.settings));
    if(passwordError){setMessage(passwordError.replace(/^Password/, 'New password'));return;}
    if(form.newPassword!==form.confirmPassword){setMessage('New password and confirmation do not match.');return;}
    user.password=form.newPassword; saveData(data); logActivity('Password changed','Security','Update');
    setForm({oldPassword:'',newPassword:'',confirmPassword:''}); setMessage('Password updated for this demonstration account.');
  };
  return <div><div className="page-heading"><div><p>Account</p><h1>Change Password</h1></div></div><section className="panel security-panel"><div className="security-user"><div className="avatar large-avatar">{session.employeeName?.[0]}</div><div><b>{session.employeeName}</b><small>{session.username}</small></div></div>{message&&<div className={message.includes('updated')?'success-banner':'error-banner'}>{message}</div>}<form className="form-grid" onSubmit={submit}><label>Old Password<input type="password" required value={form.oldPassword} onChange={e=>setForm({...form,oldPassword:e.target.value})}/></label><label>New Password<input type="password" required value={form.newPassword} onChange={e=>setForm({...form,newPassword:e.target.value})}/></label><label>Confirm New Password<input type="password" required value={form.confirmPassword} onChange={e=>setForm({...form,confirmPassword:e.target.value})}/></label><div className="form-actions"><button className="primary">Apply</button></div></form></section></div>
}
