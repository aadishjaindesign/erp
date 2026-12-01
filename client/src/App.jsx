import React, { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './routes/ProtectedRoute';
import ProtectedLayout from './components/ProtectedLayout';
import { ROUTES } from './constants/Routes';
import { PERMISSIONS } from './constants/Permissions';

// Pages are code-split: each one downloads only when first needed, so the portal opens fast.
// After the first screen is shown, the rest are prefetched in the background (see below),
// which keeps later page switches instant.
const pageLoaders = {
  Login: () => import('./pages/Login/Login'),
  Dashboard: () => import('./pages/Dashboard/Dashboard'),
  Modules: () => import('./pages/Modules/Modules'),
  Settings: () => import('./pages/Settings/Settings'),
  Attendance: () => import('./Modules/Attendance/pages/Attendance'),
  FeesManagement: () => import('./Modules/FeesManagement/pages/FeesManagement'),
  LeadDashboard: () => import('./Modules/LeadManagement/pages/LeadDashboard'),
  CertificateManagement: () => import('./Modules/CertificateManagement/pages/CertificateManagement'),
  VerifyCertificate: () => import('./pages/CertificateVerification/VerifyCertificate'),
  Unauthorized: () => import('./pages/Unauthorized'),
  Notifications: () => import('./pages/Notifications/Notifications'),
  // Employee Attendance Standalone Pages
  EmployeeSplash: () => import('./pages/EmployeeAttendance/EmployeeSplash'),
  EmployeeLogin: () => import('./pages/EmployeeAttendance/EmployeeLogin'),
  EmployeeRegister: () => import('./pages/EmployeeAttendance/EmployeeRegister'),
  EmployeeDashboard: () => import('./pages/EmployeeAttendance/EmployeeDashboard'),
};

// After a new deploy, an already-open tab may ask for page files that no longer exist.
// In that case reload once to pick up the new version instead of showing an error.
const CHUNK_RELOAD_KEY = 'erp_chunk_reload';
const lazyPage = (loader) => lazy(() =>
  loader()
    .then((mod) => {
      try { sessionStorage.removeItem(CHUNK_RELOAD_KEY); } catch { /* ignore */ }
      return mod;
    })
    .catch((err) => {
      let alreadyReloaded = false;
      try { alreadyReloaded = sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1'; } catch { /* ignore */ }
      if (!alreadyReloaded) {
        try { sessionStorage.setItem(CHUNK_RELOAD_KEY, '1'); } catch { /* ignore */ }
        window.location.reload();
        return new Promise(() => {}); // keep showing the loader until reload
      }
      throw err;
    })
);

const Login = lazyPage(pageLoaders.Login);
const Dashboard = lazyPage(pageLoaders.Dashboard);
const Modules = lazyPage(pageLoaders.Modules);
const Settings = lazyPage(pageLoaders.Settings);
const Attendance = lazyPage(pageLoaders.Attendance);
const FeesManagement = lazyPage(pageLoaders.FeesManagement);
const LeadDashboard = lazyPage(pageLoaders.LeadDashboard);
const CertificateManagement = lazyPage(pageLoaders.CertificateManagement);
const VerifyCertificate = lazyPage(pageLoaders.VerifyCertificate);
const Unauthorized = lazyPage(pageLoaders.Unauthorized);
const Notifications = lazyPage(pageLoaders.Notifications);
const EmployeeSplash = lazyPage(pageLoaders.EmployeeSplash);
const EmployeeLogin = lazyPage(pageLoaders.EmployeeLogin);
const EmployeeRegister = lazyPage(pageLoaders.EmployeeRegister);
const EmployeeDashboard = lazyPage(pageLoaders.EmployeeDashboard);

// Admin portal pages to warm up in the background (employee app pages are skipped)
const ADMIN_PREFETCH = [
  'Dashboard', 'Modules', 'Attendance', 'FeesManagement', 'LeadDashboard',
  'CertificateManagement', 'Notifications', 'Settings',
];

const PageFallback = () => (
  <div className="min-h-screen w-full bg-white flex items-center justify-center">
    <div className="w-9 h-9 border-4 border-[#E31C1C] border-t-transparent rounded-full animate-spin" />
  </div>
);

import NotificationWatcher from './components/NotificationWatcher';

function App() {
  // Prefetch admin pages once the first screen has rendered and the browser is idle
  useEffect(() => {
    if (window.location.pathname.startsWith(ROUTES.EMPLOYEE_SPLASH)) return undefined;
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 1500));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const handle = idle(() => {
      ADMIN_PREFETCH.forEach((name) => pageLoaders[name]().catch(() => {}));
    });
    return () => cancel(handle);
  }, []);

  return (
    <>
    <NotificationWatcher />
    <Suspense fallback={<PageFallback />}>
    <Routes>
      {/* Public Routes */}
      <Route path={ROUTES.LOGIN} element={<Login />} />
      <Route path={ROUTES.VERIFY_CERTIFICATE} element={<VerifyCertificate />} />

      {/* Employee Attendance Standalone Routes */}
      <Route path={ROUTES.EMPLOYEE_SPLASH} element={<EmployeeSplash />} />
      <Route path="/employee/" element={<EmployeeSplash />} />
      <Route path={ROUTES.EMPLOYEE_LOGIN} element={<EmployeeLogin />} />
      <Route path="/employee/login/" element={<EmployeeLogin />} />
      <Route path={ROUTES.EMPLOYEE_REGISTER} element={<EmployeeRegister />} />
      <Route path="/employee/register/" element={<EmployeeRegister />} />
      <Route path={ROUTES.EMPLOYEE_DASHBOARD} element={<EmployeeDashboard />} />
      <Route path="/employee/dashboard/" element={<EmployeeDashboard />} />

      {/* Core Navigation Routes */}
      <Route
        path={ROUTES.DASHBOARD}
        element={
          <ProtectedRoute>
            <ProtectedLayout>
              <Dashboard />
            </ProtectedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.MODULES}
        element={
          <ProtectedRoute>
            <ProtectedLayout>
              <Modules />
            </ProtectedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.SETTINGS}
        element={
          <ProtectedRoute>
            <ProtectedLayout>
              <Settings />
            </ProtectedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.NOTIFICATIONS}
        element={
          <ProtectedRoute>
            <ProtectedLayout>
              <Notifications />
            </ProtectedLayout>
          </ProtectedRoute>
        }
      />

      {/* Module Routes — permission-gated */}
      <Route
        path={ROUTES.ATTENDANCE}
        element={
          <ProtectedRoute requiredPermission={PERMISSIONS.ACCESS_ATTENDANCE}>
            <ProtectedLayout>
              <Attendance />
            </ProtectedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path={ROUTES.FEES_MANAGEMENT}
        element={
          <ProtectedRoute requiredPermission={PERMISSIONS.ACCESS_FEES}>
            <ProtectedLayout>
              <FeesManagement />
            </ProtectedLayout>
          </ProtectedRoute>
        }
      />
      {/* Short route alias for fees */}
      <Route path="/fees" element={<Navigate to={ROUTES.FEES_MANAGEMENT} replace />} />

      <Route
        path={ROUTES.LEAD_MANAGEMENT}
        element={
          <ProtectedRoute requiredPermission={PERMISSIONS.ACCESS_LEADS}>
            <ProtectedLayout>
              <LeadDashboard />
            </ProtectedLayout>
          </ProtectedRoute>
        }
      />
      {/* Short route alias for leads */}
      <Route path="/leads" element={<Navigate to={ROUTES.LEAD_MANAGEMENT} replace />} />

      <Route
        path={ROUTES.CERTIFICATE_MANAGEMENT}
        element={
          <ProtectedRoute requiredPermission={PERMISSIONS.ACCESS_CERTIFICATES}>
            <ProtectedLayout>
              <CertificateManagement />
            </ProtectedLayout>
          </ProtectedRoute>
        }
      />
      {/* Short route alias for certificates */}
      <Route path="/certificates" element={<Navigate to={ROUTES.CERTIFICATE_MANAGEMENT} replace />} />

      <Route
        path={ROUTES.UNAUTHORIZED}
        element={
          <ProtectedRoute>
            <ProtectedLayout>
              <Unauthorized />
            </ProtectedLayout>
          </ProtectedRoute>
        }
      />

      {/* Default Redirections */}
      <Route path="/" element={<Navigate to={ROUTES.DASHBOARD} replace />} />
      <Route path="*" element={<Navigate to={ROUTES.DASHBOARD} replace />} />
    </Routes>
    </Suspense>
    </>
  );
}

export default App;
