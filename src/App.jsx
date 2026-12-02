import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Login from './pages/Login';
import Layout from './layouts/Layout';
import Dashboard from './pages/Dashboard';
import CalendarPage from './pages/CalendarPage';
import ActivityLog from './pages/ActivityLog';
import Security from './pages/Security';
import GenericModule from './pages/GenericModule';
import { initializeData, getSession, endSession } from './services/storage';

const localDemoSession = {
  username: 'SYSTEM ADMIN',
  employeeName: 'System Administrator',
  role: 'System Administrator',
  photo: ''
};

export default function App() {
  const [session, setSession] = useState(() => getSession() || (__VERCEL_DEPLOYMENT__ ? null : localDemoSession));

  useEffect(() => {
    initializeData();
  }, []);

  if (__VERCEL_DEPLOYMENT__ && !session) {
    return <Routes><Route path="*" element={<Login onLogin={setSession} />} /></Routes>;
  }

  const logout = () => {
    endSession();
    setSession(__VERCEL_DEPLOYMENT__ ? null : localDemoSession);
  };

  return (
    <Routes>
      <Route element={<Layout session={session} onLogout={logout} />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/activity-log" element={<ActivityLog />} />
        <Route path="/security" element={<Security session={session} />} />
        <Route path="/module/:moduleKey" element={<GenericModule />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
