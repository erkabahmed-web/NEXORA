import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import Layout from './layouts/Layout';
import ModuleErrorBoundary from './components/ModuleErrorBoundary';
import {
  ACCESS_CONTROL_EVENT, COMPANY_PREFERENCES_EVENT, endSession, getCompanyPreferences, getSession,
  hasPermission, initializeData
} from './services/storage';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const ActivityLog = lazy(() => import('./pages/ActivityLog'));
const Security = lazy(() => import('./pages/Security'));
const SystemSettings = lazy(() => import('./pages/SystemSettings'));
const GenericModule = lazy(() => import('./pages/GenericModule'));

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
    const initializedData = initializeData();
    setCompanyPreferences(getCompanyPreferences(initializedData));
    const refreshPreferences = () => setCompanyPreferences(getCompanyPreferences());
    const refreshAccess = () => setAccessRevision(revision => revision + 1);
    window.addEventListener(COMPANY_PREFERENCES_EVENT, refreshPreferences);
    window.addEventListener(ACCESS_CONTROL_EVENT, refreshAccess);
    window.addEventListener('storage', refreshPreferences);
    window.addEventListener('storage', refreshAccess);
    return () => {
      window.removeEventListener(COMPANY_PREFERENCES_EVENT, refreshPreferences);
      window.removeEventListener(ACCESS_CONTROL_EVENT, refreshAccess);
      window.removeEventListener('storage', refreshPreferences);
      window.removeEventListener('storage', refreshAccess);
    };
  }, []);

  const handleLogin = authenticatedSession => {
    setSession(authenticatedSession);
    navigate('/dashboard', { replace: true });
  };

  if (!session) {
    return <Routes><Route path="*" element={<AsyncPage label="login"><Login onLogin={handleLogin} /></AsyncPage>} /></Routes>;
  }

  const logout = () => {
    endSession();
    setSession(null);
  };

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
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
