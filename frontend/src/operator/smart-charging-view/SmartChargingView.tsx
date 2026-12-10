import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BatteryCharging,
  CheckCircle2,
  Clock3,
  PlugZap,
  Power,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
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
  { id: 'HUB_KHTN', label: 'Hub ĐH KHTN' },
  { id: 'HUB_BK', label: 'Hub ĐH Bách Khoa' },
  { id: 'HUB_METRO', label: 'Hub Ga Metro' },
];

function getScheduleStatusMeta(status?: string) {
  switch (status) {
    case 'APPLIED':
      return { label: 'Đã áp dụng', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'PROPOSED':
      return { label: 'Đề xuất mới', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'INSUFFICIENT_PORT':
      return { label: 'Thiếu cổng sạc', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'CONFLICT':
      return { label: 'Xung đột lịch', cls: 'bg-red-50 text-red-700 border-red-200' };
    case 'CANCELLED':
      return { label: 'Đã hủy', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
    default:
      return { label: status || 'Chưa tải', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
  }
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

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
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [savingWeights, setSavingWeights] = useState(false);
  const [togglingAuto, setTogglingAuto] = useState(false);

  const selectedHubLabel = HUB_OPTIONS.find((h) => h.id === hubId)?.label ?? hubId;
  const weightSum = Number((wBattery + wTime).toFixed(2));
  const weightValid = Math.abs(wBattery + wTime - 1.0) <= 1e-6 && wBattery >= 0 && wTime >= 0;
  const statusMeta = getScheduleStatusMeta(schedule?.status);

  const loadProposal = async (targetHub = hubId) => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<
        ApiEnvelope<{ schedule: ChargingScheduleData; items: ScheduleProposalItem[] }>
      >(`/smart-charging/proposal/${encodeURIComponent(targetHub)}`, {}, token);
      if (res.data) {
        setSchedule(res.data.schedule);
        setItems(res.data.items);
        const label = HUB_OPTIONS.find((h) => h.id === targetHub)?.label ?? targetHub;
        setProposalInfo(
          res.data.items.length > 0
            ? `Đã tải ${res.data.items.length} đề xuất sạc ưu tiên cho ${label}.`
            : `Hiện không có phương tiện nào cần lập lịch sạc tại ${label}.`,
        );
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProposal(hubId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleUpdateWeights = async () => {
    setError('');
    if (!weightValid) {
      setError('Tổng trọng số mức pin (wBattery) và thời gian (wTime) phải bằng 1.0 và không âm.');
      return;
    }
    setSavingWeights(true);
    try {
      await apiRequest<ApiEnvelope>(
        '/smart-charging/weights',
        {
          method: 'POST',
          body: JSON.stringify({ wBattery, wTime }),
        },
        token,
      );
      setProposalInfo(`Đã cập nhật trọng số ưu tiên (Pin: ${wBattery}, Thời gian: ${wTime}).`);
      await loadProposal(hubId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingWeights(false);
    }
  };

  const handleRemoveProposalItem = (vehicleId: string) => {
    setItems((prev) => prev.filter((it) => it.vehicleId !== vehicleId));
    setProposalInfo(`Đã loại bỏ xe ${vehicleId} khỏi bảng đề xuất tạm thời.`);
  };

  const handleConfirmAndApply = async () => {
    if (!schedule) return;
    setApplying(true);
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
        setProposalInfo(`Đã áp dụng lịch sạc chính thức (${schedule.scheduleId}) cho ${selectedHubLabel}.`);
      } else {
        setError('Không thể áp dụng lịch sạc do thiếu cổng sạc hoặc xung đột khung giờ.');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setApplying(false);
    }
  };

  const toggleAuto = async () => {
    setError('');
    setTogglingAuto(true);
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
      setProposalInfo(
        `Chế độ lập lịch tự động định kỳ (${intervalMinutes} phút) cho ${selectedHubLabel}: ${next ? 'ĐÃ BẬT' : 'ĐÃ TẮT'}.`,
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setTogglingAuto(false);
    }
  };

  return (
    <section className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Lập lịch sạc thông minh
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Tính điểm ưu tiên sạc cho xe dùng chung theo mức pin & lịch đặt sắp tới, tối ưu phân bổ cổng sạc tại Hub.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Chọn nhà trạm Hub"
            className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            value={hubId}
            onChange={(e) => {
              const next = e.target.value;
              setHubId(next);
              void loadProposal(next);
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
            onClick={() => void loadProposal(hubId)}
            disabled={loading}
            className="h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition shadow-xs inline-flex items-center gap-2 disabled:opacity-60"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Tải bảng đề xuất</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <article className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-500">Phương tiện cần sạc</span>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {items.length} <span className="text-sm font-medium text-slate-500">xe</span>
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <BatteryCharging size={20} />
          </span>
        </article>

        <article className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-500">Trạng thái bảng lịch</span>
            <div className="mt-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${statusMeta.cls}`}
              >
                <Zap size={12} />
                {statusMeta.label}
              </span>
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <PlugZap size={20} />
          </span>
        </article>

        <article className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-500">Tự động lập lịch định kỳ</span>
            <div className="mt-1 text-base font-bold text-slate-900">
              {autoMode ? (
                <span className="text-emerald-700">Đang bật · mỗi {intervalMinutes} phút</span>
              ) : (
                <span className="text-slate-500">Đang tắt</span>
              )}
            </div>
          </div>
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              autoMode ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
            }`}
          >
            <Clock3 size={20} />
          </span>
        </article>
      </div>

      {/* Controls: Priority Weights & Auto-Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <SlidersHorizontal size={16} />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Tiêu chí trọng số ưu tiên</h2>
                <p className="text-xs text-slate-500">Tổng trọng số mức pin và thời gian phải bằng 1.0</p>
              </div>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                weightValid ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
              }`}
            >
              Tổng: {weightSum}
            </span>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 flex-1 min-w-[120px]">
              Trọng số pin (wBattery)
              <input
                type="number"
                step="0.1"
                min="0"
                max="1"
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                value={wBattery}
                onChange={(e) => setWBattery(Number(e.target.value))}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 flex-1 min-w-[120px]">
              Trọng số thời gian (wTime)
              <input
                type="number"
                step="0.1"
                min="0"
                max="1"
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                value={wTime}
                onChange={(e) => setWTime(Number(e.target.value))}
              />
            </label>

            <button
              type="button"
              onClick={() => void handleUpdateWeights()}
              disabled={savingWeights}
              className="h-10 px-4 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-sm font-semibold hover:bg-blue-100 transition disabled:opacity-60"
            >
              {savingWeights ? 'Đang cập nhật...' : 'Cập nhật trọng số'}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-3.5">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Sparkles size={16} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Chế độ tự động lập lịch định kỳ</h2>
              <p className="text-xs text-slate-500">
                Tự động quét mức pin và áp dụng lịch sạc tối ưu cho {selectedHubLabel} theo chu kỳ
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 w-40">
              Chu kỳ chạy (phút)
              <input
                type="number"
                min={5}
                max={120}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                value={intervalMinutes}
                onChange={(e) => setIntervalMinutes(Number(e.target.value))}
              />
            </label>

            <button
              type="button"
              onClick={() => void toggleAuto()}
              disabled={togglingAuto}
              className={`h-10 px-4 rounded-xl text-sm font-semibold transition inline-flex items-center gap-2 disabled:opacity-60 ${
                autoMode
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <Power size={15} />
              <span>{autoMode ? 'Auto-Schedule: ĐANG BẬT' : 'Auto-Schedule: ĐANG TẮT'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200/80 text-sm text-red-700"
        >
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {proposalInfo && !error && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-sm text-emerald-800"
        >
          <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
          <span>{proposalInfo}</span>
        </div>
      )}

      {/* Proposal Table Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Bảng đề xuất phân bổ sạc — {selectedHubLabel}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Danh sách phương tiện được sắp xếp theo điểm ưu tiên giảm dần
            </p>
          </div>
          {schedule && (
            <span className="text-xs text-slate-500 font-mono">
              Mã lịch: <strong className="text-slate-700">{schedule.scheduleId}</strong>
            </span>
          )}
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Đang tính toán bảng đề xuất sạc...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <span className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 inline-flex items-center justify-center">
              <BatteryCharging size={22} />
            </span>
            <p className="text-sm font-medium text-slate-700">
              Không có phương tiện nào cần lập lịch sạc tại {selectedHubLabel}
            </p>
            <p className="text-xs text-slate-500">
              Hãy chọn Hub khác (ví dụ Hub KTX Khu B) hoặc bấm tải lại sau khi có xe pin thấp.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[640px]">
              <thead>
                <tr className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                  <th className="px-5 py-3 text-left">Thứ tự</th>
                  <th className="px-5 py-3 text-left">Xe điện</th>
                  <th className="px-5 py-3 text-left">Cổng sạc gán</th>
                  <th className="px-5 py-3 text-left">Điểm ưu tiên</th>
                  <th className="px-5 py-3 text-left">Khung giờ sạc</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => (
                  <tr key={item.vehicleId} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-3.5">
                      <span className="w-6 h-6 rounded-md bg-blue-50 text-blue-700 inline-flex items-center justify-center text-xs font-bold">
                        #{idx + 1}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{item.vehicleId}</td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium font-mono">
                        <PlugZap size={12} className="text-blue-600" />
                        {item.portId}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5 max-w-[160px]">
                        <span className="font-bold text-blue-700 tabular-nums w-10">
                          {item.priorityScore}
                        </span>
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-blue-600"
                            style={{ width: `${Math.min(100, Math.max(8, item.priorityScore))}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                      {formatClock(item.startTime)} – {formatClock(item.endTime)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveProposalItem(item.vehicleId)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold transition"
                      >
                        <Trash2 size={13} />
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
          <div className="px-5 py-4 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span>Trạng thái hiện tại:</span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${statusMeta.cls}`}
              >
                {statusMeta.label}
              </span>
            </div>

            <button
              type="button"
              disabled={items.length === 0 || schedule.status === 'INSUFFICIENT_PORT' || applying}
              onClick={() => void handleConfirmAndApply()}
              className="h-10 px-5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition shadow-xs disabled:opacity-50 inline-flex items-center gap-2"
            >
              <CheckCircle2 size={16} />
              <span>{applying ? 'Đang áp dụng...' : 'Xác nhận & Áp dụng lịch sạc'}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
