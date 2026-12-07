import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { getData, refreshNotifications, saveData, logActivity } from '../services/storage';
import { getUserBusinessProfile, isBusinessModuleEnabled } from '../config/businessTypes';
import { hasPermission, isSuperAdminSession } from '../services/permissions';
import { ethiopianMonths, gregorianToEthiopian } from '../utils/calendar';
import { useTranslation } from '../i18n';
import LanguageSelector from '../components/LanguageSelector';

const menu = [
  { title: 'Workspace', titleKey: 'navigation.workspace', icon: '⌂', items: [['Dashboard', 'navigation.dashboard', '/dashboard']] },
  { title: 'Catalog', titleKey: 'navigation.catalog', icon: '▣', items: [
    ['Products', 'navigation.products', '/module/product'], ['Industry Dashboard', 'dashboard.industryDashboardFor', '/industry-dashboard'], ['Categories & Units', 'navigation.categoriesUnits', '/module/product?tab=Category']
  ]},
  { title: 'Inventory', titleKey: 'navigation.inventory', icon: '▤', items: [
    ['Stores', 'navigation.stores', '/module/store'], ['Warehouses', 'navigation.warehouses', '/module/warehouse'], ['Physical Stock Count', 'navigation.physicalStockCount', '/module/stock-count'],
    ['Batch / Lot Tracking', 'navigation.batchTracking', '/module/batch-tracking'], ['Serial Number Tracking', 'navigation.serialTracking', '/module/serial-tracking'],
    ['Stock Movements', 'navigation.stockMovements', '/module/report-stock-transactions']
  ]},
  { title: 'Procurement', titleKey: 'navigation.procurement', icon: '⇄', items: [
    ['Purchase Orders', 'navigation.purchaseOrders', '/module/purchase-order'], ['Goods Receiving', 'navigation.goodsReceiving', '/module/goods-receiving'],
    ['Suppliers', 'navigation.suppliers', '/module/supplier'], ['Supplier Returns', 'navigation.supplierReturns', '/module/supplier-return']
  ]},
  { title: 'Sales', titleKey: 'navigation.sales', icon: '◇', items: [
    ['Cash Sales', 'navigation.cashSales', '/module/cash-sales'], ['Credit Sales', 'navigation.creditSales', '/module/credit-sales'],
    ['Sales Adjustments', 'navigation.salesAdjustments', '/module/sales-adjustment'], ['Sales Returns', 'navigation.salesReturns', '/module/sales-return']
  ]},
  { title: 'Reports & Analytics', titleKey: 'navigation.reportsAnalytics', icon: '▧', items: [
    ['Sales Analytics', 'navigation.salesAnalytics', '/module/report-sales-management'], ['Stock Reports', 'navigation.stockReports', '/module/report-stocks'],
    ['Replenishment', 'navigation.replenishment', '/module/report-minimum-stock'], ['Expiry Alerts', 'navigation.expiryAlerts', '/module/report-expiry'],
    ['Batch Report', 'navigation.batchReport', '/module/report-batches'], ['Serial Tracking Report', 'navigation.serialTrackingReport', '/module/report-serial-tracking']
  ]},
  { title: 'Administration', titleKey: 'navigation.administration', icon: '⚙', items: [
    ['Employees', 'navigation.employees', '/module/employee'], ['Customers', 'navigation.customers', '/module/customer'], ['Services', 'navigation.services', '/module/service'],
    ['Settings', 'navigation.settings', '/module/settings'],
    ['Users & Permissions', 'navigation.usersPermissions', '/module/settings#users-permissions']
  ]}
];

const platformMenu = [
  { title: 'Platform', titleKey: 'navigation.platformAdministration', icon: '◇', items: [
    ['Platform overview', 'navigation.platformOverview', '/platform-admin']
  ]}
];

const navigationStorageKey = 'nexora_navigation_groups';

function getStoredOpenGroups() {
  const stored = localStorage.getItem(navigationStorageKey);
  if (!stored) return { Workspace: true, Inventory: true };
  try {
    const parsed = JSON.parse(stored);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid navigation preference format.');
    return parsed;
  } catch (error) {
    console.warn('NEXORA navigation preferences could not be read.', error);
    return { Workspace: true, Inventory: true };
  }
}

export default function Layout({ session, onLogout }) {
  const { t, formatDate } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [open, setOpen] = useState(getStoredOpenGroups);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState(session.photo || '');
  const [photoError, setPhotoError] = useState('');
  const photoInput = useRef(null);
  const data = getData();
  const superAdmin = isSuperAdminSession(session);
  const businessProfile = getUserBusinessProfile(session, data.company);
  if (!superAdmin) refreshNotifications();
  const liveData = getData();
  const navigate = useNavigate();
  const location = useLocation();
  const unreadMessages = (liveData.messages || []).filter(m => !m.read).length;
  const unreadNotifications = (liveData.notifications || []).filter(n => !n.read).length;
  const today = new Date();
  const ethiopianToday = gregorianToEthiopian(today);
  const gregorianLabel = formatDate(today, { month: 'short', day: 'numeric', year: 'numeric' });
  const ethiopianLabel = `${ethiopianToday.day} ${ethiopianMonths[ethiopianToday.month - 1]} ${ethiopianToday.year}`;
  const sessionMenu = superAdmin ? platformMenu : menu;
  const visibleMenu = sessionMenu.map(category => ({
    ...category,
    items: category.items.filter(([, , path]) => {
      const cleanPath = path.split(/[?#]/, 1)[0];
      const moduleKey = cleanPath === '/electronics-dashboard'
        ? 'electronics-dashboard'
        : cleanPath.startsWith('/module/') ? cleanPath.slice('/module/'.length) : cleanPath.slice(1);
      const action = moduleKey === 'settings' ? 'manageSettings' : path.includes('?tab=Category') ? 'edit' : 'view';
      return (superAdmin || isBusinessModuleEnabled(businessProfile, moduleKey)) &&
        hasPermission(session, moduleKey, action, data);
    })
  })).filter(category => category.items.length);

  useEffect(() => {
    localStorage.setItem(navigationStorageKey, JSON.stringify(open));
  }, [open]);
  useEffect(() => {
    const activeGroup = sessionMenu.find(category => category.items.some(([, , path]) =>
      path === location.pathname || (path.startsWith('/module/') && location.pathname.startsWith(path))
    ));
    if (activeGroup) setOpen(current => current[activeGroup.title] ? current : { ...current, [activeGroup.title]: true });
  }, [location.pathname]);

  const toggle = key => setOpen(v => ({ ...v, [key]: !v[key] }));
  const menuItemClass = path => {
    const [targetPath, target] = path.split(/[?#]/, 2);
    if (path.includes('?')) return location.pathname === targetPath && location.search === `?${target}` ? 'active' : '';
    if (path.includes('#')) return location.pathname === targetPath && location.hash === `#${target}` ? 'active' : '';
    return location.pathname === targetPath && !location.search && !location.hash ? 'active' : '';
  };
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
      setPhotoError(t('layout.chooseImage'));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPhotoError(t('layout.photoTooLarge'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setPhotoError(t('layout.readPhotoFailed'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setPhotoError(t('layout.readPhotoFailed'));
        return;
      }
      const current = getData();
      const userExists = (current.users || []).some(user => user.username === session.username);
      if (!userExists) {
        setPhotoError(t('layout.userNotFound'));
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
      {mobileMenuOpen && <button className="mobile-menu-backdrop" onClick={() => setMobileMenuOpen(false)} aria-label={t('layout.closeNavigation')} />}
      <aside className={`sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="brand"><span className="brand-mark">N</span>{!collapsed && <b>NEXORA</b>}</div>
        <button className="hamburger" onClick={toggleSidebar} aria-label={mobileMenuOpen ? t('layout.closeNavigation') : t('layout.toggleSidebar')}>☰</button>
        <nav>
          {visibleMenu.map(category => (
            <div className="nav-category" key={category.title}>
              <button className="nav-category-title" title={collapsed ? t(category.titleKey) : ''} onClick={() => toggle(category.title)} aria-expanded={!!open[category.title]}>
                <span>{category.icon}</span>{!collapsed && <>                <b>{t(category.titleKey)}</b><em>{open[category.title] ? '⌃' : '⌄'}</em></>}
              </button>
              {open[category.title] && !collapsed && <div className="nav-items">
                {category.items.map(([, labelKey, path]) => <NavLink key={path} to={path} className={menuItemClass(path)} onClick={() => setMobileMenuOpen(false)}><span>•</span>{labelKey === 'dashboard.industryDashboardFor'
                  ? t(labelKey, { type: t(`businessTypes.${businessProfile.businessType}`) })
                  : t(labelKey)}</NavLink>)}
              </div>}
            </div>
          ))}
        </nav>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="welcome">
            <button className="mobile-menu-toggle" onClick={() => setMobileMenuOpen(true)} aria-label={t('layout.openNavigation')} aria-expanded={mobileMenuOpen}>☰</button>
            <span className="welcome-title">{superAdmin
              ? t('platformAdmin.title')
              : `${t('layout.welcomeTo')} ${liveData.company?.name} – ${liveData.company?.branch} · ${t(`businessTypes.${businessProfile.businessType}`)}`}</span>
            <span className="welcome-dates"><span><b>GC</b>{gregorianLabel}</span><span><b>EC</b>{ethiopianLabel}</span></span>
          </div>
          <nav className="top-nav">
              {hasPermission(session, 'calendar', 'view', data) && <NavLink to="/calendar">▣ {t('calendar.title')}</NavLink>}
              {hasPermission(session, 'activity-log', 'view', data) && <NavLink to="/activity-log">◷ {t('activity.title')}</NavLink>}
              {hasPermission(session, 'security', 'view', data) && <NavLink to="/security">⬟ {t('navigation.security')}</NavLink>}
          </nav>
          <div className="top-actions">
              <LanguageSelector compact />
              {hasPermission(session, 'messages', 'view', data) && <button className="utility-button" title={t('layout.messages')} aria-label={t('layout.messages')} onClick={() => navigate('/module/messages')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v11H9l-5 3v-14Z"/><path d="M8 9h8M8 13h5"/></svg>
              {unreadMessages > 0 && <b>{unreadMessages}</b>}
            </button>}
            {hasPermission(session, 'notifications', 'view', data) && <button className="utility-button" title={t('dashboard.notifications')} aria-label={t('dashboard.notifications')} onClick={() => navigate('/module/notifications')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/></svg>
              {unreadNotifications > 0 && <b>{unreadNotifications}</b>}
            </button>}
            <button className={`profile-button ${profileOpen ? 'is-open' : ''}`} onClick={() => setProfileOpen(v => !v)} aria-expanded={profileOpen} aria-label={t('layout.openProfile')}>
              <span className="avatar profile-avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : session.employeeName?.[0] || 'U'}<span className="online-indicator"></span></span>
              <span className="profile-text"><b>{session.employeeName}</b><small>{session.role}</small></span>
              <span className="profile-chevron">{profileOpen ? '⌃' : '⌄'}</span>
            </button>
            {profileOpen && <div className="profile-menu">
              <div className="profile-menu-header">
                <button className="profile-photo-button" onClick={() => photoInput.current?.click()} aria-label={t('layout.choosePhoto')}>
                  <span className="avatar profile-menu-avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : session.employeeName?.[0] || 'U'}<span className="photo-edit-icon">✎</span></span>
                </button>
                <div><b>{session.employeeName}</b><small>{session.username}</small><span className="role-badge">{session.role}</span></div>
                <input ref={photoInput} className="profile-photo-input" type="file" accept="image/*" onChange={changeProfilePhoto} />
              </div>
              <button className="change-photo-action" onClick={() => photoInput.current?.click()}>＋ {t('layout.changePhoto')}</button>
              {photoError && <p className="profile-photo-error" role="alert">{photoError}</p>}
              {hasPermission(session, 'backup', 'view', data) && <button onClick={() => { setProfileOpen(false); navigate('/module/backup'); }}><span>▣</span>{t('layout.backupRestore')}</button>}
              <button className="logout-action" onClick={onLogout}><span>↪</span>{t('layout.logout')}</button>
            </div>}
          </div>
        </header>
        <section className="content"><Outlet /></section>
      </main>
    </div>
  );
}
