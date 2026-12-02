import React, { useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { getData, refreshNotifications, saveData, logActivity } from '../services/storage';
import { ethiopianMonths, gregorianToEthiopian } from '../utils/calendar';

const menu = [
  { title: 'SYSTEM LIBRARY', icon: '▦', children: [
    { title: 'Transactional Articles', icon: '◇', items: [
      ['Item', 'item'], ['Product', 'product'], ['Service', 'service']
    ]},
    { title: 'Parties', icon: '◎', items: [
      ['Employee', 'employee'], ['Customer', 'customer'], ['Supplier', 'supplier']
    ]}
  ]},
  { title: 'SUB SYSTEMS', icon: '▣', children: [
    { title: 'Sales & Marketing', icon: '◎', items: [
      ['Cash Sales', 'cash-sales'], ['Credit Sales', 'credit-sales'], ['Sales Adjustment', 'sales-adjustment'], ['Sales Return', 'sales-return']
    ]},
    { title: 'Inventory', icon: '▤', items: [
      ['Purchase Order', 'purchase-order'], ['Goods Receiving', 'goods-receiving'], ['Store Request', 'store-request'], ['Store Issue', 'store-issue'],
      ['Store Transfer', 'store-transfer'], ['Store Return', 'store-return'], ['Stock Adjustment', 'stock-adjustment'], ['Item Consumption', 'item-consumption']
    ]}
  ]},
  { title: 'REPORTS', icon: '▧', children: [
    { title: 'Sales Reports', icon: '◫', items: [
      ['Sales & Marketing Management System Report', 'report-sales-management']
    ]},
    { title: 'Inventory Reports', icon: '▥', items: [
      ['Stock Transactions', 'report-stock-transactions'], ['Stocks Report', 'report-stocks']
    ]}
  ]}
];

export default function Layout({ session, onLogout }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [open, setOpen] = useState({});
  const [profileOpen, setProfileOpen] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState(session.photo || '');
  const [photoError, setPhotoError] = useState('');
  const photoInput = useRef(null);
  const data = getData();
  refreshNotifications();
  const liveData = getData();
  const navigate = useNavigate();
  const unreadMessages = (liveData.messages || []).filter(m => !m.read).length;
  const unreadNotifications = (liveData.notifications || []).filter(n => !n.read).length;
  const today = new Date();
  const ethiopianToday = gregorianToEthiopian(today);
  const gregorianLabel = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const ethiopianLabel = `${ethiopianToday.day} ${ethiopianMonths[ethiopianToday.month - 1]} ${ethiopianToday.year}`;

  const toggle = key => setOpen(v => ({ ...v, [key]: !v[key] }));
  const toggleSidebar = () => {
    if (window.matchMedia('(max-width: 900px)').matches) {
      setMobileMenuOpen(false);
      return;
    }
    setCollapsed(v => !v);
  };
  const changeProfilePhoto = event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Choose an image file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPhotoError('Photo must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setPhotoError('Could not read this photo. Please try another file.');
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setPhotoError('Could not read this photo. Please try another file.');
        return;
      }
      const current = getData();
      const userExists = (current.users || []).some(user => user.username === session.username);
      if (!userExists) {
        setPhotoError('Could not find the signed-in user account.');
        return;
      }
      current.users = current.users.map(user => user.username === session.username ? { ...user, photo: reader.result } : user);
      current.employees = (current.employees || []).map(employee => employee.username === session.username ? { ...employee, photo: reader.result } : employee);
      saveData(current);
      sessionStorage.setItem('nexora_session', JSON.stringify({ ...session, photo: reader.result }));
      setProfilePhoto(reader.result);
      setPhotoError('');
      logActivity('Profile photograph updated', 'Profile', 'Update');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className={`app-shell ${collapsed ? 'collapsed' : ''}`}>
      {mobileMenuOpen && <button className="mobile-menu-backdrop" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation menu" />}
      <aside className={`sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="brand"><span className="brand-mark">N</span>{!collapsed && <b>NEXORA</b>}</div>
        <button className="hamburger" onClick={toggleSidebar} aria-label={mobileMenuOpen ? 'Close navigation' : 'Toggle sidebar'}>☰</button>
        <nav>
          {menu.map((category, ci) => (
            <div className="nav-category" key={category.title}>
              <button className="nav-category-title" title={collapsed ? category.title : ''} onClick={() => toggle(`c${ci}`)}>
                <span>{category.icon}</span>{!collapsed && <><b>{category.title}</b><em>{open[`c${ci}`] ? '⌃' : '⌄'}</em></>}
              </button>
              {open[`c${ci}`] && !collapsed && <div className="nav-children">
                {category.children.map((child, ii) => (
                  <div key={child.title}>
                    <button className="nav-child-title" onClick={() => toggle(`c${ci}-${ii}`)}><span>{child.icon}</span>{child.title}<em>{open[`c${ci}-${ii}`] ? '⌃' : '⌄'}</em></button>
                    {open[`c${ci}-${ii}`] && <div className="nav-items">
                      {child.items.map(([title, key]) => <NavLink key={key} to={`/module/${key}`} onClick={() => setMobileMenuOpen(false)}><span>•</span>{title}</NavLink>)}
                    </div>}
                  </div>
                ))}
              </div>}
            </div>
          ))}
        </nav>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="welcome">
            <button className="mobile-menu-toggle" onClick={() => setMobileMenuOpen(true)} aria-label="Open navigation menu" aria-expanded={mobileMenuOpen}>☰</button>
            <span className="welcome-title">Welcome To {liveData.company?.name} – {liveData.company?.branch}</span>
            <span className="welcome-dates"><span><b>GC</b>{gregorianLabel}</span><span><b>EC</b>{ethiopianLabel}</span></span>
          </div>
          <nav className="top-nav">
            <NavLink to="/dashboard">▦ Dashboard</NavLink>
            <NavLink to="/calendar">▣ Calendar</NavLink>
            <NavLink to="/activity-log">◷ Activity Log</NavLink>
            <NavLink to="/security">⬟ Security</NavLink>
          </nav>
          <div className="top-actions">
            <button className="utility-button" title="Messages" aria-label="Messages" onClick={() => navigate('/module/messages')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v11H9l-5 3v-14Z"/><path d="M8 9h8M8 13h5"/></svg>
              {unreadMessages > 0 && <b>{unreadMessages}</b>}
            </button>
            <button className="utility-button" title="Notifications" aria-label="Notifications" onClick={() => navigate('/module/notifications')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/></svg>
              {unreadNotifications > 0 && <b>{unreadNotifications}</b>}
            </button>
            <button className={`profile-button ${profileOpen ? 'is-open' : ''}`} onClick={() => setProfileOpen(v => !v)} aria-expanded={profileOpen} aria-label="Open user profile">
              <span className="avatar profile-avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : session.employeeName?.[0] || 'U'}<span className="online-indicator"></span></span>
              <span className="profile-text"><b>{session.employeeName}</b><small>{session.role}</small></span>
              <span className="profile-chevron">{profileOpen ? '⌃' : '⌄'}</span>
            </button>
            {profileOpen && <div className="profile-menu">
              <div className="profile-menu-header">
                <button className="profile-photo-button" onClick={() => photoInput.current?.click()} aria-label="Choose profile photo">
                  <span className="avatar profile-menu-avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : session.employeeName?.[0] || 'U'}<span className="photo-edit-icon">✎</span></span>
                </button>
                <div><b>{session.employeeName}</b><small>{session.username}</small><span className="role-badge">{session.role}</span></div>
                <input ref={photoInput} className="profile-photo-input" type="file" accept="image/*" onChange={changeProfilePhoto} />
              </div>
              <button className="change-photo-action" onClick={() => photoInput.current?.click()}>＋ Change profile photo</button>
              {photoError && <p className="profile-photo-error" role="alert">{photoError}</p>}
              <button onClick={() => { setProfileOpen(false); navigate('/module/settings'); }}><span>⚙</span>Application Settings</button>
              <button onClick={() => { setProfileOpen(false); navigate('/module/backup'); }}><span>▣</span>Backup & Restore</button>
              <button className="logout-action" onClick={onLogout}><span>↪</span>Logout</button>
            </div>}
          </div>
        </header>
        <section className="content"><Outlet /></section>
      </main>
    </div>
  );
}
