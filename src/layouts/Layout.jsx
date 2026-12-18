import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, BarChart3, Bell, Building2, CalendarClock, CalendarDays, ChevronDown, ChevronUp,
  CircleDollarSign, CreditCard, Database, FileText, Globe2, LayoutDashboard, LibraryBig, ListChecks,
  LogOut, Menu, MessageSquare, Package, Pencil, ReceiptText, Ruler, Search, Settings2, ShieldCheck,
  Settings, ShoppingCart, UserRound, UsersRound, Workflow
} from 'lucide-react';
import {
  getData, getEffectivePermissions, isCompanyModuleActive, refreshNotifications, saveData,
  logActivity, STORAGE_KEY
} from '../services/storage';
import { ethiopianMonths, gregorianToEthiopian } from '../utils/calendar';
import AppFooter from '../components/AppFooter';

const menu = [
  { title: 'Business Libraries', icon: 'library', children: [
    { title: 'Trade Elements', icon: 'trade', items: [
      ['Item', 'item'], ['Product', 'product'], ['Service', 'service']
    ]},
    { title: 'Business Entities', icon: 'entities', items: [
      ['Employee', 'employee'], ['Customer', 'customer'], ['Supplier', 'supplier']
    ]},
    { title: 'Miscellaneous', icon: 'misc', entries: [
      { title: 'Accounting Period', key: 'misc-accounting-period', icon: 'accounting' },
      { title: 'Store', key: 'misc-store', icon: 'store' },
      { title: 'Unit of Measurement', key: 'misc-unit-of-measurement', icon: 'uom' }
    ]}
  ]},
  { title: 'Business Operations', icon: 'operations', children: [
    { title: 'Sales', icon: 'sales', items: [
      ['Cash Sales', 'cash-sales'], ['Credit Sales', 'credit-sales'], ['Sales Adjustment', 'sales-adjustment'], ['Sales Return', 'sales-return']
    ]},
    { title: 'Inventory', icon: 'inventory', items: [
      ['Purchase Order', 'purchase-order'], ['Goods Receiving', 'goods-receiving'], ['Store Request', 'store-request'], ['Store Issue', 'store-issue'],
      ['Store Transfer', 'store-transfer'], ['Store Return', 'store-return'], ['Stock Adjustment', 'stock-adjustment'], ['Item Consumption', 'item-consumption']
    ]}
  ]},
  { title: 'Reports', icon: 'reports', children: [
    { title: 'Management Reports', icon: 'reports', items: [
      ['Executive Dashboard', 'report-executive-dashboard'],
      ['Consolidated Business Performance', 'report-consolidated-business-performance']
    ]},
    { title: 'Sales Reports', icon: 'sales-report', items: [
      ['Sales Performance Report', 'report-sales-performance'],
      ['Sales Transaction Report', 'report-sales-transactions'],
      ['Customer Receivables & Collections', 'report-sales-receivables']
    ]},
    { title: 'Purchase Reports', icon: 'inventory-report', items: [
      ['Purchase Performance Report', 'report-purchase-performance'],
      ['Purchase Transaction Report', 'report-purchase-transactions'],
      ['Supplier Payables & Payments', 'report-supplier-payables']
    ]},
    { title: 'Inventory Reports', icon: 'inventory-report', items: [
      ['Stock Position Report', 'report-stock-position'],
      ['Stock Movement Report', 'report-stock-movement'],
      ['Inventory Valuation Report', 'report-inventory-valuation'],
      ['Stock Control Report', 'report-stock-control']
    ]},
    { title: 'Financial Reports', icon: 'reports', items: [
      ['Cash & Bank Report', 'report-cash-bank'],
      ['Income & Expense Report', 'report-income-expense'],
      ['Profit & Loss Statement', 'report-profit-loss'],
      ['Balance Sheet', 'report-balance-sheet']
    ]},
    { title: 'Account Statements', icon: 'customer', items: [
      ['Customer Account Statement', 'report-customer-statement'],
      ['Supplier Account Statement', 'report-supplier-statement']
    ]}
  ]}
];

const systemSettingsMenu = [
  ['General Settings', 'general-settings'],
  ['Security & User Management', 'security-user-management'],
  ['Roles & Permissions', 'roles-permissions'],
  ['Department Management', 'department-management'],
  ['System Licence & Subscription', 'system-licence-subscription'],
  ['Company Preferences', 'company-preferences'],
  ['Notification Settings', 'notification-settings'],
  ['Backup & Restore', 'backup-restore'],
  ['Audit Logs', 'audit-logs'],
  ['System Information', 'system-information']
];

export default function Layout({ session, onLogout, companyPreferences, accessRevision }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [open, setOpen] = useState({});
  const [miscSelected, setMiscSelected] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState(session.photo || '');
  const [photoError, setPhotoError] = useState('');
  const [liveData, setLiveData] = useState(() => getData());
  const photoInput = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const permissions = useMemo(
    () => getEffectivePermissions(session.username),
    [session.username, liveData, accessRevision]
  );
  const canView = moduleId => permissions[moduleId]?.view === true;
  const accessibleSettings = systemSettingsMenu.filter(([, section]) => canView(`settings-${section}`));
  const hasSettingsAccess = canView('settings') || accessibleSettings.length > 0;
  const settingsHome = canView('settings') ? '/settings' : `/settings/${accessibleSettings[0]?.[1] || 'general-settings'}`;
  const unreadMessages = useMemo(() => (liveData.messages || []).filter(message => !message.read).length, [liveData.messages]);
  const unreadNotifications = useMemo(() => (liveData.notifications || []).filter(notification => !notification.read).length, [liveData.notifications]);
  const today = new Date();
  const ethiopianToday = gregorianToEthiopian(today);
  const gregorianLabel = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const ethiopianLabel = `${ethiopianToday.day} ${ethiopianMonths[ethiopianToday.month - 1]} ${ethiopianToday.year}`;

  useEffect(() => {
    const moduleKey = location.pathname.split('/').pop();
    setMiscSelected(moduleKey.startsWith('misc-'));
    if (location.pathname.startsWith('/settings/')) {
      setOpen(current => ({ ...current, systemSettings: true }));
    }
    if (['misc-accounting-period', 'misc-store', 'misc-unit-of-measurement'].includes(moduleKey)) {
      setOpen(current => ({ ...current, c0: true, 'c0-2': true }));
    }
  }, [location.pathname]);

  useEffect(() => {
    refreshNotifications();
    setLiveData(getData());
  }, []);

  useEffect(() => {
    const refreshFromOtherTab = event => {
      if (event.key === STORAGE_KEY) setLiveData(getData());
    };
    window.addEventListener('storage', refreshFromOtherTab);
    return () => window.removeEventListener('storage', refreshFromOtherTab);
  }, []);

  const toggle = key => setOpen(v => ({ ...v, [key]: !v[key] }));
  const toggleSystemSettings = event => {
    toggle('systemSettings');
    if (event.target.closest('a')) setMobileMenuOpen(false);
  };
  const renderMiscEntry = (entry, key, depth = 0) => {
    if (entry.key && !canView(entry.key)) return null;
    if (entry.key) return <NavLink className={depth === 0 ? undefined : 'nav-nested-link'} key={key} to={`/module/${entry.key}`} onClick={() => setMobileMenuOpen(false)}>
      <span><SidebarItemIcon icon={entry.icon || entry.key} /></span>{entry.title}
    </NavLink>;
    const entryKey = entry.id || key;
    const expanded = !!open[entryKey];
    const groupTitleClass = depth === 0 ? 'nav-nested-title' : 'nav-subgroup-title';
    const groupContentClass = depth === 0 ? 'nav-nested-content' : 'nav-subgroup-links';
    return <div className={depth === 0 ? 'nav-nested-group' : 'nav-subgroup'} key={key}>
      <button className={`${groupTitleClass}${entry.icon && depth > 0 ? ' nav-subgroup-title-icon' : ''}`} aria-expanded={expanded} onClick={() => toggle(entryKey)}>
        {entry.icon && <span><SidebarItemIcon icon={entry.icon} /></span>}{entry.title}<em aria-hidden="true">{expanded ? <ChevronUp /> : <ChevronDown />}</em>
      </button>
      <div className={`nav-collapse${expanded ? ' is-open' : ''}`} aria-hidden={!expanded} inert={!expanded}>
        <div className="nav-collapse-inner">
          <div className={groupContentClass}>
            {entry.children.map((child, index) => renderMiscEntry(child, child.id || `${entryKey}-${index}`, depth + 1))}
          </div>
        </div>
      </div>
    </div>;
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
        <button className="hamburger" onClick={toggleSidebar} aria-label={mobileMenuOpen ? 'Close navigation' : 'Toggle sidebar'}><Menu className="nav-icon" aria-hidden="true" /></button>
        <nav>
          {hasSettingsAccess && (
            <div className="nav-category system-settings-category">
              <div className={`system-settings-heading${open.systemSettings && !collapsed ? ' is-expanded' : ''}`} onClick={toggleSystemSettings}>
                <NavLink to={settingsHome} end className={({ isActive }) => `system-settings-link${isActive ? ' active' : ''}`} title={collapsed ? 'System Settings' : ''}>
                  <span><Settings className="nav-icon" aria-hidden="true" /></span>{!collapsed && <b>System Settings</b>}
                </NavLink>
                {!collapsed && <button type="button" className="system-settings-toggle" aria-label="Toggle System Settings submenu" aria-expanded={!!open.systemSettings}>
                  {open.systemSettings ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
                </button>}
              </div>
              <div className={`nav-collapse${open.systemSettings && !collapsed ? ' is-open' : ''}`} aria-hidden={!open.systemSettings || collapsed} inert={!open.systemSettings || collapsed}>
                <div className="nav-collapse-inner">
                  <div className="nav-items system-settings-items">
                    {accessibleSettings.map(([title, section]) => <NavLink key={section} to={`/settings/${section}`} onClick={() => setMobileMenuOpen(false)}>{title}</NavLink>)}
                  </div>
                </div>
              </div>
            </div>
          )}
          {menu.map((category, ci) => (
            <div className="nav-category" key={category.title}>
              <button className={`nav-category-title${category.title === 'Business Operations' ? ' nav-category-title-operations' : ''}`} title={collapsed ? category.title : ''} aria-expanded={!!open[`c${ci}`] && !collapsed} onClick={() => toggle(`c${ci}`)}>
                <span><SidebarItemIcon icon={category.icon} /></span>{!collapsed && <><b>{category.title}</b><em aria-hidden="true">{open[`c${ci}`] ? <ChevronUp /> : <ChevronDown />}</em></>}
              </button>
              <div className={`nav-collapse nav-category-collapse${open[`c${ci}`] && !collapsed ? ' is-open' : ''}`} aria-hidden={!open[`c${ci}`] || collapsed} inert={!open[`c${ci}`] || collapsed}>
                <div className="nav-collapse-inner">
                  <div className="nav-children">
                    {category.children.map((child, ii) => {
                      const childKey = `c${ci}-${ii}`;
                      const availableItems = (child.items || []).filter(([, key]) =>
                        isCompanyModuleActive(companyPreferences, key) && canView(key)
                      );
                      if (child.items && !availableItems.length) return null;
                      if (child.entries && !child.entries.some(entry => canView(entry.key))) return null;
                      return <div key={child.title}>
                        <button className={`nav-child-title${child.title === 'Miscellaneous' && miscSelected ? ' is-selected' : ''}`} aria-expanded={!!open[childKey]} onClick={() => { toggle(childKey); if (child.title === 'Miscellaneous') setMobileMenuOpen(false); }}>
                          <span><SidebarItemIcon icon={child.icon} /></span>{child.title}<em aria-hidden="true">{open[childKey] ? <ChevronUp /> : <ChevronDown />}</em>
                        </button>
                        <div className={`nav-collapse${open[childKey] ? ' is-open' : ''}`} aria-hidden={!open[childKey]} inert={!open[childKey]}>
                          <div className="nav-collapse-inner">
                            <div className="nav-items">
                              {child.entries
                                ? child.entries.map((entry, ei) => renderMiscEntry(entry, `m${ci}-${ii}-${ei}`))
                                : availableItems.map(([title, key, icon]) => <NavLink key={key} to={`/module/${key}`} onClick={() => setMobileMenuOpen(false)}><span><SidebarItemIcon icon={icon || key} /></span>{title}</NavLink>)}
                            </div>
                          </div>
                        </div>
                      </div>;
                    })}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </nav>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="welcome">
            <button className="mobile-menu-toggle" onClick={() => setMobileMenuOpen(true)} aria-label="Open navigation menu" aria-expanded={mobileMenuOpen}><Menu className="nav-icon" aria-hidden="true" /></button>
            <span className="welcome-title">Welcome To {liveData.company?.name} – {liveData.company?.branch}</span>
            <span className="welcome-dates"><span><b>GC</b>{gregorianLabel}</span><span><b>EC</b>{ethiopianLabel}</span></span>
          </div>
          <nav className="top-nav">
            {canView('dashboard') && <NavLink to="/dashboard"><LayoutDashboard className="nav-icon" aria-hidden="true" />Dashboard</NavLink>}
            {canView('calendar') && <NavLink to="/calendar"><CalendarDays className="nav-icon" aria-hidden="true" />Calendar</NavLink>}
            {canView('activity-log') && <NavLink to="/activity-log"><Activity className="nav-icon" aria-hidden="true" />Activity Log</NavLink>}
            {canView('security') && <NavLink to="/security"><ShieldCheck className="nav-icon" aria-hidden="true" />Security</NavLink>}
          </nav>
          <div className="top-actions">
            {canView('messages') && <button className="utility-button" title="Messages" aria-label="Messages" onClick={() => navigate('/module/messages')}>
              <MessageSquare className="nav-icon" aria-hidden="true" />
              {unreadMessages > 0 && <b>{unreadMessages}</b>}
            </button>}
            {canView('notifications') && <button className="utility-button" title="Notifications" aria-label="Notifications" onClick={() => navigate('/module/notifications')}>
              <Bell className="nav-icon" aria-hidden="true" />
              {unreadNotifications > 0 && <b>{unreadNotifications}</b>}
            </button>}
            <button className={`profile-button ${profileOpen ? 'is-open' : ''}`} onClick={() => setProfileOpen(v => !v)} aria-expanded={profileOpen} aria-label="Open user profile">
              <span className="avatar profile-avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : session.employeeName?.[0] || 'U'}<span className="online-indicator"></span></span>
              <span className="profile-text"><b>{session.employeeName}</b><small>{session.role}</small></span>
              <span className="profile-chevron" aria-hidden="true">{profileOpen ? <ChevronUp /> : <ChevronDown />}</span>
            </button>
            {profileOpen && <div className="profile-menu">
              <div className="profile-menu-header">
                <button className="profile-photo-button" onClick={() => photoInput.current?.click()} aria-label="Choose profile photo">
                  <span className="avatar profile-menu-avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : session.employeeName?.[0] || 'U'}<span className="photo-edit-icon"><Pencil aria-hidden="true" /></span></span>
                </button>
                <div><b>{session.employeeName}</b><small>{session.username}</small><span className="role-badge">{session.role}</span></div>
                <input ref={photoInput} className="profile-photo-input" type="file" accept="image/*" onChange={changeProfilePhoto} />
              </div>
              <button className="change-photo-action" onClick={() => photoInput.current?.click()}>＋ Change profile photo</button>
              {photoError && <p className="profile-photo-error" role="alert">{photoError}</p>}
              {canView('settings') && <button onClick={() => { setProfileOpen(false); navigate('/settings'); }}><span><Settings2 aria-hidden="true" /></span>Application Settings</button>}
              {canView('backup') && <button onClick={() => { setProfileOpen(false); navigate('/module/backup'); }}><span><Database aria-hidden="true" /></span>Backup & Restore</button>}
              <button className="logout-action" onClick={onLogout}><span><LogOut aria-hidden="true" /></span>Logout</button>
            </div>}
          </div>
        </header>
        <section className="content"><Outlet /></section>
        <AppFooter />
      </main>
    </div>
  );
}

const sidebarIcons = {
  library: LibraryBig, operations: Workflow, reports: BarChart3, trade: Package, entities: Building2, misc: Settings2, store: Building2,
  accounting: CalendarClock, cart: ShoppingCart, countries: Globe2, currency: CircleDollarSign, inquiry: Search,
  person: UserRound, organization: Building2, uom: Ruler, voucher: ReceiptText, activity: Activity, payment: CreditCard,
  sales: ShoppingCart, inventory: Package, 'sales-report': BarChart3, 'inventory-report': ListChecks,
  item: Package, product: Package, service: Workflow, employee: UserRound, customer: UsersRound, supplier: Building2,
  'misc-inquiry-gender': UsersRound, 'misc-inquiry-employee-identification': UserRound,
  'misc-inquiry-personal-identification-type': FileText, 'misc-inquiry-religion': UsersRound,
  'misc-inquiry-business-type': Building2, 'misc-inquiry-organization-identification-type': FileText,
  'misc-inquiry-organization-unit-type': Building2,   'sales-vouchers': ReceiptText, 'cash-sales': ShoppingCart, 'credit-sales': CreditCard,
  'sales-adjustment': FileText, 'sales-return': ShoppingCart, 'purchase-order': FileText,
  'goods-receiving': Package, 'store-request': ListChecks, 'store-issue': Package,
  'store-transfer': Workflow, 'store-return': Workflow, 'stock-adjustment': Settings2,
  'item-consumption': Package, 'report-sales-management': BarChart3, 'report-stock-transactions': ListChecks,
  'report-sales-performance': BarChart3, 'report-sales-transactions': ReceiptText, 'report-sales-receivables': CreditCard,
  'report-inventory': Package, 'report-purchase': ShoppingCart, 'report-financial': CircleDollarSign,
  'report-customer': UsersRound, 'report-supplier': Building2, 'report-employee': UserRound, 'report-business': BarChart3,
  'report-stocks': Package
};

function SidebarItemIcon({ icon }) {
  const Icon = sidebarIcons[icon] || FileText;
  return <Icon className="nav-icon" aria-hidden="true" focusable="false" strokeWidth={1.8} />;
}
