import React, { useEffect, useState } from 'react';
import { apiRequest } from './shared/apiClient';
import { AuthProvider, useAuth } from './shared/AuthContext';
import { ApiEnvelope, Role } from './shared/types';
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
import { BellIcon, BoltIcon, LogoutIcon, PersonIcon } from './shared/UiIcons';

type Area = 'search' | 'reservation' | 'parking' | 'charging' | 'overview' | 'dispatch' | 'incidents' | 'smart-charging' | 'simulation' | 'users';
type AuthMode = 'login' | 'register';
const studentTabs: Array<{ id: Area; title: string }> = [
  { id: 'search', title: 'Tra cứu Hub' }, { id: 'reservation', title: 'Đặt xe' },
  { id: 'parking', title: 'Đặt chỗ đỗ' }, { id: 'charging', title: 'Đặt lịch sạc' },
];
const operatorTabs: Array<{ id: Area; title: string }> = [
  { id: 'overview', title: 'Tổng quan' }, { id: 'users', title: 'Quản lý tài khoản' }, { id: 'dispatch', title: 'Điều phối' },
  { id: 'incidents', title: 'Quản lý sự cố' }, { id: 'smart-charging', title: 'Lịch sạc thông minh' },
  { id: 'simulation', title: 'Mô phỏng' },
];

const PortalShell: React.FC = () => {
  const { role, userId, token, fullName, email, clearAuth } = useAuth();
  const [area, setArea] = useState<Area>('search');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authVersion, setAuthVersion] = useState(0);
  const [authNotice, setAuthNotice] = useState('');
  const [showLogout, setShowLogout] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const isOperator = role === 'OPERATOR';
  const tabs = isOperator ? operatorTabs : studentTabs;

  useEffect(() => {
    if (role === 'OPERATOR') setArea('simulation');
    else if (role === 'STUDENT') setArea('search');
  }, [role]);

  const showAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    setAuthNotice('');
    setAuthVersion((version) => version + 1);
    setAccountOpen(false);
  };

  const logout = async () => {
    setLogoutBusy(true);
    try {
      const response = await apiRequest<ApiEnvelope>('/auth/logout', { method: 'POST' }, token);
      setAuthNotice(response.message || '');
    } catch {
      // UC03 clears the local session even if the network is unavailable.
      setAuthNotice('');
    } finally {
      clearAuth();
      setShowLogout(false);
      setLogoutBusy(false);
    }
  };

  const displayName = fullName || (role === 'OPERATOR' ? 'Người vận hành' : 'Sinh viên VNU-HCM');
  const roleLabel = role === 'OPERATOR' ? 'Điều phối viên' : 'Sinh viên';

  return <div className="mobility-app">
    <header className="mobility-header">
      <a href="#" className="mobility-brand" aria-label="Smart E-Mobility Hub trang chủ" onClick={(event) => { event.preventDefault(); if (role) setArea(isOperator ? 'simulation' : 'search'); else showAuth('login'); }}>
        <span className="brand-bolt"><BoltIcon/></span><span className="brand-name">Smart E-Mobility Hub</span><i/> <span className="campus-name">ĐHQG-HCM</span>
      </a>
      {role ? <>
        <nav className={`mobility-nav ${isOperator ? 'operator-nav' : ''}`} aria-label="Điều hướng chính">{tabs.map((tab, index) => <button key={`${tab.id}-${index}`} className={area === tab.id ? 'active' : ''} onClick={() => setArea(tab.id)}>{tab.title}</button>)}</nav>
        {isOperator && <button className="notification-button" aria-label="Thông báo"><BellIcon/><i/></button>}
        <div className="signed-in-identity"><strong>{displayName}</strong><small>{roleLabel}</small></div>
        <div className="user-menu-anchor"><button className="header-user" aria-label="Mở menu tài khoản" aria-expanded={accountOpen} onClick={() => setAccountOpen((open) => !open)}><PersonIcon/></button>
          {accountOpen && <div className="header-account-menu"><strong>{displayName}</strong><small>{email || userId || 'Tài khoản Smart E-Mobility Hub'}</small><button onClick={() => { setAccountOpen(false); setShowLogout(true); }}>Đăng xuất</button></div>}
        </div>
      </> : <div className="guest-header-actions"><button onClick={() => showAuth('login')}>Đăng nhập</button><button className="guest-register" onClick={() => showAuth('register')}>Đăng ký</button><span className="header-user guest-user"><PersonIcon/></span></div>}
    </header>

    <main className={`page-content ${role ? 'signed-in-content' : 'guest-content'}`}>
      {!role ? <AuthView key={`${authMode}-${authVersion}`} initialMode={authMode} initialNotice={authNotice}/> : showLogout ? <section className="logout-card" aria-labelledby="logout-title">
        <div className="logout-icon"><LogoutIcon /></div><h1 id="logout-title">Đăng xuất khỏi hệ thống</h1><p>Bạn có chắc chắn muốn kết thúc phiên đăng nhập trên hệ thống Smart E-Mobility Hub không?</p>
        <div className="logout-profile"><span className="logout-avatar"><PersonIcon/></span><span><strong>{displayName}</strong><small>{email || userId}</small></span><b>{roleLabel}</b></div>
                <div className="logout-actions"><button disabled={logoutBusy} onClick={() => { setShowLogout(false); }}>Hủy bỏ</button><button className="confirm-logout" disabled={logoutBusy} onClick={() => void logout()}>{logoutBusy ? 'Đang đăng xuất…' : <><LogoutIcon /> Đăng xuất</>}</button></div>
      </section> : isOperator ? <>
        {area === 'simulation' && <SimulationView/>}
        {area === 'overview' && <div className="operator-content"><MonitoringView/></div>}
        {area === 'users' && <UserManagementView />}
        {area === 'dispatch' && <div className="operator-content"><DispatchIncidentView/></div>}
        {area === 'incidents' && <div className="operator-content"><DispatchIncidentView/></div>}
        {area === 'smart-charging' && <div className="operator-content"><SmartChargingView/></div>}
      </> : <>
        {area === 'search' && <div className="student-content"><h1>Tra cứu Hub</h1><SearchView/></div>}
        {area === 'reservation' && <div className="student-content"><h1>Đặt xe điện</h1><ReservationView/></div>}
        {area === 'parking' && <div className="student-content"><h1>Đặt chỗ đỗ</h1><ReservationView/></div>}
        {area === 'charging' && <div className="student-content"><h1>Đặt lịch sạc</h1><ChargingRegisterView/></div>}
        <div className="student-notifications"><NotificationView/></div>
      </>}
    </main>
    <footer className="mobility-footer"><span>© 2026 Smart E-Mobility Hub - Đại học Quốc gia TP.HCM.</span><span>Di chuyển xanh, kết nối thông minh.</span></footer>
  </div>;
};

export default function App() {
  return <AuthProvider><PortalShell /></AuthProvider>;
}
