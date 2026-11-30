import React, { useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';

export const DispatchIncidentView: React.FC = () => {
  const { token } = useAuth();
  const [message, setMessage] = useState('');

  const loadPlan = async () => {
    try {
      const res = await apiRequest<ApiEnvelope<{ planId: string; orders: unknown[] }>>('/dispatch/plan', {}, token);
      setMessage(`Plan ${res.data?.planId}: ${res.data?.orders.length ?? 0} rebalance order(s)`);
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  return (
    <section className="p-4 border rounded-lg bg-white shadow-sm">
      <div className="flex justify-between items-center mb-2">
        <h2 className="text-lg font-semibold">Vehicle Dispatch & Incident Management</h2>
        <button onClick={loadPlan} className="px-3 py-1.5 bg-slate-800 text-white rounded">
          Generate Rebalance Plan
        </button>
      </div>
      {message && <p className="text-sm text-gray-700">{message}</p>}
    </section>
  );
};
