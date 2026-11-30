import React, { useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';

export const SmartChargingView: React.FC = () => {
  const { token } = useAuth();
  const [autoMode, setAutoMode] = useState(false);
  const [proposalInfo, setProposalInfo] = useState('');

  const loadProposal = async () => {
    try {
      const res = await apiRequest<ApiEnvelope<{ items: unknown[] }>>('/smart-charging/proposal/HUB_KTX_A', {}, token);
      setProposalInfo(`Loaded ${res.data?.items.length ?? 0} prioritized charging proposal item(s)`);
    } catch (err) {
      setProposalInfo((err as Error).message);
    }
  };

  const toggleAuto = async () => {
    const next = !autoMode;
    await apiRequest('/smart-charging/auto-mode', {
      method: 'POST',
      body: JSON.stringify({ enabled: next, intervalMinutes: 15, hubId: 'HUB_KTX_A' }),
    }, token);
    setAutoMode(next);
  };

  return (
    <section className="p-4 border rounded-lg bg-white shadow-sm">
      <h2 className="text-lg font-semibold mb-2">Smart Charging Scheduling</h2>
      <div className="flex gap-2 mb-2">
        <button onClick={loadProposal} className="px-3 py-1.5 bg-slate-800 text-white rounded">
          Load Proposal
        </button>
        <button onClick={toggleAuto} className="px-3 py-1.5 bg-teal-600 text-white rounded">
          Auto-Schedule: {autoMode ? 'ON' : 'OFF'}
        </button>
      </div>
      {proposalInfo && <p className="text-sm text-gray-700">{proposalInfo}</p>}
    </section>
  );
};
