import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import Login from './pages/Login';
import Layout from './layouts/Layout';
import Dashboard from './pages/Dashboard';
import IndustryDashboard from './pages/IndustryDashboard';
import CalendarPage from './pages/CalendarPage';
import ActivityLog from './pages/ActivityLog';
import Security from './pages/Security';
import PlatformAdmin from './pages/PlatformAdmin';
import GenericModule from './pages/GenericModule';
import { getUserBusinessProfile, isBusinessModuleEnabled } from './config/businessTypes';
import { hasPermission, isSuperAdminSession } from './services/permissions';
import { initializeData, getData, getSession, endSession } from './services/storage';
import { useTranslation } from './i18n';

export default function App() {
  const [session, setSession] = useState(() => getSession());

  useEffect(() => {
    initializeData();
  }, []);

  const logout = () => {
    endSession();
    setSession(null);
  };

  if (!session) {
    return <Routes><Route path="*" element={<Login onLogin={setSession} />} /></Routes>;
  }

  const appData = getData();
  const superAdmin = isSuperAdminSession(session);

  const defaultWorkspace = superAdmin
    ? '/platform-admin'
    : hasPermission(session, 'settings', 'manageSettings', appData)
      ? '/dashboard'
      : hasPermission(session, 'product', 'view', appData) ? '/industry-dashboard' : '/dashboard';

  return (
    <Routes>
      <Route element={<Layout session={session} onLogout={logout} />}>
        <Route path="/" element={<Navigate to={defaultWorkspace} replace />} />
        <Route path="/dashboard" element={<RouteGuard session={session} moduleKey="dashboard"><Dashboard /></RouteGuard>} />
        <Route path="/platform-admin" element={<RouteGuard session={session} moduleKey="platform-admin"><PlatformAdmin /></RouteGuard>} />
        <Route path="/industry-dashboard" element={<RouteGuard session={session} moduleKey="industry-dashboard" featureKey="industry-dashboard"><IndustryDashboard /></RouteGuard>} />
        <Route path="/electronics-dashboard" element={<RouteGuard session={session} moduleKey="electronics-dashboard" featureKey="electronics-dashboard" requiredBusinessType="electronics"><IndustryDashboard /></RouteGuard>} />
        <Route path="/calendar" element={<RouteGuard session={session} moduleKey="calendar"><CalendarPage /></RouteGuard>} />
        <Route path="/activity-log" element={<RouteGuard session={session} moduleKey="activity-log"><ActivityLog /></RouteGuard>} />
        <Route path="/security" element={<RouteGuard session={session} moduleKey="security"><Security session={session} /></RouteGuard>} />
        <Route path="/module/:moduleKey" element={<ModuleRoute session={session} />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}

function ModuleRoute({ session }) {
  const { moduleKey } = useParams();
  const location = useLocation();
  if (moduleKey === 'item') {
    const search = new URLSearchParams(location.search);
    search.set('recordType', 'item');
    return <Navigate to={`/module/product?${search.toString()}`} replace />;
  }
  return <RouteGuard session={session} moduleKey={moduleKey} featureKey={moduleKey}>
    <GenericModule />
  </RouteGuard>;
}

function RouteGuard({ session, moduleKey, featureKey = moduleKey, requiredBusinessType, children }) {
  const { t } = useTranslation();
  const data = getData();
  const superAdmin = isSuperAdminSession(session);
  if (superAdmin && moduleKey !== 'platform-admin') return <Navigate to="/platform-admin" replace />;
  if (!superAdmin && moduleKey === 'platform-admin') {
    return <div className="content"><section className="panel"><div className="empty" role="alert">{t('routes.noAccess')}</div></section></div>;
  }
  const businessProfile = getUserBusinessProfile(session, data.company);
  const fallbackPath = superAdmin ? '/platform-admin' : hasPermission(session, 'product', 'view', data) ? '/industry-dashboard' : '/dashboard';
  if (!superAdmin && requiredBusinessType && businessProfile.businessType !== requiredBusinessType) return <Navigate to={fallbackPath} replace />;
  if (!superAdmin && !isBusinessModuleEnabled(businessProfile, featureKey)) return <Navigate to={fallbackPath} replace />;
  if (!hasPermission(session, moduleKey, moduleKey === 'settings' ? 'manageSettings' : 'view', data)) {
    return <div className="content"><section className="panel"><div className="empty" role="alert">{t('routes.noAccess')}</div></section></div>;
  }
  return children;
}
