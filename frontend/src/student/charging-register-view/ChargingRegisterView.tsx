import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';

interface ChargingPortItem {
  portId: string;
  portNumber: string;
  hubId: string;
  portType: string;
  powerOutput: number;
  status: string;
}

const HUB_OPTIONS = [
  { id: 'HUB_KTX_A', label: 'Hub KTX Khu A' },
  { id: 'HUB_KTX_B', label: 'Hub KTX Khu B' },
  { id: 'HUB_BK', label: 'Hub ĐH Bách Khoa' },
  { id: 'HUB_METRO', label: 'Hub Ga Metro' },
];

export const ChargingRegisterView: React.FC = () => {
  const { token } = useAuth();
  const [hubId, setHubId] = useState('HUB_KTX_A');
  const [portType, setPortType] = useState('');
  const [ports, setPorts] = useState<ChargingPortItem[]>([]);
  const [portId, setPortId] = useState('PORT_A1');
  const [vehicleId, setVehicleId] = useState('PERSONAL_EV_01');
  const [currentBattery, setCurrentBattery] = useState(25);
  const [targetBattery, setTargetBattery] = useState(90);
  const [startTimeLocal, setStartTimeLocal] = useState(() => {
    const d = new Date(Date.now() + 5 * 60_000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | null>(null);
  const [qrResult, setQrResult] = useState('');
  const [error, setError] = useState('');

  const searchPorts = async (targetHub = hubId, targetType = portType) => {
    if (!token) return;
    setError('');
    try {
      const qs = new URLSearchParams({ hubId: targetHub });
      if (targetType) qs.set('portType', targetType);
      const res = await apiRequest<ApiEnvelope<ChargingPortItem[]>>(
        `/charging/ports?${qs.toString()}`,
        {},
        token,
      );
      const list = res.data ?? [];
      setPorts(list);
      if (list.length > 0) {
        setPortId(list[0].portId);
      } else {
        setPortId('');
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    void searchPorts(hubId, portType);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleCalculateTime = async () => {
    if (!portId) return;
    setError('');
    try {
      const res = await apiRequest<ApiEnvelope<{ durationMinutes: number }>>(
        '/charging/calculate',
        {
          method: 'POST',
          body: JSON.stringify({ currentBattery, targetBattery, portId }),
        },
        token,
      );
      setEstimatedMinutes(res.data?.durationMinutes ?? null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRegisterCharging = async () => {
    if (!portId) {
      setError('Không có cổng sạc khả dụng để đăng ký.');
      return;
    }
    setError('');
    setQrResult('');
    try {
      const startIso = new Date(startTimeLocal).toISOString();
      const res = await apiRequest<
        ApiEnvelope<{ qrCode: string; schedule: { scheduleId: string; startTime: string; endTime: string } }>
      >(
        '/charging/register',
        {
          method: 'POST',
          body: JSON.stringify({
            vehicleId: vehicleId.trim() || 'PERSONAL_EV',
            hubId,
            portId,
            currentBattery,
            targetBattery,
            startTime: startIso,
          }),
        },
        token,
      );
      if (res.data) {
        setQrResult(
          `Đăng ký thành công! Mã lịch: ${res.data.schedule.scheduleId} | QR Check-in: ${res.data.qrCode}`,
        );
        await searchPorts(hubId, portType);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <section className="p-5 border rounded-xl bg-white shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Đăng ký sạc xe điện cá nhân (Module 4)</h2>
        <button
          type="button"
          onClick={() => void searchPorts(hubId, portType)}
          className="px-3 py-1.5 border rounded hover:bg-slate-50 text-sm"
        >
          Tìm cổng sạc rảnh
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
        <label className="flex flex-col gap-1">
          Nhà trạm Hub
          <select
            className="border px-3 py-1.5 rounded"
            value={hubId}
            onChange={(e) => {
              setHubId(e.target.value);
              void searchPorts(e.target.value, portType);
            }}
          >
            {HUB_OPTIONS.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          Chuẩn kết nối
          <select
            className="border px-3 py-1.5 rounded"
            value={portType}
            onChange={(e) => {
              setPortType(e.target.value);
              void searchPorts(hubId, e.target.value);
            }}
          >
            <option value="">Tất cả chuẩn sạc</option>
            <option value="TYPE_2">TYPE_2 (7.4 kW)</option>
            <option value="FAST_DC">FAST_DC (22 kW)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          Cổng sạc khả dụng
          <select
            className="border px-3 py-1.5 rounded"
            value={portId}
            onChange={(e) => setPortId(e.target.value)}
          >
            {ports.length === 0 ? (
              <option value="">Hết cổng sạc rảnh</option>
            ) : (
              ports.map((p) => (
                <option key={p.portId} value={p.portId}>
                  {p.portNumber} ({p.portId}) — {p.portType} {p.powerOutput}kW
                </option>
              ))
            )}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          Biển số / Mã xe cá nhân
          <input
            className="border px-3 py-1.5 rounded"
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1">
          Pin hiện tại (%)
          <input
            type="number"
            min={0}
            max={99}
            className="border px-3 py-1.5 rounded"
            value={currentBattery}
            onChange={(e) => setCurrentBattery(Number(e.target.value))}
          />
        </label>

        <label className="flex flex-col gap-1">
          Pin mục tiêu (%)
          <input
            type="number"
            min={1}
            max={100}
            className="border px-3 py-1.5 rounded"
            value={targetBattery}
            onChange={(e) => setTargetBattery(Number(e.target.value))}
          />
        </label>

        <label className="flex flex-col gap-1 md:col-span-2">
          Thời gian bắt đầu sạc
          <input
            type="datetime-local"
            className="border px-3 py-1.5 rounded"
            value={startTimeLocal}
            onChange={(e) => setStartTimeLocal(e.target.value)}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!portId}
          onClick={() => void handleCalculateTime()}
          className="px-4 py-1.5 border rounded hover:bg-slate-50 disabled:opacity-50"
        >
          Tính thời gian sạc dự kiến
        </button>
        <button
          type="button"
          disabled={!portId}
          onClick={() => void handleRegisterCharging()}
          className="px-4 py-1.5 bg-amber-600 text-white rounded disabled:opacity-50"
        >
          Xác nhận đăng ký & Tạo mã QR
        </button>
      </div>

      {estimatedMinutes !== null && (
        <p className="text-sm text-blue-700">
          Thời gian sạc ước tính: <strong>{estimatedMinutes} phút</strong>
        </p>
      )}
      {qrResult && <p className="text-sm text-emerald-700 font-medium">{qrResult}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
};
