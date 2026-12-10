import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bike,
  CheckCircle2,
  MapPin,
  Navigation,
  RefreshCw,
  Smartphone,
  SquareParking,
  WifiOff,
  Wrench,
  Zap,
} from 'lucide-react';
import type {
  ChargingPortItem,
  HubDetails,
  MonitoringTab,
  ParkingSlotItem,
  VehicleItem,
} from './types';

interface Props {
  hubId: string;
  hubName: string;
  details: HubDetails | null;
  activeTab: MonitoringTab;
  loading: boolean;
  error: string;
  onBack: () => void;
  onTabChanged: (hubId: string, tabType: MonitoringTab) => void;
}

const HUB_ADDRESSES: Record<string, string> = {
  HUB_KTX_A: 'Đường Tạ Quang Bửu, Ký túc xá Khu A, ĐHQG-HCM',
  HUB_KTX_B: 'Cổng chính Tòa BA5, Đại lộ Nguyễn Du, Ký túc xá Khu B, ĐHQG-HCM',
  HUB_KHTN: 'Khuôn viên ĐH Khoa học Tự nhiên, Linh Trung, Thủ Đức',
  HUB_BK: 'Nhà H6, ĐH Bách Khoa Cơ sở 2, ĐHQG-HCM',
  HUB_METRO: 'Nhà ga Metro Suối Tiên, Khu đô thị ĐHQG-HCM',
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const formatClock = (iso?: string | null) => {
  if (!iso) return '--:--';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '--:--'
    : d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
};

const dayLabel = (iso?: string | null) => {
  if (!iso) return 'Hôm nay';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Hôm nay';
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? 'Hôm nay'
    : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
};

const minutesAgo = (iso?: string | null) => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.round((Date.now() - t) / 60000));
};

const offlineText = (iso?: string | null) => {
  const m = minutesAgo(iso);
  return m == null ? 'Mất kết nối cảm biến' : `Mất kết nối từ ${formatClock(iso)} (${m} phút trước)`;
};

const HeaderMetric: React.FC<{ label: string; value: number; total: number; tone: 'blue' | 'teal' }> = ({
  label,
  value,
  total,
  tone,
}) => (
  <div className="min-w-[150px] px-3 py-2.5 rounded-lg bg-indigo-50/70">
    <div className="text-[10px] font-semibold tracking-wide text-slate-600 uppercase">{label}</div>
    <div className="mt-0.5">
      <span className={`text-lg font-bold ${tone === 'blue' ? 'text-blue-700' : 'text-teal-800'}`}>
        {pad2(value)}
      </span>
      <span className="text-xs text-slate-500"> / {pad2(total)}</span>
    </div>
  </div>
);

function getVehicleBadge(status: string) {
  switch (status) {
    case 'AVAILABLE':
      return { label: 'Sẵn sàng', badge: 'bg-emerald-50 text-emerald-800', bar: 'bg-teal-800', text: 'text-teal-800' };
    case 'IN_USE':
    case 'MOVING':
      return { label: 'Đang dùng', badge: 'bg-blue-100 text-blue-700', bar: 'bg-blue-600', text: 'text-blue-600' };
    case 'RESERVED':
      return { label: 'Đã đặt trước', badge: 'bg-amber-100 text-amber-800', bar: 'bg-blue-600', text: 'text-blue-600' };
    case 'CHARGING':
      return {
        label: 'Đang sạc',
        badge: 'bg-teal-100 text-teal-900',
        bar: 'bg-teal-700',
        text: 'text-teal-700',
        icon: <Zap size={12} />,
      };
    case 'NEEDS_CHARGING':
      return {
        label: 'Cần sạc',
        badge: 'bg-amber-50 text-amber-700 border border-amber-200',
        bar: 'bg-amber-500',
        text: 'text-amber-700',
        icon: <Zap size={12} />,
      };
    case 'MAINTENANCE':
      return {
        label: 'Đang bảo trì',
        badge: 'bg-red-50 text-red-700 border border-red-200',
        bar: 'bg-red-700',
        text: 'text-red-700',
        icon: <AlertTriangle size={12} />,
      };
    case 'OFFLINE':
      return {
        label: 'Không phản hồi',
        badge: 'bg-red-700 text-white',
        bar: 'bg-slate-300',
        text: 'text-slate-400',
        icon: <WifiOff size={12} />,
      };
    default:
      return { label: status, badge: 'bg-slate-100 text-slate-700', bar: 'bg-blue-600', text: 'text-slate-700' };
  }
}

function VehiclesTab({ vehicles }: { vehicles: VehicleItem[] }) {
  if (vehicles.length === 0) {
    return <div className="p-8 bg-white border border-slate-200 rounded-xl text-center text-sm text-slate-500">Hub chưa có phương tiện nào.</div>;
  }
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="bg-indigo-50/60 text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
              <th className="px-5 py-3.5 text-left">Mã xe / Tên xe</th>
              <th className="px-5 py-3.5 text-left">Vị trí hiện tại</th>
              <th className="px-5 py-3.5 text-left">Mức pin</th>
              <th className="px-5 py-3.5 text-left">Trạng thái vận hành</th>
            </tr>
          </thead>
          <tbody>
            {vehicles.map((v) => {
              const style = getVehicleBadge(v.status);
              const locIcon =
                v.status === 'MAINTENANCE' ? (
                  <Wrench size={15} className="text-red-700" />
                ) : v.status === 'CHARGING' ? (
                  <Zap size={15} className="text-teal-700" />
                ) : v.status === 'IN_USE' || v.status === 'MOVING' ? (
                  <Navigation size={15} className="text-blue-600" />
                ) : (
                  <Smartphone size={15} className="text-teal-700" />
                );

              return (
                <tr key={v.vehicleId} className="border-t border-slate-100 hover:bg-slate-50/60">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-lg bg-indigo-50 text-blue-700 flex items-center justify-center shrink-0">
                        <Bike size={18} />
                      </span>
                      <div>
                        <div className="font-semibold text-slate-900">{v.vehicleId}</div>
                        <div className="text-xs text-slate-500">{v.name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2 text-slate-800 font-medium">
                      {locIcon}
                      <span>{v.currentSlot?.slotId ?? v.currentHub?.name ?? 'Đang di chuyển'}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 w-48">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-500">Dung lượng</span>
                      <strong className={style.text}>{v.batteryLevel}%</strong>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${style.bar}`}
                        style={{ width: `${Math.min(100, Math.max(0, v.batteryLevel))}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${style.badge}`}>
                      {style.icon}
                      {style.label}
                    </span>
                    {v.status === 'OFFLINE' && (
                      <div className="text-[11px] text-red-600 mt-1">{offlineText(v.lastUpdated)}</div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SlotsTab({ slots, hubName }: { slots: ParkingSlotItem[]; hubName: string }) {
  if (slots.length === 0) {
    return <div className="p-8 bg-white border border-slate-200 rounded-xl text-center text-sm text-slate-500">Hub chưa có chỗ đỗ nào.</div>;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {slots.map((s) => {
        const isFree = s.status === 'AVAILABLE';
        const isReserved = s.status === 'RESERVED';
        const isMaintenance = s.status === 'MAINTENANCE';

        const badge = isFree
          ? { cls: 'bg-emerald-50 text-emerald-700', label: 'Chỗ trống' }
          : isReserved
            ? { cls: 'bg-amber-50 text-amber-700', label: 'Đã đặt lịch' }
            : isMaintenance
              ? { cls: 'bg-red-50 text-red-700', label: 'Bảo trì' }
              : { cls: 'bg-blue-50 text-blue-700', label: 'Đang đỗ' };

        return (
          <article key={s.slotId} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">{s.slotId}</h3>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.cls}`}>
                <span>•</span>
                {badge.label}
              </span>
            </div>

            {isFree ? (
              <div className="h-[88px] rounded-lg bg-slate-50 border border-slate-100 flex flex-col items-center justify-center gap-1.5 text-teal-800">
                <CheckCircle2 size={18} />
                <span className="text-sm font-medium">Sẵn sàng đỗ xe</span>
              </div>
            ) : isMaintenance ? (
              <div className="h-[88px] rounded-lg bg-red-50 flex flex-col items-center justify-center gap-1 text-red-700">
                <AlertCircle size={18} />
                <span className="text-sm font-medium">Không khả dụng</span>
              </div>
            ) : (
              <div className="h-[88px] rounded-lg bg-indigo-50/50 p-3 flex flex-col justify-between text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Trạng thái:</span>
                  <strong className="text-slate-800">{isReserved ? 'Đã giữ chỗ' : 'Đang có xe'}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">{isReserved ? 'Giờ đặt:' : 'Cập nhật:'}</span>
                  <span className="text-slate-700">
                    {formatClock(s.lastUpdated)} • {dayLabel(s.lastUpdated)}
                  </span>
                </div>
              </div>
            )}

            <div className="text-[11px] text-slate-500">Khu Bãi xe cá nhân - {hubName}</div>
          </article>
        );
      })}
    </div>
  );
}

function PortsTab({ ports }: { ports: ChargingPortItem[] }) {
  if (ports.length === 0) {
    return <div className="p-8 bg-white border border-slate-200 rounded-xl text-center text-sm text-slate-500">Hub chưa có cổng sạc nào.</div>;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {ports.map((p) => {
        const isFree = p.status === 'AVAILABLE' || p.status === 'IDLE';
        const isCharging = p.status === 'ACTIVE' || p.status === 'OCCUPIED';
        const isReserved = p.status === 'RESERVED';
        const isMaintenance = p.status === 'MAINTENANCE' || p.status === 'FAULTY';
        const isOffline = p.status === 'OFFLINE';

        const badge = isFree
          ? { cls: 'bg-emerald-50 text-emerald-700', label: 'Trống' }
          : isReserved
            ? { cls: 'bg-amber-50 text-amber-700', label: 'Đã đặt lịch' }
            : isMaintenance
              ? { cls: 'bg-red-50 text-red-700', label: 'Bảo trì', icon: <AlertTriangle size={11} /> }
              : isOffline
                ? { cls: 'bg-red-100 text-red-700', label: 'Không phản hồi', icon: <WifiOff size={11} /> }
                : { cls: 'bg-blue-50 text-blue-700', label: 'Đang sạc' };

        return (
          <article key={p.portId} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  TRỤ {p.portNumber}
                </div>
                <h3 className="text-base font-bold text-slate-900">{p.portId}</h3>
              </div>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.cls}`}>
                {badge.icon ?? <span>•</span>}
                {badge.label}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <Zap size={13} className="text-blue-600" />
              <span>
                Công suất: <strong>{p.portType} {p.powerOutput} kW</strong>
              </span>
            </div>

            {isFree && (
              <div className="h-[92px] rounded-lg bg-slate-50 border border-slate-100 flex flex-col items-center justify-center gap-1.5 text-teal-800">
                <CheckCircle2 size={18} />
                <span className="text-sm font-medium">Sẵn sàng sạc</span>
              </div>
            )}

            {(isCharging || isReserved) && (
              <div className="h-[92px] rounded-lg bg-indigo-50/50 p-3 flex flex-col justify-between text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Trạng thái:</span>
                  <strong className="text-slate-800">{isReserved ? 'Đã đặt trước' : 'Đang cấp điện'}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Cập nhật:</span>
                  <span className="text-slate-700">{formatClock(p.lastUpdated)}</span>
                </div>
              </div>
            )}

            {isMaintenance && (
              <div className="h-[92px] rounded-lg bg-red-50 flex flex-col items-center justify-center gap-1 text-red-700">
                <AlertCircle size={18} />
                <span className="text-sm font-medium">Không khả dụng</span>
              </div>
            )}

            {isOffline && (
              <div className="h-[92px] rounded-lg bg-red-50 flex flex-col items-center justify-center gap-1 px-3 text-center">
                <span className="flex items-center gap-1.5 font-semibold text-slate-800 text-xs">
                  <WifiOff size={15} /> Mất kết nối cảm biến
                </span>
                <span className="text-[11px] text-red-600">{offlineText(p.lastUpdated)}</span>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

const TABS: { key: MonitoringTab; label: string; icon: React.ReactNode }[] = [
  { key: 'vehicles', label: 'Phương tiện', icon: <Bike size={15} /> },
  { key: 'slots', label: 'Chỗ đỗ xe', icon: <SquareParking size={15} /> },
  { key: 'ports', label: 'Cổng sạc', icon: <Zap size={15} /> },
];

export const HubDetailView: React.FC<Props> = ({
  hubId,
  hubName,
  details,
  activeTab,
  loading,
  error,
  onBack,
  onTabChanged,
}) => {
  const vehicles = details?.vehicles ?? [];
  const slots = details?.slots ?? [];
  const ports = details?.ports ?? [];

  const availableVehicles = vehicles.filter((v) => v.status === 'AVAILABLE').length;
  const freeSlots = slots.filter((s) => s.status === 'AVAILABLE').length;
  const freePorts = ports.filter((p) => p.status === 'AVAILABLE' || p.status === 'IDLE').length;

  return (
    <section className="space-y-5 text-slate-800">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1.5 text-sm text-slate-600 hover:text-blue-600"
      >
        <ArrowLeft size={15} />
        Quay lại Tổng quan mạng lưới
      </button>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {!details ? (
        <div className="p-10 bg-white border border-slate-200 rounded-xl text-center text-sm text-slate-500">
          {loading ? 'Đang tải dữ liệu Hub...' : 'Không tìm thấy dữ liệu Hub.'}
        </div>
      ) : (
        <>
          <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
            <div className="space-y-1.5">
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold text-slate-900">{hubName || hubId}</h1>
                <button
                  type="button"
                  onClick={() => onTabChanged(hubId, activeTab)}
                  disabled={loading}
                  title="Làm mới dữ liệu"
                  className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                </button>
              </div>
              <p className="flex items-center gap-1.5 text-sm text-slate-600">
                <MapPin size={15} className="text-blue-600 shrink-0" />
                {HUB_ADDRESSES[hubId] ?? `Khu đô thị ĐHQG-HCM (${hubId})`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <HeaderMetric label="Xe khả dụng" value={availableVehicles} total={vehicles.length} tone="blue" />
              <HeaderMetric label="Ô đỗ còn trống" value={freeSlots} total={slots.length} tone="teal" />
              <HeaderMetric label="Cổng sạc sẵn sàng" value={freePorts} total={ports.length} tone="blue" />
            </div>
          </header>

          <div className="inline-flex gap-1 p-1 rounded-lg bg-indigo-50" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={activeTab === t.key}
                onClick={() => onTabChanged(hubId, t.key)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  activeTab === t.key
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'vehicles' && <VehiclesTab vehicles={vehicles} />}
          {activeTab === 'slots' && <SlotsTab slots={slots} hubName={hubName || hubId} />}
          {activeTab === 'ports' && <PortsTab ports={ports} />}
        </>
      )}
    </section>
  );
};
