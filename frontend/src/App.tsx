import React, { useEffect, useState } from 'react';
import { Bell, Bolt, UserRound } from 'lucide-react';
import { AuthProvider, useAuth } from './shared/AuthContext';
import { AuthView } from './student/auth-view/AuthView';
import { SearchView } from './student/search-view/SearchView';
import { ReservationView } from './student/reservation-view/ReservationView';
import { ChargingRegisterView } from './student/charging-register-view/ChargingRegisterView';
import { NotificationView } from './student/notification-view/NotificationView';
import { MonitoringView } from './operator/monitoring-view/MonitoringView';
import { DispatchIncidentView } from './operator/dispatch-incident-view/DispatchIncidentView';
import { SmartChargingView } from './operator/smart-charging-view/SmartChargingView';
import { SimulationView } from './operator/simulation-view/SimulationView';

const PortalShell: React.FC = () => {
  const { role, clearAuth } = useAuth();
  const [portal, setPortal] = useState<'STUDENT' | 'OPERATOR'>('STUDENT');
  const [isMonitoringPage, setIsMonitoringPage] = useState(false);

  useEffect(() => {
    const handleHashChange = () => {
      const monitoringPage = window.location.hash.startsWith('#monitoring/');
      setIsMonitoringPage(monitoringPage);
      if (monitoringPage) setPortal('OPERATOR');
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (role !== 'OPERATOR') return;
    setPortal('OPERATOR');
    setIsMonitoringPage(false);
    if (window.location.hash.startsWith('#monitoring/')) window.location.hash = '';
  }, [role]);

  const openOperatorDashboard = () => {
    window.location.hash = '';
    setIsMonitoringPage(false);
    setPortal('OPERATOR');
  };

  const openMonitoringOverview = () => {
    window.location.hash = '#monitoring/overview';
  };

  const openMonitoringAlerts = () => {
    window.location.hash = '#monitoring/alerts';
  };

  return (
    <div className={isMonitoringPage
      ? 'monitoring-shell min-h-screen bg-[#f8f7ff] text-slate-900'
      : 'min-h-screen bg-slate-100 text-slate-900 p-6'}
    >
      {isMonitoringPage ? (
        <header className="operator-monitoring-header">
          <div className="operator-monitoring-header-inner">
            <div className="operator-monitoring-brand">
              <span className="operator-monitoring-logo"><Bolt size={20} fill="currentColor" /></span>
              <strong>Smart E-Mobility Hub</strong>
              <span className="operator-monitoring-brand-divider">|</span>
              <strong className="operator-monitoring-brand-school">ĐHQG-HCM</strong>
            </div>
            <nav className="operator-monitoring-nav" aria-label="Điều hướng Monitoring">
              <button
                className="is-active"
                aria-current="page"
                onClick={openMonitoringOverview}
              >
                Tổng quan
              </button>
              <button onClick={openOperatorDashboard}>Điều phối</button>
              <button onClick={openOperatorDashboard}>Quản lí sự cố</button>
              <button onClick={openOperatorDashboard}>Lịch sạc thông minh</button>
              <button onClick={openOperatorDashboard}>Mô phỏng</button>
            </nav>
            <div className="operator-monitoring-user">
              <button
                className="operator-monitoring-notifications"
                aria-label="Mở danh sách cảnh báo"
                onClick={openMonitoringAlerts}
              >
                <Bell size={18} />
                <i aria-hidden="true" />
              </button>
              <button
                className="operator-monitoring-account"
                aria-label="Nguyễn Văn A, Điều phối viên"
                title="Nguyễn Văn A · Điều phối viên"
              >
                <span><strong>Nguyễn Văn A</strong><small>Điều phối viên</small></span>
              </button>
              <button
                className="operator-monitoring-avatar"
                aria-label="Đăng xuất"
                title="Đăng xuất"
                onClick={() => {
                  clearAuth();
                  window.location.hash = '';
                  setIsMonitoringPage(false);
                  setPortal('STUDENT');
                }}
              >
                <UserRound size={18} />
              </button>
            </div>
          </div>
        </header>
      ) : (
        <header className="max-w-5xl mx-auto flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Smart E-Mobility Hub — VNU-HCM</h1>
            <p className="text-sm text-slate-600">Role: {role ?? 'Guest'}</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                window.location.hash = '';
                setIsMonitoringPage(false);
                setPortal('STUDENT');
              }}
              className={`px-3 py-1.5 rounded ${portal === 'STUDENT' ? 'bg-blue-600 text-white' : 'bg-white border'}`}
            >
              Student UI
            </button>
            <button
              onClick={openOperatorDashboard}
              className={`px-3 py-1.5 rounded ${portal === 'OPERATOR' ? 'bg-slate-800 text-white' : 'bg-white border'}`}
            >
              Operator Dashboard
            </button>
            {role && (
              <button
                onClick={() => {
                  clearAuth();
                  window.location.hash = '';
                  setIsMonitoringPage(false);
                  setPortal('STUDENT');
                }}
                className="px-3 py-1.5 rounded bg-red-100 text-red-700"
              >
                Logout
              </button>
            )}
          </div>
        </header>
      )}

      <main className={isMonitoringPage ? 'monitoring-app-main' : 'max-w-5xl mx-auto space-y-4'}>
        {!role && !isMonitoringPage && <AuthView />}
        {isMonitoringPage ? (
          <MonitoringView />
        ) : portal === 'STUDENT' ? (
          <>
            <SearchView />
            <ReservationView />
            <ChargingRegisterView />
            <NotificationView />
          </>
        ) : (
          <>
            <section className="rounded-lg border bg-white p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-slate-500">Module 5 · Hub Monitoring</p>
                <h2 className="text-lg font-semibold">Giám sát mạng lưới Hub</h2>
                <p className="text-sm text-slate-600">Xem tổng quan, trạng thái Hub và danh sách cảnh báo.</p>
              </div>
              <button
                onClick={() => {
                  window.location.hash = '#monitoring/overview';
                }}
                className="px-3 py-2 rounded bg-slate-800 text-white whitespace-nowrap"
              >
                Mở Monitoring
              </button>
            </section>
            <DispatchIncidentView />
            <SmartChargingView />
            <SimulationView />
          </>
        )}
      </main>
      {isMonitoringPage && (
        <footer className="operator-monitoring-footer">
          © 2026 Smart E-Mobility Hub — Đại học Quốc gia TP.HCM.
        </footer>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <PortalShell />
    </AuthProvider>
  );
}
