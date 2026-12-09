
import React, { useEffect, useState } from 'react';
import { apiRequest } from './shared/apiClient';
import { AuthProvider, useAuth } from './shared/AuthContext';
import { ApiEnvelope } from './shared/types';

import { AuthView } from './student/auth-view/AuthView';
import { SearchView } from './student/search-view/SearchView';
import { ReservationView } from './student/reservation-view/ReservationView';
import { ChargingRegisterView } from './student/charging-register-view/ChargingRegisterView';
import { NotificationView } from './student/notification-view/NotificationView';

import { MonitoringView } from './operator/monitoring-view/MonitoringView';
import { DispatchIncidentView } from './operator/dispatch-incident-view/DispatchIncidentView';
import { SmartChargingView } from './operator/smart-charging-view/SmartChargingView';
import { SimulationView } from './operator/simulation-view/SimulationView';
import { UserManagementView } from './operator/user-management-view/UserManagementView';

import {
  BellIcon,
  BoltIcon,
  LogoutIcon,
  PersonIcon,
} from './shared/UiIcons';

type Area =
  | 'search'
  | 'reservation'
  | 'parking'
  | 'charging'
  | 'overview'
  | 'dispatch'
  | 'incidents'
  | 'smart-charging'
  | 'simulation'
  | 'users';

type AuthMode = 'login' | 'register';

const studentTabs: Array<{ id: Area; title: string }> = [
  { id: 'search', title: 'Tra cứu Hub' },
  { id: 'reservation', title: 'Đặt xe' },
  { id: 'parking', title: 'Đặt chỗ đỗ' },
  { id: 'charging', title: 'Đặt lịch sạc' },
];

const operatorTabs: Array<{ id: Area; title: string }> = [
  { id: 'overview', title: 'Tổng quan' },
  { id: 'users', title: 'Quản lý tài khoản' },
  { id: 'dispatch', title: 'Điều phối' },
  { id: 'incidents', title: 'Quản lý sự cố' },
  { id: 'smart-charging', title: 'Lịch sạc thông minh' },
  { id: 'simulation', title: 'Mô phỏng' },
];

const PortalShell: React.FC = () => {
  const {
    role,
    userId,
    token,
    fullName,
    email,
    clearAuth,
  } = useAuth();

  const [area, setArea] = useState<Area>(() =>
    window.location.hash.startsWith('#monitoring/')
      ? 'overview'
      : 'search'
  );

  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authVersion, setAuthVersion] = useState(0);
  const [authNotice, setAuthNotice] = useState('');

  const [showLogout, setShowLogout] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [selectedVehicleTarget, setSelectedVehicleTarget] = useState<{ hubId?: string; vehicleId?: string } | null>(null);
  const [selectedSlotTarget, setSelectedSlotTarget] = useState<{ hubId?: string; slotId?: string } | null>(null);

  const [isMonitoringPage, setIsMonitoringPage] = useState(
    () => window.location.hash.startsWith('#monitoring/')
  );

  const isOperator = role === 'OPERATOR';
  const tabs = isOperator ? operatorTabs : studentTabs;

  // Theo dõi URL hash để điều hướng Monitoring.
  useEffect(() => {
    const handleHashChange = () => {
      const monitoringPage =
        window.location.hash.startsWith('#monitoring/');

      setIsMonitoringPage(monitoringPage);

      if (monitoringPage) {
        setArea('overview');
      }
    };

    window.addEventListener('hashchange', handleHashChange);

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  // Xác định màn hình mặc định theo role.
  // Không ghi đè nếu người dùng đang mở Monitoring bằng URL hash.
  useEffect(() => {
    if (role === 'OPERATOR') {
      if (window.location.hash.startsWith('#monitoring/')) {
        setArea('overview');
        setIsMonitoringPage(true);
      } else {
        setArea('simulation');
        setIsMonitoringPage(false);
      }
    } else if (role === 'STUDENT') {
      setArea('search');
      setIsMonitoringPage(false);
    }
  }, [role]);

  // Nhận các sự kiện điều hướng từ Student UI.
  useEffect(() => {
    const onSelectVehicle = (event: Event) => {
      const detail = (event as CustomEvent<{ hubId?: string; vehicleId?: string }>).detail;
      setSelectedVehicleTarget(detail ?? null);
      setArea('reservation');
    };
    const onSelectSlot = (event: Event) => {
      const detail = (event as CustomEvent<{ hubId?: string; slotId?: string }>).detail;
      setSelectedSlotTarget(detail ?? null);
      setArea('parking');
    };
    const onSelectPort = () => setArea('charging');

    window.addEventListener('mobility:select-vehicle', onSelectVehicle);
    window.addEventListener('mobility:select-slot', onSelectSlot);
    window.addEventListener('mobility:select-port', onSelectPort);

    return () => {
      window.removeEventListener('mobility:select-vehicle', onSelectVehicle);
      window.removeEventListener('mobility:select-slot', onSelectSlot);
      window.removeEventListener('mobility:select-port', onSelectPort);
    };
  }, []);

  // Hiển thị màn hình đăng nhập / đăng ký.
  const showAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    setAuthNotice('');
    setAuthVersion((version) => version + 1);
    setAccountOpen(false);
  };

  // Quay về Operator Dashboard.
  const openOperatorDashboard = () => {
    window.location.hash = '';
    setIsMonitoringPage(false);
    setArea('simulation');
    setAccountOpen(false);
  };

  // Điều hướng đến Monitoring Overview.
  const openMonitoringOverview = () => {
    setArea('overview');
    window.location.hash = '#monitoring/overview';
  };

  // Điều hướng đến Monitoring Alerts.
  const openMonitoringAlerts = () => {
    setArea('overview');
    window.location.hash = '#monitoring/alerts';
  };

  // Đăng xuất.
  const logout = async () => {
    setLogoutBusy(true);

    try {
      const response = await apiRequest<ApiEnvelope>(
        '/auth/logout',
        { method: 'POST' },
        token
      );

      setAuthNotice(response.message || '');
    } catch {
      // Vẫn xóa session cục bộ nếu mất kết nối.
      setAuthNotice('');
    } finally {
      clearAuth();
      window.location.hash = '';

      setIsMonitoringPage(false);
      setArea('search');

      setShowLogout(false);
      setAccountOpen(false);
      setLogoutBusy(false);
    }
  };

  const displayName =
    fullName ||
    (role === 'OPERATOR'
      ? 'Người vận hành'
      : 'Sinh viên VNU-HCM');

  const roleLabel =
    role === 'OPERATOR'
      ? 'Điều phối viên'
      : 'Sinh viên';

  // Xác nhận đăng xuất.
  const openLogoutConfirmation = () => {
    setAccountOpen(false);
    setShowLogout(true);
  };

  return (
    <div className="mobility-app">

      {/* ================= HEADER ================= */}

      {isMonitoringPage ? (

        // Header riêng cho Monitoring.
        <header className="operator-monitoring-header">
          <div className="operator-monitoring-header-inner">

            <div className="operator-monitoring-brand">
              <span className="operator-monitoring-logo">
                <BoltIcon />
              </span>

              <strong>Smart E-Mobility Hub</strong>

              <span className="operator-monitoring-brand-divider">
                |
              </span>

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

              <button onClick={() => {
                window.location.hash = '';
                setIsMonitoringPage(false);
                setArea('dispatch');
              }}>
                Điều phối
              </button>

              <button onClick={() => {
                window.location.hash = '';
                setIsMonitoringPage(false);
                setArea('incidents');
              }}>
                Quản lí sự cố
              </button>

              <button onClick={() => {
                window.location.hash = '';
                setIsMonitoringPage(false);
                setArea('smart-charging');
              }}>
                Lịch sạc thông minh
              </button>

              <button onClick={() => {
                window.location.hash = '';
                setIsMonitoringPage(false);
                setArea('simulation');
              }}>
                Mô phỏng
              </button>
            </nav>

            <div className="operator-monitoring-user">

              <button
                className="operator-monitoring-notifications"
                aria-label="Mở danh sách cảnh báo"
                onClick={openMonitoringAlerts}
              >
                <BellIcon />
                <i aria-hidden="true" />
              </button>

              <button
                className="operator-monitoring-account"
                aria-label={`${displayName}, ${roleLabel}`}
                onClick={() => setAccountOpen((open) => !open)}
              >
                <span>
                  <strong>{displayName}</strong>
                  <small>{roleLabel}</small>
                </span>
              </button>

              <button
                className="operator-monitoring-avatar"
                aria-label="Đăng xuất"
                title="Đăng xuất"
                onClick={openLogoutConfirmation}
              >
                <PersonIcon />
              </button>

            </div>
          </div>
        </header>

      ) : (

        // Header chính của Student / Operator.
        <header className="mobility-header">

          <a
            href="#"
            className="mobility-brand"
            aria-label="Smart E-Mobility Hub trang chủ"
            onClick={(event) => {
              event.preventDefault();

              if (role) {
                if (window.location.hash) {
                  window.location.hash = '';
                  setIsMonitoringPage(false);
                }

                setArea(isOperator ? 'simulation' : 'search');
              } else {
                showAuth('login');
              }
            }}
          >
            <span className="brand-bolt">
              <BoltIcon />
            </span>

            <span className="brand-name">
              Smart E-Mobility Hub
            </span>

            <i />

            <span className="campus-name">
              ĐHQG-HCM
            </span>
          </a>

          {role ? (
            <>
              <nav
                className={`mobility-nav ${isOperator ? 'operator-nav' : ''}`}
                aria-label="Điều hướng chính"
              >
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    className={area === tab.id ? 'active' : ''}
                    onClick={() => setArea(tab.id)}
                  >
                    {tab.title}
                  </button>
                ))}
              </nav>

              {isOperator && (
                <button
                  className="notification-button"
                  aria-label="Mở danh sách cảnh báo"
                  onClick={openMonitoringAlerts}
                >
                  <BellIcon />
                  <i />
                </button>
              )}

              <div className="signed-in-identity">
                <strong>{displayName}</strong>
                <small>{roleLabel}</small>
              </div>

              <div className="user-menu-anchor">

                <button
                  className="header-user"
                  aria-label="Mở menu tài khoản"
                  aria-expanded={accountOpen}
                  onClick={() => setAccountOpen((open) => !open)}
                >
                  <PersonIcon />
                </button>

                {accountOpen && (
                  <div className="header-account-menu">
                    <strong>{displayName}</strong>

                    <small>
                      {email || userId || 'Tài khoản Smart E-Mobility Hub'}
                    </small>

                    <button onClick={openLogoutConfirmation}>
                      Đăng xuất
                    </button>
                  </div>
                )}

              </div>
            </>
          ) : (
            <div className="guest-header-actions">

              <button onClick={() => showAuth('login')}>
                Đăng nhập
              </button>

              <button
                className="guest-register"
                onClick={() => showAuth('register')}
              >
                Đăng ký
              </button>

              <span className="header-user guest-user">
                <PersonIcon />
              </span>

            </div>
          )}

        </header>
      )}

      {/* ================= MAIN CONTENT ================= */}

      <main
        className={`page-content ${
          role ? 'signed-in-content' : 'guest-content'
        } ${
          isMonitoringPage ? 'monitoring-app-main' : ''
        }`}
      >

        {/* Guest / Authentication */}
        {!role ? (

          <AuthView
            key={`${authMode}-${authVersion}`}
            initialMode={authMode}
            initialNotice={authNotice}
          />

        ) : showLogout ? (

          // Logout confirmation.
          <section
            className="logout-card"
            aria-labelledby="logout-title"
          >
            <div className="logout-icon">
              <LogoutIcon />
            </div>

            <h1 id="logout-title">
              Đăng xuất khỏi hệ thống
            </h1>

            <p>
              Bạn có chắc chắn muốn kết thúc phiên đăng nhập
              trên hệ thống Smart E-Mobility Hub không?
            </p>

            <div className="logout-profile">
              <span className="logout-avatar">
                <PersonIcon />
              </span>

              <span>
                <strong>{displayName}</strong>
                <small>{email || userId}</small>
              </span>

              <b>{roleLabel}</b>
            </div>

            <div className="logout-actions">

              <button
                disabled={logoutBusy}
                onClick={() => setShowLogout(false)}
              >
                Hủy bỏ
              </button>

              <button
                className="confirm-logout"
                disabled={logoutBusy}
                onClick={() => void logout()}
              >
                {logoutBusy ? (
                  'Đang đăng xuất…'
                ) : (
                  <>
                    <LogoutIcon />
                    Đăng xuất
                  </>
                )}
              </button>

            </div>
          </section>

        ) : isMonitoringPage ? (

          // Monitoring Overview / Alerts.
          <MonitoringView />

        ) : isOperator ? (

          // ================= OPERATOR =================

          <>
            {area === 'overview' && (
              <div className="operator-content">
                <MonitoringView />
              </div>
            )}

            {area === 'users' && (
              <UserManagementView />
            )}

            {area === 'dispatch' && (
              <div className="operator-content">
                <DispatchIncidentView mode="dispatch" />
              </div>
            )}

            {area === 'incidents' && (
              <div className="operator-content">
                <DispatchIncidentView mode="incidents" />
              </div>
            )}

            {area === 'smart-charging' && (
              <div className="operator-content">
                <SmartChargingView />
              </div>
            )}

            {area === 'simulation' && (
              <SimulationView />
            )}
          </>

        ) : (

          // ================= STUDENT =================

          <>
            {area === 'search' && (
              <div className="student-content">
                <h1>Tra cứu Hub</h1>
                <SearchView />
              </div>
            )}

            {area === 'reservation' && (
              <div className="student-content">
                <ReservationView
                  mode="vehicle"
                  preselectedHubId={selectedVehicleTarget?.hubId}
                  preselectedVehicleId={selectedVehicleTarget?.vehicleId}
                  onGoHome={() => setArea('search')}
                />
              </div>
            )}

            {area === 'parking' && (
              <div className="student-content">
                <ReservationView
                  mode="parking"
                  preselectedHubId={selectedSlotTarget?.hubId}
                  preselectedSlotId={selectedSlotTarget?.slotId}
                  onGoHome={() => setArea('search')}
                />
              </div>
            )}

            {area === 'charging' && (
              <div className="student-content">
                <h1>Đặt lịch sạc</h1>
                <ChargingRegisterView />
              </div>
            )}

            <div className="student-notifications">
              <NotificationView />
            </div>
          </>

        )}

      </main>

      {/* ================= FOOTER ================= */}

      {isMonitoringPage ? (
        <footer className="operator-monitoring-footer">
          © 2026 Smart E-Mobility Hub — Đại học Quốc gia TP.HCM.
        </footer>
      ) : (
        <footer className="mobility-footer">
          <span>
            © 2026 Smart E-Mobility Hub - Đại học Quốc gia TP.HCM.
          </span>

          <span>
            Di chuyển xanh, kết nối thông minh.
          </span>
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