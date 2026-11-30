import React, { useState } from 'react';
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

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 p-6">
      <header className="max-w-5xl mx-auto flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Smart E-Mobility Hub — VNU-HCM</h1>
          <p className="text-sm text-slate-600">Role: {role ?? 'Guest'}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setPortal('STUDENT')}
            className={`px-3 py-1.5 rounded ${portal === 'STUDENT' ? 'bg-blue-600 text-white' : 'bg-white border'}`}
          >
            Student UI
          </button>
          <button
            onClick={() => setPortal('OPERATOR')}
            className={`px-3 py-1.5 rounded ${portal === 'OPERATOR' ? 'bg-slate-800 text-white' : 'bg-white border'}`}
          >
            Operator Dashboard
          </button>
          {role && (
            <button onClick={clearAuth} className="px-3 py-1.5 rounded bg-red-100 text-red-700">
              Logout
            </button>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto space-y-4">
        <AuthView />
        {portal === 'STUDENT' ? (
          <>
            <SearchView />
            <ReservationView />
            <ChargingRegisterView />
            <NotificationView />
          </>
        ) : (
          <>
            <MonitoringView />
            <DispatchIncidentView />
            <SmartChargingView />
            <SimulationView />
          </>
        )}
      </main>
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
