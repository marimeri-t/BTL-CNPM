import React, { useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';

export const ReservationView: React.FC = () => {
  const { token } = useAuth();
  const [vehicleId, setVehicleId] = useState('VEH_001');
  const [returnHubId, setReturnHubId] = useState('HUB_METRO');
  const [pickupInfo, setPickupInfo] = useState<string>('');

  const handleReserve = async () => {
    try {
      const res = await apiRequest<ApiEnvelope<{ reservationId: string }>>(
        '/reservations/vehicles/reserve',
        {
          method: 'POST',
          body: JSON.stringify({ vehicleId, returnHubId }),
        },
        token,
      );
      if (res.data) {
        const codeRes = await apiRequest<ApiEnvelope<{ otpCode: string; qrCode: string }>>(
          `/reservations/pickup/${res.data.reservationId}/code`,
          {},
          token,
        );
        setPickupInfo(`Reserved! OTP: ${codeRes.data?.otpCode} | QR: ${codeRes.data?.qrCode}`);
      }
    } catch (err) {
      setPickupInfo((err as Error).message);
    }
  };

  return (
    <section className="p-4 border rounded-lg bg-white shadow-sm">
      <h2 className="text-lg font-semibold mb-3">Vehicle & Personal Parking Reservation</h2>
      <div className="flex flex-wrap gap-2 mb-2">
        <input className="border px-2 py-1 rounded" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} />
        <input className="border px-2 py-1 rounded" value={returnHubId} onChange={(e) => setReturnHubId(e.target.value)} />
        <button onClick={handleReserve} className="px-3 py-1.5 bg-indigo-600 text-white rounded">
          Reserve & Get QR/OTP
        </button>
      </div>
      {pickupInfo && <p className="text-sm text-gray-700">{pickupInfo}</p>}
    </section>
  );
};
