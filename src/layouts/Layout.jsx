import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, BarChart3, Bell, Building2, CalendarClock, CalendarDays, ChevronDown, ChevronUp,
  CircleDollarSign, CreditCard, Database, FileText, Globe2, LayoutDashboard, LibraryBig, ListChecks,
  LogOut, Menu, MessageSquare, Package, Pencil, ReceiptText, Ruler, Search, Settings2, ShieldCheck,
  ShoppingCart, UserRound, UsersRound, Workflow
} from 'lucide-react';
import { getData, refreshNotifications, saveData, logActivity } from '../services/storage';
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
      { title: 'Cart', key: 'misc-cart', icon: 'cart' },
      { title: 'Countries and Languages', key: 'misc-countries-languages', icon: 'countries' },
      { title: 'Currency', key: 'misc-currency', icon: 'currency' },
      { title: 'Inquiry', id: 'inquiry', icon: 'inquiry', children: [
        { title: 'Person', id: 'inquiry-person', icon: 'person', children: [
          { title: 'Gender', key: 'misc-inquiry-gender' },
          { title: 'Employee Identification', key: 'misc-inquiry-employee-identification' },
          { title: 'Personal Identification Type', key: 'misc-inquiry-personal-identification-type' },
          { title: 'Religion', key: 'misc-inquiry-religion' }
        ]},
        { title: 'Organization', id: 'inquiry-organization', icon: 'organization', children: [
          { title: 'Business Type', key: 'misc-inquiry-business-type' },
          { title: 'Organization Identification Type', key: 'misc-inquiry-organization-identification-type' },
          { title: 'Organization Unit Type', key: 'misc-inquiry-organization-unit-type' }
        ]},
        { title: 'UOM', key: 'misc-unit-of-measurement', icon: 'uom' },
        { title: 'Voucher', id: 'inquiry-voucher', icon: 'voucher', children: [
          { title: 'Activity', key: 'misc-activity', icon: 'activity' },
          { title: 'Payment Methods', key: 'misc-payment-methods', icon: 'payment' }
        ]}
      ]}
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
    { title: 'Sales Reports', icon: 'sales-report', items: [
      ['Sales Management System Report', 'report-sales-management']
    ]},
    { title: 'Inventory Reports', icon: 'inventory-report', items: [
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
  const location = useLocation();
  const navigate = useNavigate();
  const unreadMessages = (liveData.messages || []).filter(m => !m.read).length;
  const unreadNotifications = (liveData.notifications || []).filter(n => !n.read).length;
  const today = new Date();
  const ethiopianToday = gregorianToEthiopian(today);
  const gregorianLabel = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const ethiopianLabel = `${ethiopianToday.day} ${ethiopianMonths[ethiopianToday.month - 1]} ${ethiopianToday.year}`;

  useEffect(() => {
    const moduleKey = location.pathname.split('/').pop();
    if (!moduleKey.startsWith('misc-')) return;
    const keys = ['c0', 'c0-2'];
    if (moduleKey.startsWith('misc-inquiry-')
      || ['misc-unit-of-measurement', 'misc-voucher', 'misc-activity', 'misc-payment-methods'].includes(moduleKey)) {
      keys.push('inquiry');
    }
    if (['misc-inquiry-gender', 'misc-inquiry-employee-identification', 'misc-inquiry-personal-identification-type', 'misc-inquiry-religion'].includes(moduleKey)) {
      keys.push('inquiry-person');
    }
    if (['misc-inquiry-business-type', 'misc-inquiry-organization-identification-type', 'misc-inquiry-organization-unit-type'].includes(moduleKey)) {
      keys.push('inquiry-organization');
    }
    if (['misc-activity', 'misc-payment-methods'].includes(moduleKey)) keys.push('inquiry-voucher');
    setOpen(current => ({ ...current, ...Object.fromEntries(keys.map(key => [key, true])) }));
  }, [location.pathname]);

  const toggle = key => setOpen(v => ({ ...v, [key]: !v[key] }));
  const renderMiscEntry = (entry, key, depth = 0) => {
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
          {menu.map((category, ci) => (
            <div className="nav-category" key={category.title}>
              <button className="nav-category-title" title={collapsed ? category.title : ''} aria-expanded={!!open[`c${ci}`] && !collapsed} onClick={() => toggle(`c${ci}`)}>
                <span><SidebarItemIcon icon={category.icon} /></span>{!collapsed && <><b>{category.title}</b><em aria-hidden="true">{open[`c${ci}`] ? <ChevronUp /> : <ChevronDown />}</em></>}
              </button>
              <div className={`nav-collapse nav-category-collapse${open[`c${ci}`] && !collapsed ? ' is-open' : ''}`} aria-hidden={!open[`c${ci}`] || collapsed} inert={!open[`c${ci}`] || collapsed}>
                <div className="nav-collapse-inner">
                  <div className="nav-children">
                    {category.children.map((child, ii) => (
                      <div key={child.title}>
                        <button className="nav-child-title" aria-expanded={!!open[`c${ci}-${ii}`]} onClick={() => toggle(`c${ci}-${ii}`)}>
                          <span><SidebarItemIcon icon={child.icon} /></span>{child.title}<em aria-hidden="true">{open[`c${ci}-${ii}`] ? <ChevronUp /> : <ChevronDown />}</em>
                        </button>
                        <div className={`nav-collapse${open[`c${ci}-${ii}`] ? ' is-open' : ''}`} aria-hidden={!open[`c${ci}-${ii}`]} inert={!open[`c${ci}-${ii}`]}>
                          <div className="nav-collapse-inner">
                            <div className="nav-items">
                              {child.entries
                                ? child.entries.map((entry, ei) => renderMiscEntry(entry, `m${ci}-${ii}-${ei}`))
                                : (child.items || []).map(([title, key, icon]) => <NavLink key={key} to={`/module/${key}`} onClick={() => setMobileMenuOpen(false)}><span><SidebarItemIcon icon={icon || key} /></span>{title}</NavLink>)}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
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
            <NavLink to="/dashboard"><LayoutDashboard className="nav-icon" aria-hidden="true" />Dashboard</NavLink>
            <NavLink to="/calendar"><CalendarDays className="nav-icon" aria-hidden="true" />Calendar</NavLink>
            <NavLink to="/activity-log"><Activity className="nav-icon" aria-hidden="true" />Activity Log</NavLink>
            <NavLink to="/security"><ShieldCheck className="nav-icon" aria-hidden="true" />Security</NavLink>
          </nav>
          <div className="top-actions">
            <button className="utility-button" title="Messages" aria-label="Messages" onClick={() => navigate('/module/messages')}>
              <MessageSquare className="nav-icon" aria-hidden="true" />
              {unreadMessages > 0 && <b>{unreadMessages}</b>}
            </button>
            <button className="utility-button" title="Notifications" aria-label="Notifications" onClick={() => navigate('/module/notifications')}>
              <Bell className="nav-icon" aria-hidden="true" />
              {unreadNotifications > 0 && <b>{unreadNotifications}</b>}
            </button>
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
              <button onClick={() => { setProfileOpen(false); navigate('/module/settings'); }}><span><Settings2 aria-hidden="true" /></span>Application Settings</button>
              <button onClick={() => { setProfileOpen(false); navigate('/module/backup'); }}><span><Database aria-hidden="true" /></span>Backup & Restore</button>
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
  library: LibraryBig, operations: Workflow, reports: BarChart3, trade: Package, entities: Building2, misc: Settings2,
  accounting: CalendarClock, cart: ShoppingCart, countries: Globe2, currency: CircleDollarSign, inquiry: Search,
  person: UserRound, organization: Building2, uom: Ruler, voucher: ReceiptText, activity: Activity, payment: CreditCard,
  sales: ShoppingCart, inventory: Package, 'sales-report': BarChart3, 'inventory-report': ListChecks,
  item: Package, product: Package, service: Workflow, employee: UserRound, customer: UsersRound, supplier: Building2,
  'misc-inquiry-gender': UsersRound, 'misc-inquiry-employee-identification': UserRound,
  'misc-inquiry-personal-identification-type': FileText, 'misc-inquiry-religion': UsersRound,
  'misc-inquiry-business-type': Building2, 'misc-inquiry-organization-identification-type': FileText,
  'misc-inquiry-organization-unit-type': Building2, 'cash-sales': ShoppingCart, 'credit-sales': CreditCard,
  'sales-adjustment': FileText, 'sales-return': ShoppingCart, 'purchase-order': FileText,
  'goods-receiving': Package, 'store-request': ListChecks, 'store-issue': Package,
  'store-transfer': Workflow, 'store-return': Workflow, 'stock-adjustment': Settings2,
  'item-consumption': Package, 'report-sales-management': BarChart3, 'report-stock-transactions': ListChecks,
  'report-stocks': Package
};

function SidebarItemIcon({ icon }) {
  const Icon = sidebarIcons[icon] || FileText;
  return <Icon className="nav-icon" aria-hidden="true" focusable="false" strokeWidth={1.8} />;
}
