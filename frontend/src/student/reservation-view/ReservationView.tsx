import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';

interface VehicleItem {
  vehicleId: string;
  name: string;
  licensePlate: string;
  batteryLevel: number;
  status: string;
}

interface ParkingSlotItem {
  slotId: string;
  hubId: string;
  status: string;
}

interface PickupCodeData {
  reservationId: string;
  otpCode: string;
  qrCode: string;
  expiresAt: string;
}

interface ActiveStatePayload {
  reservation: {
    reservationId: string;
    vehicleId: string;
    returnHubId: string;
    status: string;
    expiryTime: string;
    otpCode: string;
    qrCode: string;
  } | null;
  trip: {
    tripId: string;
    vehicleId: string;
    startHubId: string;
  } | null;
}

interface ParkingTicketData {
  ticketId: string;
  slotId: string;
  startTime: string;
  endTime: string;
  qrCode: string;
}

const HUB_OPTIONS = [
  { id: 'HUB_KTX_A', label: 'Hub KTX Khu A', lat: 10.8785, lng: 106.8062 },
  { id: 'HUB_KTX_B', label: 'Hub KTX Khu B', lat: 10.8824, lng: 106.7825 },
  { id: 'HUB_BK', label: 'Hub ĐH Bách Khoa', lat: 10.8803, lng: 106.8054 },
  { id: 'HUB_METRO', label: 'Hub Ga Metro', lat: 10.8669, lng: 106.8016 },
];

export const ReservationView: React.FC<{ mode?: 'vehicle' | 'parking' }> = ({ mode = 'vehicle' }) => {
  const { token } = useAuth();

  // --- Shared Vehicle Reservation, Pickup & Return State ---
  const [originHubId, setOriginHubId] = useState('HUB_KTX_A');
  const [returnHubId, setReturnHubId] = useState('HUB_METRO');
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [activeReservationId, setActiveReservationId] = useState('');
  const [activeVehicleId, setActiveVehicleId] = useState('');
  const [pickupCode, setPickupCode] = useState<PickupCodeData | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [activeTripId, setActiveTripId] = useState('');
  const [returnChargingPortId, setReturnChargingPortId] = useState('');
  const [vehicleMessage, setVehicleMessage] = useState('');
  const [vehicleError, setVehicleError] = useState('');

  // --- Personal Parking Reservation State ---
  const [parkingHubId, setParkingHubId] = useState('HUB_KTX_A');
  const [slots, setSlots] = useState<ParkingSlotItem[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [durationHours, setDurationHours] = useState(2);
  const [extraMinutes, setExtraMinutes] = useState(30);
  const [activeTicket, setActiveTicket] = useState<ParkingTicketData | null>(null);
  const [parkingMessage, setParkingMessage] = useState('');
  const [parkingError, setParkingError] = useState('');

  const loadVehicles = async (hubId = originHubId) => {
    if (!token) return;
    try {
      const res = await apiRequest<ApiEnvelope<VehicleItem[]>>(
        `/reservations/vehicles?hubId=${encodeURIComponent(hubId)}&minBattery=20`,
        {},
        token,
      );
      const list = res.data ?? [];
      setVehicles(list);
      if (list.length > 0 && !list.some((v) => v.vehicleId === selectedVehicleId)) {
        setSelectedVehicleId(list[0].vehicleId);
      } else if (list.length === 0) {
        setSelectedVehicleId('');
      }
    } catch (err) {
      setVehicleError((err as Error).message);
    }
  };

  const loadMyActiveState = async () => {
    if (!token) return;
    try {
      const res = await apiRequest<ApiEnvelope<ActiveStatePayload>>('/reservations/my-active', {}, token);
      const activeRes = res.data?.reservation ?? null;
      const activeTrip = res.data?.trip ?? null;

      if (activeRes) {
        setActiveReservationId(activeRes.reservationId);
        setActiveVehicleId(activeRes.vehicleId);
        setReturnHubId(activeRes.returnHubId);
        setPickupCode({
          reservationId: activeRes.reservationId,
          otpCode: activeRes.otpCode,
          qrCode: activeRes.qrCode,
          expiresAt: activeRes.expiryTime,
        });
        setOtpInput(activeRes.otpCode);
      } else {
        setActiveReservationId('');
        setActiveVehicleId('');
        setPickupCode(null);
      }

      if (activeTrip) {
        setActiveTripId(activeTrip.tripId);
        setActiveVehicleId(activeTrip.vehicleId);
      } else {
        setActiveTripId('');
      }
    } catch {
      // Ignore initial active state errors
    }
  };

  const loadParkingSlots = async (hubId = parkingHubId) => {
    if (!token) return;
    setParkingError('');
    try {
      const res = await apiRequest<ApiEnvelope<ParkingSlotItem[]>>(
        `/reservations/parking/slots?hubId=${encodeURIComponent(hubId)}`,
        {},
        token,
      );
      const list = res.data ?? [];
      setSlots(list);
      setSelectedSlotId(list.length > 0 ? list[0].slotId : '');
    } catch (err) {
      setParkingError((err as Error).message);
    }
  };

  useEffect(() => {
    if (!token) return;
    if (mode === 'vehicle') {
      void loadMyActiveState();
      void loadVehicles(originHubId);
    } else {
      void loadParkingSlots(parkingHubId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, mode]);

  const handleReserveVehicle = async () => {
    setVehicleError('');
    setVehicleMessage('');
    try {
      const res = await apiRequest<ApiEnvelope<{ reservationId: string }>>(
        '/reservations/vehicles/reserve',
        {
          method: 'POST',
          body: JSON.stringify({
            vehicleId: selectedVehicleId,
            returnHubId,
            returnTime: new Date(Date.now() + 3600_000).toISOString(),
          }),
        },
        token,
      );
      if (res.data) {
        setActiveReservationId(res.data.reservationId);
        setActiveVehicleId(selectedVehicleId);
        const codeRes = await apiRequest<ApiEnvelope<PickupCodeData>>(
          `/reservations/pickup/${res.data.reservationId}/code`,
          {},
          token,
        );
        if (codeRes.data) {
          setPickupCode(codeRes.data);
          setOtpInput(codeRes.data.otpCode);
        }
        setVehicleMessage('Đặt xe thành công! Mã QR/OTP có hiệu lực trong 15 phút.');
        await loadVehicles(originHubId);
      }
    } catch (err) {
      setVehicleError((err as Error).message);
      await loadMyActiveState();
    }
  };

  const handleCancelReservation = async () => {
    if (!activeReservationId) return;
    setVehicleError('');
    try {
      const res = await apiRequest<ApiEnvelope>(
        `/reservations/vehicles/${encodeURIComponent(activeReservationId)}/cancel`,
        { method: 'POST' },
        token,
      );
      setVehicleMessage(res.message || 'Đã hủy đặt xe.');
      setActiveReservationId('');
      setActiveVehicleId('');
      setPickupCode(null);
      await loadVehicles(originHubId);
    } catch (err) {
      setVehicleError((err as Error).message);
    }
  };

  const handleVerifyPickup = async () => {
    if (!activeReservationId) return;
    setVehicleError('');
    try {
      const hubInfo = HUB_OPTIONS.find((h) => h.id === originHubId);
      const res = await apiRequest<ApiEnvelope<{ tripId: string }>>(
        `/reservations/pickup/${encodeURIComponent(activeReservationId)}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({
            code: otpInput.trim(),
            latitude: hubInfo?.lat,
            longitude: hubInfo?.lng,
          }),
        },
        token,
      );
      if (res.data) {
        setActiveTripId(res.data.tripId);
        setVehicleMessage(
          `Mở khóa IoT thành công! Chuyến đi ${res.data.tripId} đã bắt đầu — bạn có thể trả xe ngay bên dưới.`,
        );
      }
    } catch (err) {
      setVehicleError((err as Error).message);
    }
  };

  const handleReturnVehicle = async () => {
    const targetVehicleId = activeVehicleId || selectedVehicleId;
    if (!targetVehicleId) return;
    setVehicleError('');
    try {
      const res = await apiRequest<ApiEnvelope<{ nextStatus: string; slotId: string }>>(
        '/reservations/return',
        {
          method: 'POST',
          body: JSON.stringify({
            vehicleId: targetVehicleId,
            hubId: returnHubId,
            chargingPortId: returnChargingPortId.trim() || undefined,
          }),
        },
        token,
      );
      setVehicleMessage(
        `Trả xe ${targetVehicleId} thành công tại ${returnHubId} (Chỗ đỗ: ${res.data?.slotId}, Trạng thái mới: ${res.data?.nextStatus}).`,
      );
      setActiveTripId('');
      setActiveReservationId('');
      setActiveVehicleId('');
      setPickupCode(null);
      setReturnChargingPortId('');
      await loadVehicles(originHubId);
    } catch (err) {
      setVehicleError((err as Error).message);
    }
  };

  const handleReserveParking = async () => {
    if (!selectedSlotId) return;
    setParkingError('');
    setParkingMessage('');
    try {
      const startTime = new Date();
      const endTime = new Date(startTime.getTime() + durationHours * 3600_000);
      const res = await apiRequest<ApiEnvelope<ParkingTicketData>>(
        '/reservations/parking/reserve',
        {
          method: 'POST',
          body: JSON.stringify({
            slotId: selectedSlotId,
            startTime: startTime.toISOString(),
            endTime: endTime.toISOString(),
          }),
        },
        token,
      );
      if (res.data) {
        setActiveTicket(res.data);
        setParkingMessage('Đặt chỗ đỗ xe cá nhân thành công!');
        await loadParkingSlots(parkingHubId);
      }
    } catch (err) {
      setParkingError((err as Error).message);
    }
  };

  const handleExtendParking = async () => {
    if (!activeTicket) return;
    setParkingError('');
    try {
      const res = await apiRequest<ApiEnvelope<ParkingTicketData>>(
        `/reservations/parking/${encodeURIComponent(activeTicket.ticketId)}/extend`,
        {
          method: 'POST',
          body: JSON.stringify({ extraMinutes }),
        },
        token,
      );
      if (res.data) {
        setActiveTicket(res.data);
        setParkingMessage(`Đã gia hạn thêm ${extraMinutes} phút.`);
      }
    } catch (err) {
      setParkingError((err as Error).message);
    }
  };

  const handleCancelParking = async () => {
    if (!activeTicket) return;
    setParkingError('');
    try {
      await apiRequest<ApiEnvelope>(
        `/reservations/parking/${encodeURIComponent(activeTicket.ticketId)}/cancel`,
        { method: 'POST' },
        token,
      );
      setActiveTicket(null);
      setParkingMessage('Đã hủy vé đỗ xe cá nhân và giải phóng chỗ đỗ.');
      await loadParkingSlots(parkingHubId);
    } catch (err) {
      setParkingError((err as Error).message);
    }
  };

  if (mode === 'parking') {
    return (
      <section className="p-5 border rounded-xl bg-white shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Đặt chỗ đỗ xe cá nhân (Personal Parking)</h2>
          <div className="flex items-center gap-2">
            <select
              className="border px-3 py-1.5 rounded"
              value={parkingHubId}
              onChange={(e) => {
                setParkingHubId(e.target.value);
                void loadParkingSlots(e.target.value);
              }}
            >
              {HUB_OPTIONS.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void loadParkingSlots(parkingHubId)}
              className="px-3 py-1.5 border rounded hover:bg-slate-50"
            >
              Tìm chỗ trống
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">
            Chỗ đỗ trống:
            <select
              className="ml-2 border px-3 py-1.5 rounded"
              value={selectedSlotId}
              onChange={(e) => setSelectedSlotId(e.target.value)}
            >
              {slots.length === 0 ? (
                <option value="">Hết chỗ đỗ trống</option>
              ) : (
                slots.map((s) => (
                  <option key={s.slotId} value={s.slotId}>
                    {s.slotId} ({s.status})
                  </option>
                ))
              )}
            </select>
          </label>
          <label className="text-sm">
            Thời lượng (giờ):
            <input
              type="number"
              min={1}
              max={12}
              className="ml-2 w-20 border px-2 py-1.5 rounded"
              value={durationHours}
              onChange={(e) => setDurationHours(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            disabled={!selectedSlotId}
            onClick={() => void handleReserveParking()}
            className="px-4 py-1.5 bg-indigo-600 text-white rounded disabled:opacity-50"
          >
            Giữ chỗ & Nhận vé QR
          </button>
        </div>

        {activeTicket && (
          <div className="p-4 border rounded-lg bg-indigo-50 space-y-2 text-sm">
            <div>
              <strong>Vé đỗ xe:</strong> {activeTicket.ticketId} — <strong>Chỗ:</strong> {activeTicket.slotId}
            </div>
            <div>
              <strong>Mã QR Check-in:</strong> <code>{activeTicket.qrCode}</code>
            </div>
            <div>
              <strong>Hết hạn lúc:</strong> {new Date(activeTicket.endTime).toLocaleString()}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <input
                type="number"
                min={15}
                step={15}
                className="w-24 border px-2 py-1 rounded bg-white"
                value={extraMinutes}
                onChange={(e) => setExtraMinutes(Number(e.target.value))}
              />
              <button
                type="button"
                onClick={() => void handleExtendParking()}
                className="px-3 py-1 bg-amber-600 text-white rounded"
              >
                Gia hạn (phút)
              </button>
              <button
                type="button"
                onClick={() => void handleCancelParking()}
                className="px-3 py-1 bg-red-600 text-white rounded"
              >
                Hủy giữ chỗ
              </button>
            </div>
          </div>
        )}

        {parkingMessage && <p className="text-sm text-emerald-700">{parkingMessage}</p>}
        {parkingError && <p className="text-sm text-red-600">{parkingError}</p>}
      </section>
    );
  }

  return (
    <section className="p-5 border rounded-xl bg-white shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Đặt xe dùng chung, Nhận xe (QR/OTP) & Trả xe</h2>
          <p className="text-xs text-slate-500">
            Quy trình mô phỏng: 1. Đặt xe &rarr; 2. Nhập OTP mở khóa IoT &rarr; 3. Trả xe ngay tại Hub đích
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void loadMyActiveState();
            void loadVehicles(originHubId);
          }}
          className="px-3 py-1.5 border rounded hover:bg-slate-50 text-sm"
        >
          Làm mới danh sách xe (&gt;20% pin)
        </button>
      </div>

      {!activeReservationId && !activeTripId && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="text-sm flex flex-col gap-1">
              Hub nhận xe
              <select
                className="border px-3 py-1.5 rounded"
                value={originHubId}
                onChange={(e) => {
                  setOriginHubId(e.target.value);
                  void loadVehicles(e.target.value);
                }}
              >
                {HUB_OPTIONS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm flex flex-col gap-1">
              Chọn phương tiện khả dụng
              <select
                className="border px-3 py-1.5 rounded"
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
              >
                {vehicles.length === 0 ? (
                  <option value="">Không có xe khả dụng (&gt;20% pin)</option>
                ) : (
                  vehicles.map((v) => (
                    <option key={v.vehicleId} value={v.vehicleId}>
                      {v.name} ({v.licensePlate}) — Pin {v.batteryLevel}%
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="text-sm flex flex-col gap-1">
              Hub trả xe dự kiến
              <select
                className="border px-3 py-1.5 rounded"
                value={returnHubId}
                onChange={(e) => setReturnHubId(e.target.value)}
              >
                {HUB_OPTIONS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            disabled={!selectedVehicleId}
            onClick={() => void handleReserveVehicle()}
            className="px-4 py-1.5 bg-indigo-600 text-white rounded disabled:opacity-50"
          >
            Đặt xe &amp; Lấy mã QR/OTP
          </button>
        </>
      )}

      {pickupCode && !activeTripId && (
        <div className="p-4 border rounded-lg bg-slate-50 space-y-2 text-sm">
          <div>
            <strong>Đơn đặt xe đang giữ:</strong> <code>{activeReservationId}</code> (Xe:{' '}
            <strong>{activeVehicleId}</strong>)
          </div>
          <div>
            <strong>Mã OTP nhận xe:</strong> <code className="text-base font-bold">{pickupCode.otpCode}</code>
          </div>
          <div>
            <strong>Mã QR:</strong> <code>{pickupCode.qrCode}</code>
          </div>
          <div>
            <strong>Hết hạn lúc (15 phút):</strong> {new Date(pickupCode.expiresAt).toLocaleString()}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <input
              className="border px-3 py-1.5 rounded bg-white"
              placeholder="Nhập mã OTP nhận xe"
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
            />
            <button
              type="button"
              onClick={() => void handleVerifyPickup()}
              className="px-4 py-1.5 bg-emerald-600 text-white rounded"
            >
              Xác minh &amp; Mở khóa IoT (Bắt đầu đi)
            </button>
            <button
              type="button"
              onClick={() => void handleCancelReservation()}
              className="px-4 py-1.5 bg-red-600 text-white rounded"
            >
              Hủy đặt xe
            </button>
          </div>
        </div>
      )}

      {activeTripId && (
        <div className="p-4 border rounded-lg bg-emerald-50 space-y-3 text-sm">
          <div>
            <strong>Chuyến đi đang hoạt động:</strong> <code>{activeTripId}</code> (Xe:{' '}
            <strong>{activeVehicleId}</strong>)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              Hub trả xe:
              <select
                className="border px-3 py-1.5 rounded bg-white"
                value={returnHubId}
                onChange={(e) => setReturnHubId(e.target.value)}
              >
                {HUB_OPTIONS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            </label>
            <input
              className="border px-3 py-1.5 rounded bg-white"
              placeholder="Cổng sạc (tùy chọn, vd PORT_M1)"
              value={returnChargingPortId}
              onChange={(e) => setReturnChargingPortId(e.target.value)}
            />
            <button
              type="button"
              onClick={() => void handleReturnVehicle()}
              className="px-4 py-1.5 bg-blue-600 text-white rounded"
            >
              Trả xe ngay &amp; Khóa IoT
            </button>
          </div>
        </div>
      )}

      {vehicleMessage && <p className="text-sm text-emerald-700 font-medium">{vehicleMessage}</p>}
      {vehicleError && <p className="text-sm text-red-600">{vehicleError}</p>}
    </section>
  );
};
