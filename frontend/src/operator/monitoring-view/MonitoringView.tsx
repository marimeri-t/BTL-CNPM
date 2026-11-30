import React, { useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { useWebSocket } from '../../shared/useWebSocket';
import { ApiEnvelope } from '../../shared/types';

export const MonitoringView: React.FC = () => {
  const { token } = useAuth();
  const { events } = useWebSocket();
  const [overview, setOverview] = useState<Array<{ hubId: string; name: string; usageRate: number; alertLevel: string }>>([]);

  const refreshOverview = async () => {
    const res = await apiRequest<ApiEnvelope<typeof overview>>('/monitoring/overview', {}, token);
    setOverview(res.data ?? []);
  };

  return (
    <section className="p-4 border rounded-lg bg-white shadow-sm">
      <div className="flex justify-between items-center mb-3">
        <h2 className="text-lg font-semibold">Network Monitoring & Overload Alerts</h2>
        <button onClick={refreshOverview} className="px-3 py-1.5 bg-slate-800 text-white rounded">
          Refresh Overview
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
        {overview.map((h) => (
          <div key={h.hubId} className="p-3 border rounded">
            <div className="font-medium">{h.name}</div>
            <div className="text-sm text-gray-600">
              Usage: {Math.round(h.usageRate * 100)}% ({h.alertLevel})
            </div>
          </div>
        ))}
      </div>
      <div className="text-xs text-gray-500">Live WS Events: {events.length}</div>
    </section>
  );
};
