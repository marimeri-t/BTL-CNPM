import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './shared/AuthContext';
import { AuthView } from './student/auth-view/AuthView';
import { SearchView } from './student/search-view/SearchView';
import { ReservationView } from './student/reservation-view/ReservationView';
import { ChargingRegisterView } from './student/charging-register-view/ChargingRegisterView';
import { NotificationView } from './student/notification-view/NotificationView';

type StudentTab = 'SEARCH' | 'VEHICLE_BOOKING' | 'PARKING_BOOKING' | 'CHARGING_BOOKING';

const MainShell: React.FC = () => {
  const { role, token } = useAuth();
  const [activeTab, setActiveTab] = useState<StudentTab>('SEARCH');

  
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

  //  Tab ĐĂNG NHẬP / ĐĂNG KÝ ĐỘC LẬP 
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
            <span className="text-xs font-semibold text-[#0052CC]">Cổng xác thực tài khoản</span>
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

  // VÙNG LÀM VIỆC CHÍNH 
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      
      <header className="bg-white border-b border-slate-200/90 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          {/* Logo & Tên hệ thống */}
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

          {/* 4. Tab chính của Sinh viên */}
          <nav className="hidden md:flex items-center gap-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('SEARCH')}
              className={`px-4 py-2 rounded-lg transition ${
                activeTab === 'SEARCH'
                  ? 'bg-blue-50 text-[#0052CC]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Tra cứu Hub
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('VEHICLE_BOOKING')}
              className={`px-4 py-2 rounded-lg transition ${
                activeTab === 'VEHICLE_BOOKING'
                  ? 'bg-blue-50 text-[#0052CC]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Đặt xe
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('PARKING_BOOKING')}
              className={`px-4 py-2 rounded-lg transition ${
                activeTab === 'PARKING_BOOKING'
                  ? 'bg-blue-50 text-[#0052CC]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Đặt chỗ đỗ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('CHARGING_BOOKING')}
              className={`px-4 py-2 rounded-lg transition ${
                activeTab === 'CHARGING_BOOKING'
                  ? 'bg-blue-50 text-[#0052CC]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Đặt lịch sạc
            </button>
          </nav>

          {/* Góc phải: Thông tin Sinh viên */}
          <div className="flex items-center gap-2.5 text-right">
            <div>
              <div className="text-xs font-bold text-slate-900">Bá Khí Bách Khoa</div>
              <div className="text-[11px] text-slate-500">Sinh viên ({role})</div>
            </div>
            <div className="w-9 h-9 rounded-full bg-[#0052CC] text-white flex items-center justify-center text-sm font-bold">
              👤
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-6 py-6 flex-1">
        {activeTab === 'SEARCH' && <SearchView />}

        {activeTab === 'VEHICLE_BOOKING' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Đặt xe điện (UC06 — Thành viên phụ trách)</h2>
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

        {activeTab === 'PARKING_BOOKING' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Đặt chỗ đỗ cá nhân (UC09 — Thành viên phụ trách)</h2>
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
              <h2 className="text-lg font-bold">Đăng ký lịch sạc pin (UC10 — Thành viên phụ trách)</h2>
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
      </main>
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