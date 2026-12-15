import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { settingsApi } from './services/api';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import ConfirmationPage from './pages/ConfirmationPage';
import LiveQueuePage from './pages/LiveQueuePage';
import PatientTrackingPage from './pages/PatientTrackingPage';
import ProtectedRoute from './admin/ProtectedRoute';
import AdminLoginPage from './admin/AdminLoginPage';
import AdminLayout from './admin/AdminLayout';
import AdminDashboardPage from './admin/AdminDashboardPage';
import AdminSettingsPage from './admin/AdminSettingsPage';
import AdminReportsPage from './admin/AdminReportsPage';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

function PublicShell({ settings, children }) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar settings={settings} />
      <main style={{ flex: 1 }}>{children}</main>
      <Footer settings={settings} />
    </div>
  );
}

export default function App() {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    settingsApi
      .getPublic()
      .then((res) => setSettings(res.data))
      .catch(() => {});

    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    socket.on('settings:updated', (updated) => {
      if (updated) setSettings(updated);
    });
    return () => socket.disconnect();
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        {/* Patient Routes */}
        <Route
          path="/"
          element={
            <PublicShell settings={settings}>
              <HomePage settings={settings} />
            </PublicShell>
          }
        />
        <Route
          path="/confirmation/:id"
          element={
            <PublicShell settings={settings}>
              <ConfirmationPage settings={settings} />
            </PublicShell>
          }
        />
        <Route
          path="/queue"
          element={
            <PublicShell settings={settings}>
              <LiveQueuePage settings={settings} />
            </PublicShell>
          }
        />
        <Route
          path="/track"
          element={
            <PublicShell settings={settings}>
              <PatientTrackingPage />
            </PublicShell>
          }
        />
        <Route
          path="/track/:bookingRef"
          element={
            <PublicShell settings={settings}>
              <PatientTrackingPage />
            </PublicShell>
          }
        />

        {/* Admin Routes */}
        <Route path="/admin/login" element={<AdminLoginPage settings={settings} />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <Navigate to="/admin/dashboard" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute>
              <AdminLayout settings={settings}>
                <AdminDashboardPage />
              </AdminLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <ProtectedRoute>
              <AdminLayout settings={settings}>
                <AdminSettingsPage onSettingsSaved={setSettings} />
              </AdminLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <ProtectedRoute>
              <AdminLayout settings={settings}>
                <AdminReportsPage />
              </AdminLayout>
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
