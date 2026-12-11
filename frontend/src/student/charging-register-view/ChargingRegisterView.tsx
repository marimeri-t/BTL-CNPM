import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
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

interface Booking {
  scheduleId: string;
  qrCode: string;
  startTime: string;
  endTime: string;
  hubLabel: string;
  portLabel: string;
  pillar: string;
  portType: string;
  powerOutput: number;
  currentBattery: number;
  targetBattery: number;
}

type Step = 'form' | 'success' | 'order' | 'progress';

const HUB_OPTIONS = [
  { id: 'HUB_KTX_A', label: 'Hub KTX Khu A', distance: '~120m', place: 'Hub KTX Khu A - Sân Đa Năng' },
  { id: 'HUB_KTX_B', label: 'Hub KTX Khu B', distance: '~250m', place: 'Hub KTX Khu B - Sân Đa Năng' },
  { id: 'HUB_BK', label: 'Hub ĐH Bách Khoa', distance: '~1.2km', place: 'Hub ĐH Bách Khoa' },
  { id: 'HUB_METRO', label: 'Hub Ga Metro', distance: '~2.5km', place: 'Hub Ga Metro' },
];

const PORT_TYPES = [
  { id: 'TYPE_2', label: 'AC 7kW Chuẩn' },
  { id: 'FAST_DC', label: 'DC 22kW Nhanh' },
];

const VEHICLE = { id: '59-P1 832.94', name: 'Xe máy điện VinFast Feliz' };

const cancelEndpoint = (scheduleId: string) => `/charging/schedules/${encodeURIComponent(scheduleId)}/cancel`;
const CANCEL_REASONS = ['Thay đổi kế hoạch di chuyển', 'Đặt nhầm giờ hoặc cổng sạc', 'Muốn đổi sang Hub khác', 'Lý do khác'];
const BATTERY_CAPACITY_KWH = 9;

const pad = (n: number) => String(n).padStart(2, '0');
const fmtTime = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
const fmtDuration = (min: number) => {
  if (min < 60) return `${min} phút`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
};
const pillarOf = (p: ChargingPortItem) => {
  const m = p.portNumber.match(/(\d+)/);
  return m ? `Trụ S${m[1].padStart(2, '0')}` : p.portId;
};
const typeLabel = (t: string) => (t === 'FAST_DC' ? 'DC 22kW Nhanh' : 'AC 7kW Tiêu chuẩn');
const pinFromQr = (s: string) => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const n = String(h % 1_000_000).padStart(6, '0');
  return `${n.slice(0, 3)} ${n.slice(3)}`;
};

const Svg: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = 'w-4 h-4', children }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    {children}
  </svg>
);
const ZapIcon = ({ className }: { className?: string }) => (
  <Svg className={className}><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" /></Svg>
);
const ClockIcon = ({ className }: { className?: string }) => (
  <Svg className={className}><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></Svg>
);
const CheckCircleIcon = ({ className }: { className?: string }) => (
  <Svg className={className}><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></Svg>
);
const NavIcon = ({ className }: { className?: string }) => (
  <Svg className={className}><path d="m3 11 19-9-9 19-2-8-8-2z" /></Svg>
);
const PinIcon = ({ className }: { className?: string }) => (
  <Svg className={className}><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z" /><circle cx="12" cy="10" r="3" /></Svg>
);
const CopyIcon = ({ className }: { className?: string }) => (
  <Svg className={className}><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></Svg>
);
const PowerIcon = ({ className }: { className?: string }) => (
  <Svg className={className}><path d="M18.4 6.6a9 9 0 1 1-12.8 0" /><path d="M12 2v10" /></Svg>
);
const InfoIcon = ({ className }: { className?: string }) => (
  <Svg className={className}><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></Svg>
);
const BikeIcon = ({ className }: { className?: string }) => (
  <Svg className={className}><circle cx="5.5" cy="17.5" r="3" /><circle cx="18.5" cy="17.5" r="3" /><path d="M15 6h2l2 5.5M5.5 17.5 9 9h5l2 8.5M9 9 8 6H6" /></Svg>
);

const Card: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => (
  <div className={`bg-white rounded-2xl shadow-sm border border-slate-100 ${className}`}>{children}</div>
);

const SectionTitle: React.FC<{ n: number; title: string; right?: React.ReactNode }> = ({ n, title, right }) => (
  <div className="flex items-center justify-between mb-4">
    <div className="flex items-center gap-2">
      <span className="w-5 h-5 rounded-full bg-blue-700 text-white text-[11px] font-bold flex items-center justify-center">{n}</span>
      <h3 className="font-semibold text-slate-900 text-[15px]">{n === 0 ? '' : title}</h3>
    </div>
    {right}
  </div>
);

const PageTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h1 className="text-[28px] font-bold text-slate-900 mb-6">{children}</h1>
);

const SessionInfo: React.FC<{ booking: Booking; hubPlace: string }> = ({ booking, hubPlace }) => (
  <div className="space-y-2">
    <div className="bg-indigo-50/70 rounded-lg px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] text-slate-500"><PinIcon className="w-3.5 h-3.5 text-blue-700" /> Vị trí & Cổng cắm</div>
      <p className="font-semibold text-slate-900 text-sm mt-0.5">{booking.pillar} - Cổng {booking.portLabel}</p>
      <p className="text-xs text-slate-500">{hubPlace}</p>
    </div>
    <div className="bg-indigo-50/70 rounded-lg px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] text-slate-500"><BikeIcon className="w-3.5 h-3.5 text-blue-700" /> Phương tiện đăng ký</div>
      <p className="font-semibold text-slate-900 text-sm mt-0.5">{VEHICLE.name}</p>
      <p className="text-xs text-slate-500">Biển số: {VEHICLE.id}</p>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="bg-indigo-50/70 rounded-lg px-3 py-2.5">
        <p className="text-[11px] text-slate-500">Bắt đầu sạc</p>
        <p className="font-bold text-slate-900">{fmtTime(booking.startTime)}</p>
        <p className="text-xs text-slate-500">{fmtDate(booking.startTime)}</p>
      </div>
      <div className="bg-indigo-50/70 rounded-lg px-3 py-2.5">
        <p className="text-[11px] text-slate-500">Nhiệt độ đầu sạc</p>
        <p className="font-bold text-emerald-700">34°C - An toàn</p>
        <p className="text-xs text-slate-500">Tự ngắt khi quá 55°C</p>
      </div>
    </div>
  </div>
);

const SuccessView: React.FC<{ booking: Booking; onNext: () => void; onHome: () => void }> = ({ booking, onNext, onHome }) => {
  const kwh = (((booking.targetBattery - booking.currentBattery) / 100) * BATTERY_CAPACITY_KWH).toFixed(1);
  const rows: [React.ReactNode, string, string][] = [
    [<ZapIcon key="a" className="w-3.5 h-3.5" />, 'Cổng sạc', `${booking.pillar} - Cổng ${booking.portLabel} (${typeLabel(booking.portType)})`],
    [<PinIcon key="b" className="w-3.5 h-3.5" />, 'Địa điểm', booking.hubLabel],
    [<ClockIcon key="c" className="w-3.5 h-3.5" />, 'Thời gian sạc', `${fmtTime(booking.startTime)}, ${fmtDate(booking.startTime)}`],
    [<ZapIcon key="d" className="w-3.5 h-3.5" />, 'Nhu cầu sạc', `${booking.currentBattery}% → ${booking.targetBattery}% (~${kwh} kWh)`],
  ];
  return (
    <div className="flex justify-center py-12">
      <Card className="w-full max-w-[320px] p-6 text-center shadow-md">
        <div className="relative mx-auto w-14 h-14 mb-4">
          <div className="w-14 h-14 rounded-xl bg-teal-200 flex items-center justify-center">
            <CheckCircleIcon className="w-7 h-7 text-teal-900" />
          </div>
          <span className="absolute -right-2 -bottom-2 w-6 h-6 rounded-full bg-blue-600 border-2 border-white flex items-center justify-center">
            <ZapIcon className="w-3 h-3 text-white" />
          </span>
        </div>
        <h2 className="text-lg font-bold text-slate-900">Đặt lịch sạc thành công!</h2>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
          Hệ thống đã giữ chỗ cổng sạc cho xe bạn. Vui lòng đến Hub đúng giờ hẹn và cắm sạc vào phương tiện.
        </p>

        <div className="mt-5 bg-indigo-50/70 rounded-xl p-3 text-left">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
            <span className="text-[10px] font-semibold tracking-wide text-slate-500">MÃ ĐẶT LỊCH</span>
            <span className="font-bold text-sm text-slate-900">#{booking.scheduleId}</span>
          </div>
          <div className="space-y-2 pt-2.5">
            {rows.map(([icon, label, value]) => (
              <div key={label} className="flex items-start justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1 text-slate-500 shrink-0 text-blue-700">
                  {icon}
                  <span className="text-slate-500">{label}</span>
                </span>
                <span className="font-semibold text-slate-900 text-right">{value}</span>
              </div>
            ))}
          </div>
        </div>

        <button type="button" onClick={onNext} className="mt-4 w-full py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold">
          Xem tình trạng sạc →
        </button>
        <button type="button" onClick={onHome} className="mt-3 text-xs text-slate-700 hover:underline">
          Quay lại trang chủ
        </button>
      </Card>
    </div>
  );
};

const OrderView: React.FC<{ booking: Booking; hubPlace: string; onCancel: () => void; onTrack: () => void }> = ({
  booking,
  hubPlace,
  onCancel,
  onTrack,
}) => {
  const pin = pinFromQr(booking.qrCode);
  return (
    <>
      <PageTitle>Đơn đặt lịch sạc cá nhân</PageTitle>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-5 items-start max-w-[1000px]">
        <Card className="p-4 max-w-[380px]">
          <div className="flex items-center justify-between bg-indigo-50 rounded-lg px-3 py-2">
            <div>
              <p className="text-[10px] font-semibold text-slate-500">MÃ ĐẶT GIỮ CHỖ</p>
              <p className="font-bold text-blue-700 text-sm">#{booking.scheduleId}</p>
            </div>
            <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 rounded-full px-2 py-0.5">
              <CheckCircleIcon className="w-3 h-3" /> Vé điện tử hợp lệ
            </span>
          </div>

          <div className="flex justify-center py-6">
            <div className="relative p-3 bg-white rounded-xl shadow-md border border-slate-100">
              <QRCodeSVG value={booking.qrCode} size={170} level="H" fgColor="#0f172a" />
              <span className="absolute inset-0 m-auto w-8 h-8 rounded-md bg-blue-700 flex items-center justify-center border-2 border-white">
                <ZapIcon className="w-4 h-4 text-white" />
              </span>
            </div>
          </div>
          <p className="text-center text-[11px] text-slate-500 mb-4">Quét mã QR tại đầu đọc barie vào để mở khóa cổng sạc</p>

          <div className="flex items-center justify-between bg-indigo-50 rounded-lg px-3 py-2.5">
            <div>
              <p className="text-[11px] font-semibold text-slate-700">Mã số PIN / OTP dự phòng</p>
              <p className="text-[10px] text-slate-500">Dùng khi camera nhận diện lỗi</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="bg-white rounded px-3 py-1.5 font-bold text-blue-700 tracking-widest text-lg">{pin}</span>
              <button
                type="button"
                title="Sao chép"
                onClick={() => void navigator.clipboard?.writeText(pin.replace(' ', ''))}
                className="text-slate-500 hover:text-blue-700"
              >
                <CopyIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </Card>

        <div className="space-y-4 max-w-[400px]">
          <Card className="p-4">
            <h3 className="font-semibold text-slate-900 mb-3">Thông tin phiên sạc</h3>
            <SessionInfo booking={booking} hubPlace={hubPlace} />
          </Card>
          <Card className="p-3 space-y-2">
            <button type="button" onClick={onTrack} className="w-full py-2 text-sm text-blue-700 font-semibold hover:bg-indigo-50 rounded-lg">
              Theo dõi tiến trình sạc
            </button>
            <button type="button" onClick={onCancel} className="w-full py-2 text-sm text-red-600 font-semibold flex items-center justify-center gap-1.5 hover:bg-red-50 rounded-lg">
              <PowerIcon className="w-3.5 h-3.5" /> Hủy đơn
            </button>
          </Card>
        </div>
      </div>
    </>
  );
};

const ProgressView: React.FC<{ booking: Booking; hubPlace: string; onStop: () => void }> = ({ booking, hubPlace, onStop }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const start = new Date(booking.startTime).getTime();
  const end = new Date(booking.endTime).getTime();
  const totalMin = Math.max(1, Math.round((end - start) / 60_000));
  const elapsedMin = Math.min(totalMin, Math.max(0, Math.round((now - start) / 60_000)));
  const ratio = elapsedMin / totalMin;
  const battery = Math.round(booking.currentBattery + ratio * (booking.targetBattery - booking.currentBattery));
  const remainMin = totalMin - elapsedMin;

  const totalKwh = ((booking.targetBattery - booking.currentBattery) / 100) * BATTERY_CAPACITY_KWH;
  const chargedKwh = totalKwh * ratio;
  const powerKw = booking.powerOutput * 0.97;
  const amps = Math.round((powerKw * 1000) / 220);

  const R = 88;
  const C = 2 * Math.PI * R;
  const offset = C * (1 - battery / 100);

  const stats = [
    { label: 'Công suất tức thời', value: powerKw.toFixed(1), unit: 'kW', note: '● Dòng tải ổn định', noteClass: 'text-emerald-700' },
    { label: 'Điện áp & Cường độ', value: '220', unit: `V - ${amps}A`, note: 'Chuẩn sạc Type 2 AC', noteClass: 'text-slate-500' },
    {
      label: 'Điện năng nạp',
      value: chargedKwh.toFixed(1),
      unit: `/ ${totalKwh.toFixed(1)} kWh`,
      note: `Đạt ~${Math.round(ratio * 100)}% mức kỳ vọng`,
      noteClass: 'text-slate-500',
    },
  ];

  return (
    <>
      <PageTitle>Theo dõi tiến trình sạc</PageTitle>
      <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-start">
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-semibold tracking-wide text-slate-500">TRẠNG THÁI DUNG LƯỢNG</p>
                <h3 className="font-semibold text-slate-900">Tiến độ nạp điện trực tiếp</h3>
              </div>
              <span className="flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-indigo-50 rounded px-2 py-1">
                <ZapIcon className="w-3 h-3" /> Sạc nhanh AC
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-6 mt-4">
              <div className="relative w-[200px] h-[200px] shrink-0">
                <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
                  <circle cx="100" cy="100" r={R} fill="none" stroke="#dbe4ff" strokeWidth="14" />
                  <circle
                    cx="100" cy="100" r={R} fill="none" stroke="#2563eb" strokeWidth="14" strokeLinecap="round"
                    strokeDasharray={C} strokeDashoffset={offset}
                    style={{ transition: 'stroke-dashoffset .6s ease' }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[10px] font-semibold text-slate-500">MỨC PIN HIỆN TẠI</span>
                  <span className="text-5xl font-bold text-slate-900 leading-none">
                    {battery}<span className="text-2xl text-blue-600">%</span>
                  </span>
                  <span className="mt-1 text-[11px] text-slate-500 bg-indigo-50 rounded-full px-2 py-0.5">⚑ Mục tiêu {booking.targetBattery}%</span>
                </div>
              </div>

              <div className="flex-1 min-w-[180px] space-y-3">
                <div className="flex items-center gap-3 bg-indigo-50/70 rounded-xl p-3">
                  <span className="w-9 h-9 rounded-lg bg-white flex items-center justify-center text-blue-700"><ClockIcon className="w-4 h-4" /></span>
                  <div>
                    <p className="text-[11px] text-slate-500">Thời gian đã sạc</p>
                    <p className="font-bold text-slate-900">{elapsedMin} phút</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-indigo-50/70 rounded-xl p-3">
                  <span className="w-9 h-9 rounded-lg bg-white flex items-center justify-center text-emerald-700"><ClockIcon className="w-4 h-4" /></span>
                  <div>
                    <p className="text-[11px] text-slate-500">Dự kiến đầy lúc</p>
                    <p className="font-bold text-emerald-700">
                      {fmtTime(booking.endTime)} <span className="text-xs font-normal text-slate-500">(còn {remainMin} phút)</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex justify-between text-[11px] mb-1.5">
                <span className="text-slate-500">Bắt đầu ({booking.currentBattery}%)</span>
                <span className="font-semibold text-blue-700">Hiện tại ({battery}%)</span>
                <span className="text-emerald-700 font-medium">Mục tiêu ({booking.targetBattery}%)</span>
              </div>
              <div className="relative h-2 rounded-full bg-indigo-100">
                <div className="h-2 rounded-full bg-blue-700" style={{ width: `${battery}%`, transition: 'width .6s ease' }} />
                <span className="absolute -top-0.5 w-0.5 h-3 bg-emerald-700" style={{ left: `${booking.targetBattery}%` }} />
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {stats.map((s) => (
              <Card key={s.label} className="p-4">
                <p className="text-[11px] text-slate-600 font-medium">{s.label}</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {s.value} <span className="text-sm font-medium text-slate-500">{s.unit}</span>
                </p>
                <p className={`mt-1 text-[11px] ${s.noteClass}`}>{s.note}</p>
              </Card>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <h3 className="font-semibold text-slate-900 mb-3">Thông tin phiên sạc</h3>
            <SessionInfo booking={booking} hubPlace={hubPlace} />
          </Card>
          <Card className="p-4">
            <h3 className="font-semibold text-slate-900 mb-3">Tác vụ điều khiển</h3>
            <button
              type="button"
              onClick={onStop}
              className="w-full py-2 rounded-lg bg-indigo-50 text-red-600 text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-red-50"
            >
              <PowerIcon className="w-3.5 h-3.5" /> Dừng sạc từ xa
            </button>
            <div className="mt-3 flex gap-2 bg-indigo-50/70 rounded-lg p-3 text-xs text-slate-600">
              <InfoIcon className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900">Văn hóa di chuyển xanh</p>
                <p className="mt-0.5 leading-relaxed">
                  Vui lòng di chuyển xe khỏi trụ sạc trong vòng <strong>15 phút</strong> sau khi pin đầy để nhường vị trí cho sinh viên khác.
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
};

const CancelDialog: React.FC<{
  booking: Booking;
  loading: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}> = ({ booking, loading, error, onClose, onConfirm }) => {
  const [reason, setReason] = useState(CANCEL_REASONS[0]);
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onClick={loading ? undefined : onClose}>
      <div role="dialog" aria-modal="true" className="w-full max-w-[380px] bg-white rounded-2xl shadow-xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
            <PowerIcon className="w-5 h-5" />
          </span>
          <div>
            <h3 className="font-bold text-slate-900">Hủy lịch sạc?</h3>
            <p className="text-xs text-slate-500">Mã lịch #{booking.scheduleId}</p>
          </div>
        </div>

        <p className="mt-3 text-sm text-slate-600 leading-relaxed">
          Lịch sạc tại <strong>{booking.hubLabel}</strong> ({booking.pillar} - Cổng {booking.portLabel}) lúc{' '}
          <strong>{fmtTime(booking.startTime)}, {fmtDate(booking.startTime)}</strong> sẽ bị hủy và cổng sạc được nhả cho sinh viên khác.
        </p>

        <fieldset className="mt-3 space-y-1.5" disabled={loading}>
          <legend className="text-xs font-semibold text-slate-700 mb-1">Lý do hủy</legend>
          {CANCEL_REASONS.map((r) => (
            <label key={r} className={`flex items-center gap-2 text-sm rounded-lg px-3 py-2 cursor-pointer ${reason === r ? 'bg-indigo-50 text-blue-700 font-medium' : 'text-slate-600 hover:bg-slate-50'}`}>
              <input type="radio" name="cancel-reason" className="accent-blue-700" checked={reason === r} onChange={() => setReason(r)} />
              {r}
            </label>
          ))}
        </fieldset>

        {error && <p className="mt-3 text-xs text-red-600">{error}</p>}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" disabled={loading} onClick={onClose} className="py-2.5 rounded-lg bg-indigo-50 text-slate-700 text-sm font-semibold hover:bg-indigo-100 disabled:opacity-50">
            Giữ lịch
          </button>
          <button type="button" disabled={loading} onClick={() => onConfirm(reason)} className="py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-60">
            {loading ? 'Đang hủy...' : 'Xác nhận hủy'}
          </button>
        </div>
      </div>
    </div>
  );
};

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
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCancel, setShowCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const hub = HUB_OPTIONS.find((h) => h.id === hubId) ?? HUB_OPTIONS[0];

  const searchPorts = async (targetHub = hubId, targetType = portType) => {
    if (!token) return;
    setError('');
    try {
      const qs = new URLSearchParams({ hubId: targetHub });
      if (targetType) qs.set('portType', targetType);
      const res = await apiRequest<ApiEnvelope<ChargingPortItem[]>>(`/charging/ports?${qs.toString()}`, {}, token);
      const list = res.data ?? [];
      setPorts(list);
      setPortId(list.length > 0 ? list[0].portId : '');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    void searchPorts(hubId, portType);

  }, [token]);

  useEffect(() => {
    if (!portId || targetBattery <= currentBattery) {
      setEstimatedMinutes(null);
      return;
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

  }, [portId, currentBattery, targetBattery]);

  const handleRegister = async () => {
    if (!portId) {
      setError('Không có cổng sạc khả dụng để đăng ký.');
      return;
    }
    if (targetBattery <= currentBattery) {
      setError('Mức pin mục tiêu phải lớn hơn mức pin hiện tại.');
      return;
    }
    setError('');
    const selected = ports.find((p) => p.portId === portId);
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
        setBooking({
          scheduleId: res.data.schedule.scheduleId,
          qrCode: res.data.qrCode,
          startTime: res.data.schedule.startTime,
          endTime: res.data.schedule.endTime,
          hubLabel: hub.label,
          portLabel: selected?.portNumber ?? portId,
          pillar: selected ? pillarOf(selected) : portId,
          portType: selected?.portType ?? portType,
          powerOutput: selected?.powerOutput ?? 7,
          currentBattery,
          targetBattery,
        });
        setNotice('');
        setStep('success');
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const backToForm = () => {
    setStep('form');
    setBooking(null);
    void searchPorts(hubId, portType);
  };

  const handleCancelSchedule = async (reason: string) => {
    if (!booking) return;
    setCancelling(true);
    setCancelError('');
    try {
      await apiRequest<ApiEnvelope<unknown>>(
        cancelEndpoint(booking.scheduleId),
        { method: 'POST', body: JSON.stringify({ reason }) },
        token,
      );
      const id = booking.scheduleId;
      setShowCancel(false);
      backToForm();
      setNotice(`Đã hủy lịch sạc #${id}. Cổng sạc đã được nhả cho sinh viên khác.`);
    } catch (err) {
      setCancelError((err as Error).message || 'Hủy lịch thất bại, vui lòng thử lại.');
    } finally {
      setCancelling(false);
    }
  };

  const openCancel = () => {
    setCancelError('');
    setShowCancel(true);
  };

    if (step !== 'form' && booking) {
    const view =
      step === 'success' ? (
        <SuccessView booking={booking} onNext={() => setStep('order')} onHome={backToForm} />
      ) : step === 'order' ? (
        <OrderView booking={booking} hubPlace={hub.place} onCancel={openCancel} onTrack={() => setStep('progress')} />
      ) : (
        <ProgressView booking={booking} hubPlace={hub.place} onStop={backToForm} />
      );
    return (
      <>
        {view}
        {showCancel && (
          <CancelDialog
            booking={booking}
            loading={cancelling}
            error={cancelError}
            onClose={() => setShowCancel(false)}
            onConfirm={(r) => void handleCancelSchedule(r)}
          />
        )}
      </>
    );
  }

    const inputCls = 'w-full bg-indigo-50 rounded-lg px-3 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-300';

  return (
    <section>
      <PageTitle>Đăng ký lịch sạc điện cho xe cá nhân</PageTitle>
      {notice && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4" /> {notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-700 hover:underline text-xs font-semibold">Đóng</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                <div className="space-y-4">
          <Card className="p-5">
            <SectionTitle
              n={1}
              title="Chọn điểm sạc (Hub)"
              right={
                <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <NavIcon className="w-3 h-3" /> Cách bạn {hub.distance}
                </span>
              }
            />
            <select
              className={inputCls}
              value={hubId}
              onChange={(e) => {
                setHubId(e.target.value);
                void searchPorts(e.target.value, portType);
              }}
            >
              {HUB_OPTIONS.map((h) => (
                <option key={h.id} value={h.id}>{h.label}</option>
              ))}
            </select>
          </Card>

          <Card className="p-5">
            <SectionTitle n={2} title="Chọn loại cổng sạc" />
            <div className="grid grid-cols-2 gap-2 max-w-[300px]">
              {PORT_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setPortType(t.id);
                    void searchPorts(hubId, t.id);
                  }}
                  className={`py-2 rounded-md text-xs font-semibold ${
                    portType === t.id ? 'bg-blue-700 text-white' : 'bg-indigo-50 text-slate-600 hover:bg-indigo-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="mt-5">
              <SectionTitle n={3} title="Danh sách cổng sạc khả dụng" right={<span className="text-[11px] text-slate-500">Nhấn để chọn cổng</span>} />
              {ports.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">Hết cổng sạc rảnh</p>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {ports.map((p) => {
                    const active = p.portId === portId;
                    return (
                      <button
                        key={p.portId}
                        type="button"
                        onClick={() => setPortId(p.portId)}
                        className={`text-left rounded-xl p-3 border-2 transition ${
                          active ? 'border-blue-700 bg-blue-50/60' : 'border-transparent bg-indigo-50/70 hover:bg-indigo-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`font-semibold text-sm ${active ? 'text-blue-700' : 'text-slate-800'}`}>Cổng {p.portNumber}</span>
                          {active ? (
                            <span className="flex items-center gap-1 text-[10px] font-semibold text-white bg-blue-700 rounded px-1.5 py-0.5">
                              <span className="w-1.5 h-1.5 bg-white rounded-full" /> Đang chọn
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 rounded px-1.5 py-0.5">Trống</span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-2 text-[11px] text-slate-500">
                          <span className="flex items-center gap-1">
                            <ZapIcon className="w-3 h-3 text-blue-600" /> {p.powerOutput}kW {p.portType === 'FAST_DC' ? 'Nhanh' : 'Tiêu chuẩn'}
                          </span>
                          <span className={active ? 'text-blue-700 font-semibold' : ''}>{pillarOf(p)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        </div>

                <Card className="p-5">
          <SectionTitle n={4} title="Chọn ngày & khung giờ sạc" />
          <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày sạc</label>
          <input type="date" className={inputCls} value={dateLocal} onChange={(e) => setDateLocal(e.target.value)} />

          <label className="block text-xs font-semibold text-slate-700 mt-4 mb-1">Thời gian bắt đầu sạc</label>
          <input type="time" className={inputCls} value={timeLocal} onChange={(e) => setTimeLocal(e.target.value)} />
          <p className="text-[11px] text-slate-500 mt-1">Giữ chỗ tự động 15 phút từ giờ bắt đầu</p>

          <hr className="my-5 border-slate-100" />

          <SectionTitle n={5} title="Mức pin & Nhu cầu sạc" />
          <div className="grid grid-cols-2 gap-5">
            <div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Mức pin hiện tại:</span>
                <span className="font-bold text-sm text-slate-900">{currentBattery}%</span>
              </div>
              <input
                type="range" min={0} max={99} value={currentBattery}
                onChange={(e) => setCurrentBattery(Number(e.target.value))}
                className="w-full mt-1 accent-blue-700"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Mục tiêu nạp đầy:</span>
                <span className="font-bold text-sm text-blue-700">{targetBattery}%</span>
              </div>
              <input
                type="range" min={1} max={100} value={targetBattery}
                onChange={(e) => setTargetBattery(Number(e.target.value))}
                className="w-full mt-1 accent-blue-700"
              />
            </div>
          </div>

          {estimatedMinutes !== null && (
            <p className="mt-2 flex items-center gap-1 text-[11px] text-emerald-700">
              <ZapIcon className="w-3 h-3" /> Dự kiến thời gian sạc: ~{fmtDuration(estimatedMinutes)}
            </p>
          )}
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

          <div className="mt-8 grid grid-cols-[1fr_2fr] gap-3">
            <button
              type="button"
              onClick={() => {
                setCurrentBattery(30);
                setTargetBattery(90);
                setError('');
              }}
              className="py-3 rounded-lg bg-indigo-50 text-slate-700 text-sm font-semibold hover:bg-indigo-100"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              disabled={!portId}
              onClick={() => void handleRegister()}
              className="py-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircleIcon className="w-4 h-4" /> Xác nhận đặt lịch sạc
            </button>
          </div>
        </Card>
      </div>
    </section>
  );
};
