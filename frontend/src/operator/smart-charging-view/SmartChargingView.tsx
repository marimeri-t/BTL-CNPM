import React, { useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';

interface ScheduleProposalItem {
  vehicleId: string;
  portId: string;
  priorityScore: number;
  startTime: string;
  endTime: string;
}

interface ChargingScheduleData {
  scheduleId: string;
  hubId: string;
  vehicleId: string;
  portId: string;
  status: string;
  startTime: string;
  endTime: string;
}

const HUB_OPTIONS = [
  { id: 'HUB_KTX_A', label: 'Hub KTX Khu A' },
  { id: 'HUB_KTX_B', label: 'Hub KTX Khu B' },
  { id: 'HUB_BK', label: 'Hub ĐH Bách Khoa' },
  { id: 'HUB_METRO', label: 'Hub Ga Metro' },
];

export const SmartChargingView: React.FC = () => {
  const { token } = useAuth();
  const [hubId, setHubId] = useState('HUB_KTX_A');
  const [wBattery, setWBattery] = useState(0.6);
  const [wTime, setWTime] = useState(0.4);
  const [autoMode, setAutoMode] = useState(false);
  const [intervalMinutes, setIntervalMinutes] = useState(15);
  const [schedule, setSchedule] = useState<ChargingScheduleData | null>(null);
  const [items, setItems] = useState<ScheduleProposalItem[]>([]);
  const [proposalInfo, setProposalInfo] = useState('');
  const [error, setError] = useState('');

  const loadProposal = async (targetHub = hubId) => {
    setError('');
    try {
      const res = await apiRequest<
        ApiEnvelope<{ schedule: ChargingScheduleData; items: ScheduleProposalItem[] }>
      >(`/smart-charging/proposal/${encodeURIComponent(targetHub)}`, {}, token);
      if (res.data) {
        setSchedule(res.data.schedule);
        setItems(res.data.items);
        setProposalInfo(
          `Đã tải ${res.data.items.length} đề xuất sạc ưu tiên cho ${targetHub} (Trạng thái: ${res.data.schedule.status}).`,
        );
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleUpdateWeights = async () => {
    setError('');
    if (Math.abs(wBattery + wTime - 1.0) > 1e-6) {
      setError('Tổng trọng số wBattery + wTime phải bằng 1.0');
      return;
    }
    try {
      await apiRequest<ApiEnvelope>(
        '/smart-charging/weights',
        {
          method: 'POST',
          body: JSON.stringify({ wBattery, wTime }),
        },
        token,
      );
      setProposalInfo(`Đã cập nhật trọng số (Pin: ${wBattery}, Thời gian: ${wTime}).`);
      await loadProposal(hubId);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRemoveProposalItem = (vehicleId: string) => {
    setItems((prev) => prev.filter((it) => it.vehicleId !== vehicleId));
    setProposalInfo(`Đã loại bỏ xe ${vehicleId} khỏi bảng đề xuất tạm thời.`);
  };

  const handleConfirmAndApply = async () => {
    if (!schedule) return;
    setError('');
    try {
      const res = await apiRequest<ApiEnvelope>(
        '/smart-charging/apply',
        {
          method: 'POST',
          body: JSON.stringify({ schedule }),
        },
        token,
      );
      if (res.success) {
        setSchedule({ ...schedule, status: 'APPLIED' });
        setProposalInfo(`Đã áp dụng lịch sạc chính thức (${schedule.scheduleId}).`);
      } else {
        setError('Không thể áp dụng lịch sạc do thiếu cổng sạc hoặc xung đột.');
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toggleAuto = async () => {
    setError('');
    const next = !autoMode;
    try {
      await apiRequest(
        '/smart-charging/auto-mode',
        {
          method: 'POST',
          body: JSON.stringify({ enabled: next, intervalMinutes, hubId }),
        },
        token,
      );
      setAutoMode(next);
      setProposalInfo(`Chế độ lập lịch tự động định kỳ (${intervalMinutes} phút): ${next ? 'BẬT' : 'TẮT'}.`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <section className="p-5 border rounded-xl bg-white shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Lập lịch sạc thông minh (Module 7)</h2>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="border px-3 py-1.5 rounded text-sm"
            value={hubId}
            onChange={(e) => setHubId(e.target.value)}
          >
            {HUB_OPTIONS.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void loadProposal(hubId)}
            className="px-3 py-1.5 bg-slate-800 text-white rounded text-sm"
          >
            Tải bảng đề xuất
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 border rounded-lg bg-slate-50 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <label>
            wBattery:
            <input
              type="number"
              step="0.1"
              min="0"
              max="1"
              className="ml-1 w-20 border px-2 py-1 rounded bg-white"
              value={wBattery}
              onChange={(e) => setWBattery(Number(e.target.value))}
            />
          </label>
          <label>
            wTime:
            <input
              type="number"
              step="0.1"
              min="0"
              max="1"
              className="ml-1 w-20 border px-2 py-1 rounded bg-white"
              value={wTime}
              onChange={(e) => setWTime(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            onClick={() => void handleUpdateWeights()}
            className="px-3 py-1 bg-indigo-600 text-white rounded"
          >
            Cập nhật trọng số
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <label>
            Chu kỳ (phút):
            <input
              type="number"
              min={5}
              max={120}
              className="ml-1 w-16 border px-2 py-1 rounded bg-white"
              value={intervalMinutes}
              onChange={(e) => setIntervalMinutes(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            onClick={() => void toggleAuto()}
            className={`px-3 py-1 rounded text-white ${autoMode ? 'bg-teal-600' : 'bg-slate-600'}`}
          >
            Auto-Schedule: {autoMode ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b text-left text-slate-600">
                <th className="py-2 pr-3">Xe điện</th>
                <th className="py-2 pr-3">Cổng sạc</th>
                <th className="py-2 pr-3">Điểm ưu tiên</th>
                <th className="py-2 pr-3">Khung giờ</th>
                <th className="py-2">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.vehicleId} className="border-b">
                  <td className="py-2 pr-3 font-medium">{item.vehicleId}</td>
                  <td className="py-2 pr-3">{item.portId}</td>
                  <td className="py-2 pr-3 font-semibold text-indigo-700">{item.priorityScore}</td>
                  <td className="py-2 pr-3">
                    {new Date(item.startTime).toLocaleTimeString()} -{' '}
                    {new Date(item.endTime).toLocaleTimeString()}
                  </td>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => handleRemoveProposalItem(item.vehicleId)}
                      className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded"
                    >
                      Xóa đề xuất
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {schedule && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-sm text-slate-600">
            Trạng thái lịch: <strong>{schedule.status}</strong>
          </span>
          <button
            type="button"
            disabled={items.length === 0 || schedule.status === 'INSUFFICIENT_PORT'}
            onClick={() => void handleConfirmAndApply()}
            className="px-4 py-1.5 bg-emerald-600 text-white rounded disabled:opacity-50"
          >
            Xác nhận & Áp dụng lịch sạc
          </button>
        </div>
      )}

      {proposalInfo && <p className="text-sm text-emerald-700">{proposalInfo}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
};
