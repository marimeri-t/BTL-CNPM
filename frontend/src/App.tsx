
import React, { useEffect, useState } from 'react';
import { Bell, Bolt, UserRound } from 'lucide-react';

import { AuthProvider, useAuth } from './shared/AuthContext';
import { AuthView } from './student/auth-view/AuthView';
import { SearchView } from './student/search-view/SearchView';
import { ReservationView } from './student/reservation-view/ReservationView';
import { ChargingRegisterView } from './student/charging-register-view/ChargingRegisterView';
import { NotificationView } from './student/notification-view/NotificationView';

// Kiểm tra lại đường dẫn các component này theo cấu trúc project thực tế.
import { MonitoringView } from './operator/monitoring-view/MonitoringView';
import { DispatchIncidentView } from './operator/dispatch-view/DispatchIncidentView';
import { SmartChargingView } from './operator/charging-view/SmartChargingView';
import { SimulationView } from './operator/simulation-view/SimulationView';

type StudentTab =
  | 'SEARCH'
  | 'VEHICLE_BOOKING'
  | 'PARKING_BOOKING'
  | 'CHARGING_BOOKING';

const MainShell: React.FC = () => {
  const { role, token, clearAuth } = useAuth();

  const [portal, setPortal] = useState<'STUDENT' | 'OPERATOR'>('STUDENT');
  const [activeTab, setActiveTab] = useState<StudentTab>('SEARCH');

  const [isMonitoringPage, setIsMonitoringPage] = useState(
    () => window.location.hash.startsWith('#monitoring/')
  );

  // Theo dõi điều hướng Monitoring bằng URL hash.
  useEffect(() => {
    const handleHashChange = () => {
      const monitoringPage =
        window.location.hash.startsWith('#monitoring/');

      setIsMonitoringPage(monitoringPage);

      if (monitoringPage) {
        setPortal('OPERATOR');
      }
    };

    window.addEventListener('hashchange', handleHashChange);

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  // Tự động chuyển Operator sang Operator Dashboard.
  useEffect(() => {
    if (role !== 'OPERATOR') return;

    setPortal('OPERATOR');
    setIsMonitoringPage(false);

    if (window.location.hash.startsWith('#monitoring/')) {
      window.location.hash = '';
    }
  }, [role]);

  // Nhận sự kiện điều hướng từ các màn hình Student.
  useEffect(() => {
    const onSelectVehicle = () => setActiveTab('VEHICLE_BOOKING');
    const onSelectSlot = () => setActiveTab('PARKING_BOOKING');
    const onSelectPort = () => setActiveTab('CHARGING_BOOKING');

    window.addEventListener('mobility:select-vehicle', onSelectVehicle);
    window.addEventListener('mobility:select-slot', onSelectSlot);
    window.addEventListener('mobility:select-port', onSelectPort);

    return () => {
      window.removeEventListener('mobility:select-vehicle', onSelectVehicle);
      window.removeEventListener('mobility:select-slot', onSelectSlot);
      window.removeEventListener('mobility:select-port', onSelectPort);
    };
  }, []);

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

  const logout = () => {
    clearAuth();
    window.location.hash = '';
    setIsMonitoringPage(false);
    setPortal('STUDENT');
    setActiveTab('SEARCH');
  };

  // Màn hình đăng nhập / đăng ký.
  if (!token) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col justify-between">
        <header className="bg-white border-b border-slate-200/90">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#0052CC] text-white flex items-center justify-center font-bold">
                ⚡
              </div>

              <div className="flex items-center gap-2 text-sm font-extrabold">
                <span className="text-slate-900">Smart E-Mobility Hub</span>
                <span className="text-slate-300">|</span>
                <span className="text-[#0052CC]">ĐHQG-HCM</span>
              </div>
            </div>

            <span className="text-xs font-semibold text-[#0052CC]">
              Cổng xác thực tài khoản
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-slate-200/90 rounded-2xl p-6 shadow-sm">
            <AuthView />
          </div>
        </main>

        <footer className="bg-white border-t border-slate-200/70 px-6 py-3 text-center text-[11px] text-slate-400">
          © 2026 Smart E-Mobility Hub — Đại học Quốc gia TP.HCM.
        </footer>
      </div>
    );
  }

  return (
    <div
      className={
        isMonitoringPage
          ? 'monitoring-shell min-h-screen bg-[#f8f7ff] text-slate-900'
          : 'min-h-screen bg-slate-100 text-slate-900 p-6'
      }
    >
      {/* Monitoring Header */}
      {isMonitoringPage ? (
        <header className="operator-monitoring-header">
          <div className="operator-monitoring-header-inner">
            <div className="operator-monitoring-brand">
              <span className="operator-monitoring-logo">
                <Bolt size={20} fill="currentColor" />
              </span>

              <strong>Smart E-Mobility Hub</strong>

              <span className="operator-monitoring-brand-divider">|</span>

              <strong className="operator-monitoring-brand-school">
                ĐHQG-HCM
              </strong>
            </div>

            <nav
              className="operator-monitoring-nav"
              aria-label="Điều hướng Monitoring"
            >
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
                <span>
                  <strong>Nguyễn Văn A</strong>
                  <small>Điều phối viên</small>
                </span>
              </button>

              <button
                className="operator-monitoring-avatar"
                aria-label="Đăng xuất"
                title="Đăng xuất"
                onClick={logout}
              >
                <UserRound size={18} />
              </button>
            </div>
          </div>
        </header>
      ) : (
        /* Normal Header */
        <header className="max-w-5xl mx-auto flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">
              Smart E-Mobility Hub — VNU-HCM
            </h1>

            <p className="text-sm text-slate-600">
              Role: {role ?? 'Guest'}
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => {
                window.location.hash = '';
                setIsMonitoringPage(false);
                setPortal('STUDENT');
              }}
              className={`px-3 py-1.5 rounded ${
                portal === 'STUDENT'
                  ? 'bg-blue-600 text-white'
                  : 'bg-white border'
              }`}
            >
              Student UI
            </button>

            <button
              onClick={openOperatorDashboard}
              className={`px-3 py-1.5 rounded ${
                portal === 'OPERATOR'
                  ? 'bg-slate-800 text-white'
                  : 'bg-white border'
              }`}
            >
              Operator Dashboard
            </button>

            {role && (
              <button
                onClick={logout}
                className="px-3 py-1.5 rounded bg-red-100 text-red-700"
              >
                Logout
              </button>
            )}
          </div>
        </header>
      )}

      {/* Main Content */}
      <main
        className={
          isMonitoringPage
            ? 'monitoring-app-main'
            : 'max-w-5xl mx-auto space-y-4'
        }
      >
        {isMonitoringPage ? (
          <MonitoringView />
        ) : portal === 'STUDENT' ? (
          <>
            {activeTab === 'SEARCH' && (
              <>
                <SearchView />
                <ReservationView />
              </>
            )}

            {activeTab === 'VEHICLE_BOOKING' && (
              <ReservationView />
            )}

            {activeTab === 'PARKING_BOOKING' && (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">
                    Đặt chỗ đỗ cá nhân (UC09 — Thành viên phụ trách)
                  </h2>

                  <button
                    type="button"
                    onClick={() => setActiveTab('SEARCH')}
                    className="text-xs text-[#0052CC] font-semibold"
                  >
                    ← Quay lại Tra cứu Hub
                  </button>
                </div>

                <ReservationView />
              </div>
            )}

            {activeTab === 'CHARGING_BOOKING' && (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">
                    Đăng ký lịch sạc pin (UC10 — Thành viên phụ trách)
                  </h2>

                  <button
                    type="button"
                    onClick={() => setActiveTab('SEARCH')}
                    className="text-xs text-[#0052CC] font-semibold"
                  >
                    ← Quay lại Tra cứu Hub
                  </button>
                </div>

                <ChargingRegisterView />
                <NotificationView />
              </div>
            )}
          </>
        ) : (
          /* Operator Dashboard */
          <>
            <section className="rounded-lg border bg-white p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-slate-500">
                  Module 5 · Hub Monitoring
                </p>

                <h2 className="text-lg font-semibold">
                  Giám sát mạng lưới Hub
                </h2>

                <p className="text-sm text-slate-600">
                  Xem tổng quan, trạng thái Hub và danh sách cảnh báo.
                </p>
              </div>

              <button
                onClick={openMonitoringOverview}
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
      <MainShell />
    </AuthProvider>
  );
}
