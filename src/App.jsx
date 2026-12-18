import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import Layout from './layouts/Layout';
import ModuleErrorBoundary from './components/ModuleErrorBoundary';
import {
  ACCESS_CONTROL_EVENT, COMPANY_PREFERENCES_EVENT, endSession, getCompanyPreferences, getSession,
  hasPermission, initializeDataAsync
} from './services/storage';

let startupInitialization = null;
function ensureStartupInitialization() {
  if (!startupInitialization) startupInitialization = initializeDataAsync();
  return startupInitialization;
}

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const ActivityLog = lazy(() => import('./pages/ActivityLog'));
const Security = lazy(() => import('./pages/Security'));
const SystemSettings = lazy(() => import('./pages/SystemSettings'));
const GenericModule = lazy(() => import('./pages/GenericModule'));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin'));
const SuperAdminLogin = lazy(async () => {
  const module = await import('./pages/SuperAdmin');
  return { default: module.SuperAdminLogin };
});

function AsyncPage({ children, label = 'page' }) {
  return <ModuleErrorBoundary>
    <Suspense fallback={<div className="page-loading" role="status" aria-live="polite">Loading {label}...</div>}>
      {children}
    </Suspense>
  </ModuleErrorBoundary>;
}

function PermissionDenied({ moduleId }) {
  return <section className="panel permission-denied" role="alert">
    <h1>Access unavailable</h1>
    <p>Your role does not currently have View permission for {moduleId}.</p>
    <p>Ask a system administrator to review your role or user overrides.</p>
  </section>;
}

function ProtectedPage({ session, moduleId, children }) {
  return hasPermission(session?.username, moduleId, 'view')
    ? children
    : <PermissionDenied moduleId={moduleId} />;
}

function ModuleRoute({ companyPreferences, accessRevision }) {
  const { moduleKey } = useParams();
  return <AsyncPage key={moduleKey} label="module">
    <GenericModule companyPreferences={companyPreferences} accessRevision={accessRevision} />
  </AsyncPage>;
}

export default function App() {
  const [session, setSession] = useState(() => getSession());
  const [companyPreferences, setCompanyPreferences] = useState(() => getCompanyPreferences());
  const [accessRevision, setAccessRevision] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    ensureStartupInitialization()
      .then(initializedData => {
        if (active) setCompanyPreferences(getCompanyPreferences(initializedData));
      })
      .catch(() => {
        if (active) setCompanyPreferences(getCompanyPreferences());
      });
    const refreshPreferences = () => setCompanyPreferences(getCompanyPreferences());
    const refreshAccess = () => setAccessRevision(revision => revision + 1);
    window.addEventListener(COMPANY_PREFERENCES_EVENT, refreshPreferences);
    window.addEventListener(ACCESS_CONTROL_EVENT, refreshAccess);
    window.addEventListener('storage', refreshPreferences);
    window.addEventListener('storage', refreshAccess);
    return () => {
      active = false;
      window.removeEventListener(COMPANY_PREFERENCES_EVENT, refreshPreferences);
      window.removeEventListener(ACCESS_CONTROL_EVENT, refreshAccess);
      window.removeEventListener('storage', refreshPreferences);
      window.removeEventListener('storage', refreshAccess);
    };
  }, []);

  const handleLogin = authenticatedSession => {
    setSession(authenticatedSession);
    navigate(authenticatedSession.roleType === 'SUPER_ADMIN' ? '/super-admin/dashboard' : '/dashboard', { replace: true });
  };

  if (!session) {
    return <Routes>
      <Route path="/super-admin/login" element={<AsyncPage label="Super Admin login"><SuperAdminLogin onLogin={handleLogin} /></AsyncPage>} />
      <Route path="/super-admin" element={<Navigate to="/super-admin/login" replace />} />
      <Route path="/platform-control-portal" element={<Navigate to="/super-admin/login" replace />} />
      <Route path="/login" element={<AsyncPage label="login"><Login onLogin={handleLogin} /></AsyncPage>} />
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>;
  }

  const logout = () => {
    endSession();
    setSession(null);
  };

  if (session.roleType === 'SUPER_ADMIN') {
    return <Routes>
      <Route path="/super-admin/dashboard" element={<AsyncPage label="Super Admin"><SuperAdmin onLogout={logout} /></AsyncPage>} />
      <Route path="/super-admin/login" element={<Navigate to="/super-admin/dashboard" replace />} />
      <Route path="/super-admin" element={<Navigate to="/super-admin/dashboard" replace />} />
      <Route path="/platform-control-portal" element={<Navigate to="/super-admin/dashboard" replace />} />
      <Route path="/login" element={<Navigate to="/super-admin/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/super-admin/dashboard" replace />} />
    </Routes>;
  }

  return (
    <Routes>
      <Route element={<Layout session={session} onLogout={logout} companyPreferences={companyPreferences} accessRevision={accessRevision} />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<AsyncPage label="dashboard"><ProtectedPage session={session} moduleId="dashboard"><Dashboard /></ProtectedPage></AsyncPage>} />
        <Route path="/calendar" element={<AsyncPage label="calendar"><ProtectedPage session={session} moduleId="calendar"><CalendarPage /></ProtectedPage></AsyncPage>} />
        <Route path="/activity-log" element={<AsyncPage label="activity history"><ProtectedPage session={session} moduleId="activity-log"><ActivityLog /></ProtectedPage></AsyncPage>} />
        <Route path="/security" element={<AsyncPage label="security"><ProtectedPage session={session} moduleId="security"><Security session={session} /></ProtectedPage></AsyncPage>} />
        <Route path="/settings" element={<AsyncPage label="settings"><SystemSettings /></AsyncPage>} />
        <Route path="/settings/:section" element={<AsyncPage label="settings"><SystemSettings /></AsyncPage>} />
        <Route path="/module/:moduleKey" element={<ModuleRoute companyPreferences={companyPreferences} accessRevision={accessRevision} />} />
        <Route path="/super-admin/login" element={<Navigate to="/dashboard" replace />} />
        <Route path="/super-admin/dashboard" element={<Navigate to="/dashboard" replace />} />
        <Route path="/super-admin" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
