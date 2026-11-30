import React, { useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';

export const ChargingRegisterView: React.FC = () => {
  const { token } = useAuth();
  const [hubId, setHubId] = useState('HUB_KTX_A');
  const [portId, setPortId] = useState('PORT_A1');
  const [qrResult, setQrResult] = useState('');

  const handleRegisterCharging = async () => {
    try {
      const res = await apiRequest<ApiEnvelope<{ qrCode: string }>>(
        '/charging/register',
        {
          method: 'POST',
          body: JSON.stringify({
            hubId,
            portId,
            currentBattery: 25,
            targetBattery: 90,
            startTime: new Date(Date.now() + 120_000).toISOString(),
          }),
        },
        token,
      );
      setQrResult(`Registered! Check-in QR: ${res.data?.qrCode}`);
    } catch (err) {
      setQrResult((err as Error).message);
    }
  };

  return (
    <section className="p-4 border rounded-lg bg-white shadow-sm">
      <h2 className="text-lg font-semibold mb-3">Personal EV Charging Registration</h2>
      <div className="flex gap-2 mb-2">
        <input className="border px-2 py-1 rounded" value={hubId} onChange={(e) => setHubId(e.target.value)} />
        <input className="border px-2 py-1 rounded" value={portId} onChange={(e) => setPortId(e.target.value)} />
        <button onClick={handleRegisterCharging} className="px-3 py-1.5 bg-amber-600 text-white rounded">
          Register Charging
        </button>
      </div>
      {qrResult && <p className="text-sm text-gray-700">{qrResult}</p>}
    </section>
  );
};
