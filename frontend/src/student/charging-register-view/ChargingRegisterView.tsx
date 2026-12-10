import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BatteryCharging,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  MapPin,
  PlugZap,
  QrCode,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';
import { QrCodeSvg } from '../reservation-view/M3Primitives';

interface ChargingPortItem {
  portId: string;
  portNumber: string;
  hubId: string;
  portType: string;
  powerOutput: number;
  status: string;
}

interface RegistrationSuccessData {
  scheduleId: string;
  qrCode: string;
  startTime: string;
  endTime: string;
  hubLabel: string;
  portLabel: string;
  vehicleId: string;
}

const HUB_OPTIONS = [
  { id: 'HUB_KTX_A', label: 'Hub KTX Khu A' },
  { id: 'HUB_KTX_B', label: 'Hub KTX Khu B' },
  { id: 'HUB_KHTN', label: 'Hub ĐH KHTN' },
  { id: 'HUB_BK', label: 'Hub ĐH Bách Khoa' },
  { id: 'HUB_METRO', label: 'Hub Ga Metro' },
];

const PORT_TYPES = [
  { value: '', label: 'Tất cả chuẩn sạc' },
  { value: 'TYPE_2', label: 'TYPE_2 (7.4 kW)' },
  { value: 'FAST_DC', label: 'FAST_DC (22 kW)' },
];

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      });
}

export const ChargingRegisterView: React.FC = () => {
  const { token } = useAuth();
  const [step, setStep] = useState<Step>('form');
  const [booking, setBooking] = useState<Booking | null>(null);

  const [hubId, setHubId] = useState('HUB_KTX_B');
  const [portType, setPortType] = useState('TYPE_2');
  const [ports, setPorts] = useState<ChargingPortItem[]>([]);
  const [portId, setPortId] = useState('');
  const [currentBattery, setCurrentBattery] = useState(30);
  const [targetBattery, setTargetBattery] = useState(90);
  const [dateLocal, setDateLocal] = useState(() => {
    const d = new Date(Date.now() + 5 * 60_000);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  const [timeLocal, setTimeLocal] = useState(() => {
    const d = new Date(Date.now() + 5 * 60_000);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | null>(null);
  const [registration, setRegistration] = useState<RegistrationSuccessData | null>(null);
  const [copiedQr, setCopiedQr] = useState(false);
  const [loadingPorts, setLoadingPorts] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const selectedHubLabel = HUB_OPTIONS.find((h) => h.id === hubId)?.label ?? hubId;
  const selectedPort = ports.find((p) => p.portId === portId) ?? null;
  const batteryDelta = Math.max(0, targetBattery - currentBattery);

  const searchPorts = async (targetHub = hubId, targetType = portType) => {
    if (!token) return;
    setLoadingPorts(true);
    setError('');
    try {
      const qs = new URLSearchParams({ hubId: targetHub });
      if (targetType) qs.set('portType', targetType);
      const res = await apiRequest<ApiEnvelope<ChargingPortItem[]>>(`/charging/ports?${qs.toString()}`, {}, token);
      const list = res.data ?? [];
      setPorts(list);
      if (list.length > 0) {
        setPortId((prev) => (list.some((p) => p.portId === prev) ? prev : list[0].portId));
      } else {
        setPortId('');
      }
      setEstimatedMinutes(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoadingPorts(false);
    }
  };

  useEffect(() => {
    void searchPorts(hubId, portType);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleCalculateTime = async () => {
    if (!portId) return;
    setCalculating(true);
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
    } finally {
      setCalculating(false);
    }
    const t = setTimeout(async () => {
      try {
        const res = await apiRequest<ApiEnvelope<{ durationMinutes: number }>>(
          '/charging/calculate',
          { method: 'POST', body: JSON.stringify({ currentBattery, targetBattery, portId }) },
          token,
        );
        setEstimatedMinutes(res.data?.durationMinutes ?? null);
      } catch (err) {
        setError((err as Error).message);
      }
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portId, currentBattery, targetBattery]);

  const handleRegister = async () => {
    if (!portId) {
      setError('Không có cổng sạc khả dụng để đăng ký.');
      return;
    }
    setSubmitting(true);
    setError('');
    setRegistration(null);
    try {
      const startIso = new Date(`${dateLocal}T${timeLocal}`).toISOString();
      const res = await apiRequest<
        ApiEnvelope<{ qrCode: string; schedule: { scheduleId: string; startTime: string; endTime: string } }>
      >(
        '/charging/register',
        {
          method: 'POST',
          body: JSON.stringify({ vehicleId: VEHICLE.id, hubId, portId, currentBattery, targetBattery, startTime: startIso }),
        },
        token,
      );
      if (res.data) {
        setRegistration({
          scheduleId: res.data.schedule.scheduleId,
          qrCode: res.data.qrCode,
          startTime: res.data.schedule.startTime,
          endTime: res.data.schedule.endTime,
          hubLabel: selectedHubLabel,
          portLabel: selectedPort
            ? `${selectedPort.portNumber} (${selectedPort.portId}) · ${selectedPort.portType} ${selectedPort.powerOutput} kW`
            : portId,
          vehicleId: vehicleId.trim() || 'PERSONAL_EV',
        });
        await searchPorts(hubId, portType);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyQr = () => {
    if (!registration?.qrCode) return;
    void navigator.clipboard?.writeText(registration.qrCode);
    setCopiedQr(true);
    window.setTimeout(() => setCopiedQr(false), 1800);
  };

  return (
    <section className="space-y-5">
      {/* Page Heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Đăng ký sạc xe điện cá nhân
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Chọn trạm Hub, chuẩn sạc phù hợp và đặt trước khung giờ sạc kèm mã QR check-in tại trụ.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void searchPorts(hubId, portType)}
          disabled={loadingPorts}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition shadow-xs disabled:opacity-60"
        >
          <RefreshCw size={15} className={loadingPorts ? 'animate-spin text-blue-600' : 'text-slate-500'} />
          <span>Làm mới cổng sạc</span>
        </button>
      </div>

      {/* Main 2-column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(310px,0.95fr)] gap-5 items-start">
        {/* Left: Configuration Form */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-6">
          {/* Step 1: Hub & Port Type */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-bold">
                1
              </span>
              <h2 className="text-base font-semibold text-slate-900">Chọn trạm Hub & chuẩn kết nối</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={14} className="text-blue-600" />
                  Nhà trạm Hub
                </span>
                <select
                  className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  value={hubId}
                  onChange={(e) => {
                    const nextHub = e.target.value;
                    setHubId(nextHub);
                    void searchPorts(nextHub, portType);
                  }}
                >
                  {HUB_OPTIONS.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <PlugZap size={14} className="text-blue-600" />
                  Chuẩn kết nối
                </span>
                <select
                  className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  value={portType}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setPortType(nextType);
                    void searchPorts(hubId, nextType);
                  }}
                >
                  {PORT_TYPES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Port Cards */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Cổng sạc khả dụng tại {selectedHubLabel}</span>
                <span>{ports.length} cổng sẵn sàng</span>
              </div>

              {loadingPorts ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center text-sm text-slate-500">
                  Đang tải danh sách cổng sạc...
                </div>
              ) : ports.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center space-y-1">
                  <p className="text-sm font-medium text-slate-700">
                    Hiện hết cổng sạc phù hợp tại {selectedHubLabel}
                  </p>
                  <p className="text-xs text-slate-500">
                    Vui lòng chọn chuẩn sạc khác hoặc chuyển sang nhà trạm Hub lân cận.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ports.map((p) => {
                    const isSelected = p.portId === portId;
                    return (
                      <button
                        key={p.portId}
                        type="button"
                        onClick={() => {
                          setPortId(p.portId);
                          setEstimatedMinutes(null);
                        }}
                        className={`text-left p-3.5 rounded-xl border transition flex items-start justify-between gap-3 ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-100'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-slate-900">
                              Trụ {p.portNumber}
                            </span>
                            <span className="text-xs text-slate-400 font-mono">{p.portId}</span>
                          </div>
                          <div className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                            <Zap size={12} className="text-blue-600" />
                            <span>
                              {p.portType} · <strong>{p.powerOutput} kW</strong>
                            </span>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold shrink-0">
                          {isSelected ? <Check size={11} /> : <span>•</span>}
                          Sẵn sàng
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <hr className="border-slate-100" />

          {/* Step 2: Vehicle & Battery Details */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-bold">
                2
              </span>
              <h2 className="text-base font-semibold text-slate-900">Thông tin xe & mức pin mong muốn</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                <span>Biển số / Mã xe cá nhân</span>
                <input
                  className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  placeholder="VD: 59-MD1-123.45"
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock size={14} className="text-blue-600" />
                  Thời gian bắt đầu sạc
                </span>
                <input
                  type="datetime-local"
                  className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  value={startTimeLocal}
                  onChange={(e) => setStartTimeLocal(e.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                <span>Pin hiện tại (%)</span>
                <input
                  type="number"
                  min={0}
                  max={99}
                  className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  value={currentBattery}
                  onChange={(e) => {
                    setCurrentBattery(Number(e.target.value));
                    setEstimatedMinutes(null);
                  }}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                <span>Pin mục tiêu (%)</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  value={targetBattery}
                  onChange={(e) => {
                    setTargetBattery(Number(e.target.value));
                    setEstimatedMinutes(null);
                  }}
                />
              </label>
            </div>

            {/* Battery Range Preview Bar */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                  <BatteryCharging size={14} className="text-emerald-600" />
                  Mức pin cần nạp thêm
                </span>
                <span className="font-semibold text-slate-900">
                  {currentBattery}% → {targetBattery}%{' '}
                  <span className="text-emerald-700">(+{batteryDelta}%)</span>
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-200/80 overflow-hidden relative">
                <div
                  className="h-full bg-slate-400 rounded-l-full absolute left-0 top-0"
                  style={{ width: `${Math.min(100, Math.max(0, currentBattery))}%` }}
                />
                <div
                  className="h-full bg-emerald-500 absolute top-0 transition-all"
                  style={{
                    left: `${Math.min(100, Math.max(0, currentBattery))}%`,
                    width: `${Math.min(100 - Math.max(0, currentBattery), batteryDelta)}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200/80 text-sm text-red-700"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Right: Summary, Actions & QR Ticket */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Tóm tắt lịch sạc</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
                Xe cá nhân
              </span>
            </div>

            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Trạm Hub</dt>
                <dd className="font-medium text-slate-900">{selectedHubLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Cổng sạc</dt>
                <dd className="font-medium text-slate-900">
                  {selectedPort
                    ? `Trụ ${selectedPort.portNumber} (${selectedPort.powerOutput} kW)`
                    : 'Chưa chọn'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Biển số / Mã xe</dt>
                <dd className="font-medium text-slate-900">{vehicleId.trim() || 'PERSONAL_EV'}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-1.5">
                <dt className="text-slate-500">Thời gian ước tính</dt>
                <dd className="font-semibold text-blue-700">
                  {estimatedMinutes !== null ? `${estimatedMinutes} phút` : 'Bấm tính để ước lượng'}
                </dd>
              </div>
            </dl>

            {estimatedMinutes !== null && (
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-blue-50 border border-blue-100 text-sm text-blue-800">
                <Clock3 size={16} className="text-blue-600 shrink-0" />
                <span>
                  Dự kiến sạc từ {currentBattery}% lên {targetBattery}% mất khoảng{' '}
                  <strong>{estimatedMinutes} phút</strong>.
                </span>
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                disabled={!portId || calculating}
                onClick={() => void handleCalculateTime()}
                className="w-full h-10 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <Clock3 size={15} className="text-blue-600" />
                <span>{calculating ? 'Đang tính toán...' : 'Tính thời gian sạc dự kiến'}</span>
              </button>

              <button
                type="button"
                disabled={!portId || submitting}
                onClick={() => void handleRegisterCharging()}
                className="w-full h-11 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition shadow-xs disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <QrCode size={16} />
                <span>{submitting ? 'Đang tạo lịch sạc...' : 'Xác nhận đăng ký & Tạo mã QR'}</span>
              </button>
            </div>
          </div>

          {/* Success QR Card */}
          {registration && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-sm space-y-4">
              <div className="flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={18} />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-emerald-900">Đăng ký lịch sạc thành công!</h3>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    Quét mã QR dưới đây tại trụ sạc để bắt đầu phiên sạc.
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl p-4 border border-emerald-100 flex flex-col items-center gap-3">
                <QrCodeSvg seed={registration.qrCode} size="md" />
                <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 text-xs">
                  <code className="text-slate-700 font-mono truncate">{registration.qrCode}</code>
                  <button
                    type="button"
                    onClick={handleCopyQr}
                    className="inline-flex items-center gap-1 text-blue-600 font-semibold shrink-0 hover:text-blue-700"
                  >
                    {copiedQr ? <Check size={13} /> : <Copy size={13} />}
                    {copiedQr ? 'Đã chép' : 'Chép'}
                  </button>
                </div>
              </div>

              <div className="text-xs text-emerald-900/90 space-y-1">
                <div>
                  Mã lịch: <strong className="font-mono">{registration.scheduleId}</strong>
                </div>
                <div>
                  Vị trí: <strong>{registration.hubLabel}</strong> · {registration.portLabel}
                </div>
                <div>
                  Khung giờ: <strong>{formatDateTime(registration.startTime)}</strong> →{' '}
                  <strong>{formatDateTime(registration.endTime)}</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
