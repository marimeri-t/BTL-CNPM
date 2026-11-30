import React, { useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';

export const SimulationView: React.FC = () => {
  const { token } = useAuth();
  const [resultText, setResultText] = useState('');

  const runWhatIf = async () => {
    try {
      const res = await apiRequest<ApiEnvelope<{ metrics: { peakUtilization: number; unmetDemandCount: number } }>>(
        '/simulation/run',
        {
          method: 'POST',
          body: JSON.stringify({
            hubId: 'HUB_KTX_A',
            scenarioType: 'DEMAND_SURGE',
            demandMultiplier: 2.5,
            durationHours: 12,
          }),
        },
        token,
      );
      setResultText(
        `Peak Utilization: ${Math.round((res.data?.metrics.peakUtilization ?? 0) * 100)}% | Unmet Demand: ${res.data?.metrics.unmetDemandCount ?? 0}`,
      );
    } catch (err) {
      setResultText((err as Error).message);
    }
  };

  return (
    <section className="p-4 border rounded-lg bg-white shadow-sm">
      <div className="flex justify-between items-center mb-2">
        <h2 className="text-lg font-semibold">What-If Simulation</h2>
        <button onClick={runWhatIf} className="px-3 py-1.5 bg-purple-600 text-white rounded">
          Run Demand Surge Scenario
        </button>
      </div>
      {resultText && <p className="text-sm text-gray-700">{resultText}</p>}
    </section>
  );
};
