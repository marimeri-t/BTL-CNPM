import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bike,
  CheckCircle2,
  ClipboardList,
  PlugZap,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';

interface IncidentTicketItem {
  ticketId: string;
  deviceId: string;
  deviceType: 'VEHICLE' | 'CHARGING_PORT' | 'PARKING_SLOT';
  details: string;
  status: 'NEW' | 'IN_PROGRESS' | 'RESOLVED';
  assignedStaffId?: string | null;
  createdAt: string;
}

interface OperatorVehicleItem {
  vehicleId: string;
  name: string;
  licensePlate: string;
  batteryLevel: number;
  status: string;
  hubId: string | null;
  hubName: string;
  slotId: string | null;
}

interface DispatchOrderItem {
  orderId: string;
  sourceHubId: string;
  targetHubId: string;
  vehicleIds: string[];
  status: string;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Cấu hình Hub: sức chứa, mức tối thiểu mặc định, toạ độ (ước tính)    */
/* ------------------------------------------------------------------ */
interface HubConfig {
  id: string;
  label: string;
  capacity: number;
  minAvailable: number;
  lat: number;
  lng: number;
}

const HUB_CONFIG: HubConfig[] = [
  { id: 'HUB_METRO', label: 'Hub Ga Metro ĐHQG', capacity: 24, minAvailable: 8, lat: 10.8702, lng: 106.8031 },
  { id: 'HUB_KTX_B', label: 'Hub KTX Khu B', capacity: 30, minAvailable: 6, lat: 10.8843, lng: 106.7822 },
  { id: 'HUB_KHTN', label: 'Hub ĐH KHTN', capacity: 25, minAvailable: 10, lat: 10.8755, lng: 106.7991 },
  { id: 'HUB_BK', label: 'Hub ĐH Bách Khoa', capacity: 20, minAvailable: 8, lat: 10.8806, lng: 106.8052 },
  { id: 'HUB_KTX_A', label: 'Hub KTX Khu A', capacity: 25, minAvailable: 10, lat: 10.8781, lng: 106.8062 },
];

const READY_STATUSES = ['AVAILABLE', 'READY', 'IDLE'];
const MIN_BATTERY_FOR_DISPATCH = 20;
const ACTIVE_ORDER_STATUSES = ['PENDING', 'IN_PROGRESS', 'IN_TRANSIT', 'DISPATCHING', 'MOVING'];
const AVG_SPEED_KMH = 16;

const isReady = (v: OperatorVehicleItem) =>
  READY_STATUSES.includes(v.status.toUpperCase()) && v.batteryLevel >= MIN_BATTERY_FOR_DISPATCH;

const distanceKm = (a?: HubConfig, b?: HubConfig) => {
  if (!a || !b) return null;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  // Nhân hệ số 1.3 để quy đổi đường chim bay sang đường đi thực tế
  return 2 * R * Math.asin(Math.sqrt(h)) * 1.3;
};

const formatTime = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '--:--'
    : d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
};

/* --------------------------- Icon nhỏ ------------------------------ */
const Icon = {
  Spark: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
    </svg>
  ),
  Send: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M22 2L11 13" />
      <path d="M22 2l-7 20-4-9-9-4z" />
    </svg>
  ),
  Sliders: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </svg>
  ),
  Check: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12l3 3 5-6" />
    </svg>
  ),
  Truck: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M3 6h11v9H3zM14 9h4l3 3v3h-7z" />
      <circle cx="7" cy="17" r="1.6" />
      <circle cx="17" cy="17" r="1.6" />
    </svg>
  ),
  Map: () => (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" />
      <path d="M9 4v14M15 6v14" />
    </svg>
  ),
  Hub: () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="4" y="6" width="16" height="12" rx="3" />
      <circle cx="9" cy="12" r="1.5" />
      <circle cx="15" cy="12" r="1.5" />
      <path d="M12 3v3" />
    </svg>
  ),
  Battery: ({ level }: { level: number }) => (
    <svg
      viewBox="0 0 24 24"
      className={`w-4 h-4 ${level >= 50 ? 'text-emerald-600' : 'text-amber-500'}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
    >
      <rect x="7" y="4" width="10" height="17" rx="2" />
      <path d="M10 2h4" />
      <rect
        x="9"
        y={19 - Math.max(2, Math.round((level / 100) * 13))}
        width="6"
        height={Math.max(2, Math.round((level / 100) * 13))}
        fill="currentColor"
        stroke="none"
      />
    </svg>
  ),
};

export const DispatchIncidentView: React.FC<{ mode?: 'dispatch' | 'incidents' }> = ({
  mode = 'incidents',
}) => {
  const { token } = useAuth();

  // ---------------- Dispatch state ----------------
  const [vehicles, setVehicles] = useState<OperatorVehicleItem[]>([]);
  const [orders, setOrders] = useState<DispatchOrderItem[]>([]);
  const [sourceHubId, setSourceHubId] = useState('HUB_KHTN');
  const [targetHubId, setTargetHubId] = useState('HUB_METRO');
  const [quantity, setQuantity] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showAllVehicles, setShowAllVehicles] = useState(false);
  const [minOverrides, setMinOverrides] = useState<Record<string, number>>({});
  const [editingMin, setEditingMin] = useState(false);
  const [dismissedSuggestion, setDismissedSuggestion] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dispatchMessage, setDispatchMessage] = useState('');
  const [dispatchError, setDispatchError] = useState('');
  const [now, setNow] = useState(Date.now());

  // ---------------- Incident state ----------------
  const [incidents, setIncidents] = useState<IncidentTicketItem[]>([]);
  const [deviceId, setDeviceId] = useState('VEH_001');
  const [deviceType, setDeviceType] = useState<'VEHICLE' | 'CHARGING_PORT'>('VEHICLE');
  const [details, setDetails] = useState('');
  const [staffInputs, setStaffInputs] = useState<Record<string, string>>({});
  const [incidentMsg, setIncidentMsg] = useState('');
  const [incidentError, setIncidentError] = useState('');

  const loadDispatchData = async () => {
    if (!token) return;
    try {
      const [vRes, oRes] = await Promise.all([
        apiRequest<ApiEnvelope<OperatorVehicleItem[]>>('/dispatch/vehicles', {}, token),
        apiRequest<ApiEnvelope<DispatchOrderItem[]>>('/dispatch/orders', {}, token),
      ]);
      setVehicles(vRes.data ?? []);
      setOrders(oRes.data ?? []);
    } catch (err) {
      setDispatchError((err as Error).message);
    }
  };

  const loadIncidents = async () => {
    if (!token) return;
    setIncidentError('');
    try {
      const res = await apiRequest<ApiEnvelope<IncidentTicketItem[]>>('/incidents', {}, token);
      setIncidents(res.data ?? []);
    } catch (err) {
      setIncidentError((err as Error).message);
    }
  };

  useEffect(() => {
    if (mode === 'dispatch') {
      void loadDispatchData();
    } else {
      void loadIncidents();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, mode]);

  useEffect(() => {
    if (mode !== 'dispatch') return;
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, [mode]);

  /* ---------------- Số liệu từng Hub ---------------- */
  const hubs: HubConfig[] = useMemo(() => {
    const list = [...HUB_CONFIG];
    vehicles.forEach((v) => {
      if (v.hubId && !list.some((h) => h.id === v.hubId)) {
        list.push({ id: v.hubId, label: v.hubName, capacity: 20, minAvailable: 5, lat: 0, lng: 0 });
      }
    });
    return list;
  }, [vehicles]);

  const hubLabel = (id: string) => hubs.find((h) => h.id === id)?.label ?? id;

  const hubStats = useMemo(
    () =>
      hubs.map((h) => {
        const atHub = vehicles.filter((v) => v.hubId === h.id);
        const ready = atHub.filter(isReady).length;
        const min = minOverrides[h.id] ?? h.minAvailable;
        return {
          ...h,
          total: atHub.length,
          ready,
          min,
          diff: ready - min,
          maxWithdraw: Math.max(0, ready - min),
          freeSlots: Math.max(0, h.capacity - atHub.length),
        };
      }),
    [hubs, vehicles, minOverrides],
  );

  const statOf = (id: string) => hubStats.find((h) => h.id === id);
  const sourceStat = statOf(sourceHubId);
  const targetStat = statOf(targetHubId);

  const getEligible = (hubId: string) =>
    vehicles
      .filter((v) => v.hubId === hubId && isReady(v))
      .sort((a, b) => b.batteryLevel - a.batteryLevel);

  const eligibleVehicles = useMemo(
    () => getEligible(sourceHubId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vehicles, sourceHubId],
  );

  // Khi đổi Hub nguồn hoặc dữ liệu xe thay đổi: chọn lại các xe pin cao nhất
  useEffect(() => {
    const q = Math.min(Math.max(quantity, 1), eligibleVehicles.length);
    setQuantity(q);
    setSelectedIds(eligibleVehicles.slice(0, q).map((v) => v.vehicleId));
    setShowAllVehicles(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligibleVehicles]);

  // Đề xuất: Hub thiếu nhiều nhất <- Hub dư nhiều nhất
  const suggestion = useMemo(() => {
    const deficit = [...hubStats].filter((h) => h.diff < 0).sort((a, b) => a.diff - b.diff)[0];
    const surplus = [...hubStats]
      .filter((h) => h.diff > 0 && h.id !== deficit?.id)
      .sort((a, b) => b.diff - a.diff)[0];
    if (!deficit || !surplus) return null;
    const qty = Math.min(surplus.maxWithdraw, -deficit.diff);
    if (qty <= 0) return null;
    return { key: `${surplus.id}>${deficit.id}:${qty}`, source: surplus, target: deficit, qty };
  }, [hubStats]);

  const balancedCount = hubStats.filter((h) => h.diff >= 0).length;
  const balancedPct = hubStats.length ? Math.round((balancedCount / hubStats.length) * 100) : 0;
  const totalReady = hubStats.reduce((s, h) => s + h.ready, 0);
  const totalVehicles = vehicles.length;

  const activeOrders = orders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status.toUpperCase()));
  const activeOrder = activeOrders[0];

  const routeKm = distanceKm(
    HUB_CONFIG.find((h) => h.id === sourceHubId),
    HUB_CONFIG.find((h) => h.id === targetHubId),
  );
  const routeMin = routeKm != null ? Math.max(1, Math.round((routeKm / AVG_SPEED_KMH) * 60)) : null;

  /* ---------------- Handlers ---------------- */
  const changeQuantity = (next: number) => {
    const q = Math.min(Math.max(next, 0), eligibleVehicles.length);
    setQuantity(q);
    setSelectedIds(eligibleVehicles.slice(0, q).map((v) => v.vehicleId));
  };

  const toggleVehicle = (id: string) => {
    setSelectedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      setQuantity(next.length);
      return next;
    });
  };

  const applySuggestion = () => {
    if (!suggestion) return;
    const eligible = getEligible(suggestion.source.id);
    setSourceHubId(suggestion.source.id);
    setTargetHubId(suggestion.target.id);
    setQuantity(suggestion.qty);
    setSelectedIds(eligible.slice(0, suggestion.qty).map((v) => v.vehicleId));
    setDispatchMessage('');
    setDispatchError('');
  };

  const handleSourceChange = (id: string) => {
    setSourceHubId(id);
    if (id === targetHubId) {
      const other = hubs.find((h) => h.id !== id);
      if (other) setTargetHubId(other.id);
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setDispatchError('');
    setDispatchMessage('');
    if (sourceHubId === targetHubId) {
      setDispatchError('Hub nguồn và Hub đích phải khác nhau.');
      return;
    }
    if (selectedIds.length === 0) {
      setDispatchError('Chưa chọn phương tiện nào để điều chuyển.');
      return;
    }
    setSubmitting(true);
    const failed: string[] = [];
    for (const vehicleId of selectedIds) {
      try {
        await apiRequest<ApiEnvelope>(
          '/dispatch/move',
          { method: 'POST', body: JSON.stringify({ vehicleId, targetHubId }) },
          token,
        );
      } catch (err) {
        failed.push(`${vehicleId} (${(err as Error).message})`);
      }
    }
    const okCount = selectedIds.length - failed.length;
    if (okCount > 0) {
      setDispatchMessage(
        `Đã tạo lệnh điều phối ${okCount} xe: ${hubLabel(sourceHubId)} → ${hubLabel(targetHubId)}.`,
      );
    }
    if (failed.length > 0) setDispatchError(`Không điều chuyển được: ${failed.join(', ')}`);
    setSubmitting(false);
    await loadDispatchData();
  };

  const handleCompleteOrder = async (orderId: string) => {
    setDispatchError('');
    try {
      // Endpoint giả định — điều chỉnh theo backend thực tế
      await apiRequest<ApiEnvelope>(
        `/dispatch/orders/${encodeURIComponent(orderId)}/complete`,
        { method: 'POST' },
        token,
      );
      setDispatchMessage(`Đã xác nhận hoàn tất lệnh ${orderId}.`);
      await loadDispatchData();
    } catch (err) {
      setDispatchError((err as Error).message);
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setIncidentError('');
    setIncidentMsg('');
    try {
      const res = await apiRequest<ApiEnvelope<IncidentTicketItem>>(
        '/incidents',
        {
          method: 'POST',
          body: JSON.stringify({
            deviceId: deviceId.trim(),
            deviceType,
            details: details.trim() || 'Thiết bị gặp sự cố kỹ thuật',
          }),
        },
        token,
      );
      if (res.data) {
        setIncidentMsg(
          `Đã tạo phiếu sự cố ${res.data.ticketId} cho ${res.data.deviceId} (chuyển sang MAINTENANCE).`,
        );
        setDetails('');
        await loadIncidents();
      }
    } catch (err) {
      setIncidentError((err as Error).message);
    }
  };

  const handleAssignIncident = async (ticketId: string) => {
    const staffId = (staffInputs[ticketId] || 'TECH-01').trim();
    setIncidentError('');
    try {
      await apiRequest<ApiEnvelope>(
        `/incidents/${encodeURIComponent(ticketId)}/assign`,
        { method: 'POST', body: JSON.stringify({ staffId }) },
        token,
      );
      setIncidentMsg(`Đã phân công phiếu ${ticketId} cho kỹ thuật viên ${staffId}.`);
      await loadIncidents();
    } catch (err) {
      setIncidentError((err as Error).message);
    }
  };

  /* ================================================================== */
  /*                           DISPATCH VIEW                             */
  /* ================================================================== */
  if (mode === 'dispatch') {
    const visibleVehicles = showAllVehicles ? eligibleVehicles : eligibleVehicles.slice(0, 4);
    const hiddenCount = eligibleVehicles.length - visibleVehicles.length;
    const overWithdraw = sourceStat ? quantity > sourceStat.maxWithdraw : false;

    return (
      <div className="space-y-5 text-slate-800">
        {/* ---------- Banner đề xuất ---------- */}
        {suggestion && dismissedSuggestion !== suggestion.key && (
          <section className="flex flex-col md:flex-row md:items-center gap-4 p-4 bg-white border border-slate-200 border-l-4 border-l-blue-600 rounded-xl shadow-sm">
            <div className="flex items-start gap-3 flex-1">
              <div className="shrink-0 w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Icon.Hub />
              </div>
              <div className="space-y-1">
                <span className="inline-block px-2 py-0.5 rounded bg-red-50 text-red-600 text-[10px] font-bold tracking-wide">
                  ĐỀ XUẤT ĐIỀU PHỐI
                </span>
                <p className="text-sm">
                  Phát hiện thiếu hụt xe tại <b>{suggestion.target.label}</b>{' '}
                  <span className="text-red-600 font-semibold">
                    ({suggestion.target.ready}/{suggestion.target.total}
                  </span>{' '}
                  xe khả dụng, dưới định mức tối thiểu <b>{suggestion.target.min} xe</b>).
                </p>
                <p className="text-xs text-slate-500">
                  <span className="text-blue-600 font-semibold">Đề xuất:</span> Điều động{' '}
                  <b className="text-slate-700">{suggestion.qty} xe</b> từ{' '}
                  <b className="text-slate-700">{suggestion.source.label}</b> (hiện có{' '}
                  {suggestion.source.ready} xe khả dụng, vượt định mức tối thiểu{' '}
                  {suggestion.source.diff} xe).
                </p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDismissedSuggestion(suggestion.key)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Bỏ qua đề xuất
              </button>
              <button
                type="button"
                onClick={applySuggestion}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
              >
                <Icon.Spark />
                Áp dụng đề xuất này
              </button>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* ================= CỘT TRÁI ================= */}
          <div className="lg:col-span-3 space-y-5">
            {/* ---------- Tạo lệnh điều phối ---------- */}
            <form
              onSubmit={handleDispatch}
              className="p-5 bg-white border border-slate-200 rounded-xl shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="flex items-center gap-2 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-blue-600" />
                  Tạo lệnh điều phối mới
                </h2>
                <button
                  type="button"
                  onClick={() => void loadDispatchData()}
                  className="text-xs text-slate-500 hover:text-blue-600"
                >
                  Làm mới dữ liệu
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Hub nguồn */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full border-2 border-emerald-600" />
                      HUB NGUỒN (XUẤT XE)
                    </span>
                    {sourceStat && sourceStat.diff > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                        Dư {sourceStat.diff} xe
                      </span>
                    )}
                  </div>
                  <select
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                    value={sourceHubId}
                    onChange={(e) => handleSourceChange(e.target.value)}
                  >
                    {hubs.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                      { label: 'Tổng xe', value: sourceStat?.total ?? 0, cls: 'text-emerald-700' },
                      { label: 'Xe khả dụng', value: sourceStat?.ready ?? 0, cls: 'text-slate-800' },
                      { label: 'Rút tối đa', value: sourceStat?.maxWithdraw ?? 0, cls: 'text-blue-600' },
                    ].map((s) => (
                      <div key={s.label} className="py-2 bg-white rounded-lg border border-slate-100">
                        <div className="text-[11px] text-slate-500">{s.label}</div>
                        <div className={`text-lg font-bold ${s.cls}`}>{s.value}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Hub đích */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-red-500" fill="none" stroke="currentColor" strokeWidth={2.5}>
                        <path d="M12 21s-7-6.3-7-11a7 7 0 0114 0c0 4.7-7 11-7 11z" />
                        <circle cx="12" cy="10" r="2.5" />
                      </svg>
                      HUB ĐÍCH (NHẬN XE)
                    </span>
                    {targetStat && targetStat.diff < 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600">
                        Thiếu {-targetStat.diff} xe
                      </span>
                    )}
                  </div>
                  <select
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                    value={targetHubId}
                    onChange={(e) => setTargetHubId(e.target.value)}
                  >
                    {hubs
                      .filter((h) => h.id !== sourceHubId)
                      .map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.label}
                        </option>
                      ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="py-2 bg-white rounded-lg border border-slate-100">
                      <div className="text-[11px] text-slate-500">Hiện có</div>
                      <div className="text-lg font-bold text-red-600">
                        {String(targetStat?.ready ?? 0).padStart(2, '0')}
                      </div>
                    </div>
                    <div className="py-2 bg-white rounded-lg border border-slate-100">
                      <div className="text-[11px] text-slate-500">Cần tối thiểu</div>
                      <div className="text-lg font-bold">
                        {String(targetStat?.min ?? 0).padStart(2, '0')}
                      </div>
                    </div>
                    <div className="py-2 bg-white rounded-lg border border-slate-100">
                      <div className="text-[11px] text-slate-500">Chỗ trống</div>
                      <div className="text-lg font-bold text-blue-600">
                        {targetStat?.freeSlots ?? 0}/{targetStat?.capacity ?? 0}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Số lượng + danh sách xe */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Số lượng phương tiện điều chuyển:</span>
                  <div className="flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => changeQuantity(quantity - 1)}
                      className="w-9 h-9 hover:bg-slate-100 font-semibold"
                    >
                      −
                    </button>
                    <span className="w-12 text-center text-lg font-bold text-blue-600">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => changeQuantity(quantity + 1)}
                      className="w-9 h-9 hover:bg-slate-100 font-semibold"
                    >
                      +
                    </button>
                  </div>
                </div>
                {overWithdraw && (
                  <p className="text-xs text-amber-600">
                    Lưu ý: số lượng vượt mức rút tối đa — Hub nguồn sẽ xuống dưới định mức tối thiểu.
                  </p>
                )}

                <div className="text-[11px] font-semibold text-slate-500">
                  DANH SÁCH XE HỢP LỆ (ĐÃ CHỌN {selectedIds.length}/{eligibleVehicles.length} XE)
                </div>

                {eligibleVehicles.length === 0 ? (
                  <p className="text-sm text-slate-500 py-2">
                    Hub nguồn không có xe sẵn sàng (pin ≥ {MIN_BATTERY_FOR_DISPATCH}%).
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {visibleVehicles.map((v) => {
                        const checked = selectedIds.includes(v.vehicleId);
                        return (
                          <label
                            key={v.vehicleId}
                            className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer bg-white ${checked ? 'border-blue-300' : 'border-slate-200'
                              }`}
                          >
                            <input
                              type="checkbox"
                              className="w-4 h-4 accent-blue-600"
                              checked={checked}
                              onChange={() => toggleVehicle(v.vehicleId)}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-semibold truncate">{v.licensePlate || v.vehicleId}</div>
                              <div className="text-xs text-slate-500 truncate">{v.name}</div>
                            </div>
                            <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              {v.batteryLevel}%
                              <Icon.Battery level={v.batteryLevel} />
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    {(hiddenCount > 0 || showAllVehicles) && eligibleVehicles.length > 4 && (
                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-slate-500">
                          {showAllVehicles ? `Đang hiển thị ${eligibleVehicles.length} xe` : `+ ${hiddenCount} phương tiện khác`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAllVehicles((s) => !s)}
                          className="text-blue-600 font-semibold"
                        >
                          {showAllVehicles ? 'Thu gọn' : 'Xem chi tiết >'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              {dispatchMessage && <p className="text-sm text-emerald-700 font-medium">{dispatchMessage}</p>}
              {dispatchError && <p className="text-sm text-red-600">{dispatchError}</p>}

              <button
                type="submit"
                disabled={submitting || selectedIds.length === 0}
                className="w-full py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Icon.Send />
                {submitting ? 'Đang tạo lệnh...' : 'Xác nhận tạo lệnh điều phối'}
              </button>
            </form>

            {/* ---------- Lộ trình ---------- */}
            <section className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold text-sm">
                  <span className="text-blue-600">
                    <Icon.Map />
                  </span>
                  Lộ trình di chuyển dự kiến giữa Hub
                </h3>
                <span className="text-xs text-slate-500">
                  Khoảng cách: <b>{routeKm != null ? `${routeKm.toFixed(1)} km` : '—'}</b> • Thời gian ước tính:{' '}
                  <b>{routeMin != null ? `${routeMin} phút` : '—'}</b>
                </span>
              </div>
              <div
                className="relative h-44 rounded-lg overflow-hidden border border-slate-200"
                style={{
                  backgroundColor: '#eef3ea',
                  backgroundImage:
                    'linear-gradient(#dfe7d8 1px, transparent 1px), linear-gradient(90deg, #dfe7d8 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                }}
              >
                <svg viewBox="0 0 400 176" className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
                  <path d="M0 120 C80 100 140 140 220 110 S340 60 400 70" stroke="#ffffff" strokeWidth="8" fill="none" />
                  <path d="M60 0 C90 60 70 120 110 176" stroke="#ffffff" strokeWidth="6" fill="none" />
                  <path d="M300 0 C280 60 320 120 290 176" stroke="#f6e7b0" strokeWidth="6" fill="none" />
                  <path
                    d="M90 130 C160 40 240 150 320 50"
                    stroke="#2563eb"
                    strokeWidth="3.5"
                    strokeDasharray="8 6"
                    fill="none"
                    strokeLinecap="round"
                  />
                  <circle cx="90" cy="130" r="7" fill="#059669" stroke="#fff" strokeWidth="3" />
                  <circle cx="320" cy="50" r="7" fill="#dc2626" stroke="#fff" strokeWidth="3" />
                </svg>
                <div className="absolute left-3 bottom-3 flex items-center gap-1.5 text-[10px] font-bold">
                  <span className="px-2 py-1 rounded bg-slate-900 text-white">{hubLabel(sourceHubId)}</span>
                  <span className="text-slate-700">→</span>
                  <span className="px-2 py-1 rounded bg-blue-600 text-white">{hubLabel(targetHubId)}</span>
                </div>
                <span className="absolute right-3 bottom-3 px-2 py-1 rounded bg-white/90 border text-[10px] font-semibold text-slate-600">
                  Đường nội bộ ĐHQG
                </span>
              </div>
            </section>
          </div>

          {/* ================= CỘT PHẢI ================= */}
          <div className="lg:col-span-2 space-y-5">
            {/* ---------- Cân bằng xe ---------- */}
            <section className="p-5 bg-white border border-slate-200 rounded-xl shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold">Cân bằng xe tại mỗi Hub</h2>
                <button
                  type="button"
                  onClick={() => setEditingMin((s) => !s)}
                  className={`px-3 py-1.5 text-xs rounded-lg flex items-center gap-1.5 ${editingMin ? 'bg-blue-600 text-white' : 'bg-slate-100 hover:bg-slate-200'
                    }`}
                >
                  <Icon.Sliders />
                  {editingMin ? 'Xong' : 'Tùy chỉnh mức tối thiểu'}
                </button>
              </div>

              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[10px] font-semibold text-slate-500 border-b">
                    <th className="py-2 text-left">HUB VẬN HÀNH</th>
                    <th className="py-2 text-center">KHẢ DỤNG</th>
                    <th className="py-2 text-center">MỨC TỐI THIỂU</th>
                    <th className="py-2 text-right">CHÊNH LỆCH</th>
                  </tr>
                </thead>
                <tbody>
                  {[...hubStats]
                    .sort((a, b) => a.diff - b.diff)
                    .map((h) => (
                      <tr key={h.id} className="border-b last:border-0">
                        <td className="py-2.5">
                          <div className="flex items-center gap-1.5 font-semibold text-[13px]">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${h.diff < 0 ? 'bg-red-500' : 'bg-emerald-700'}`}
                            />
                            {h.label}
                          </div>
                          <div className="pl-3 text-xs text-slate-500">{h.total} xe</div>
                        </td>
                        <td className="py-2.5 text-center font-bold">{String(h.ready).padStart(2, '0')}</td>
                        <td className="py-2.5 text-center text-slate-500">
                          {editingMin ? (
                            <input
                              type="number"
                              min={0}
                              max={h.capacity}
                              value={h.min}
                              onChange={(e) =>
                                setMinOverrides((prev) => ({
                                  ...prev,
                                  [h.id]: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className="w-14 px-1 py-0.5 text-center border rounded"
                            />
                          ) : (
                            String(h.min).padStart(2, '0')
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${h.diff < 0 ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-700'
                              }`}
                          >
                            {h.diff > 0 ? '+' : ''}
                            {h.diff} xe
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>

              <div className="p-3 rounded-lg bg-slate-50 flex items-end justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">Tổng lượng xe sẵn sàng toàn Hub</div>
                  <div className="text-xl font-bold">
                    {totalReady} / {totalVehicles} xe
                  </div>
                </div>
                <div className="text-right w-32">
                  <div className="text-xs font-semibold text-emerald-700 mb-1">
                    {balancedPct}% Cân bằng mạng lưới
                  </div>
                  <div className="h-1.5 rounded-full bg-red-500 overflow-hidden">
                    <div className="h-full bg-emerald-700" style={{ width: `${balancedPct}%` }} />
                  </div>
                </div>
              </div>
            </section>

            {/* ---------- Lệnh đang thực hiện ---------- */}
            <section className="p-5 bg-white border border-slate-200 rounded-xl shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-semibold">
                  <span className="text-blue-600">
                    <Icon.Check />
                  </span>
                  Lệnh điều phối đang thực hiện
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-semibold">
                  {String(activeOrders.length).padStart(2, '0')} Lệnh đang chạy
                </span>
              </div>

              {!activeOrder ? (
                <div className="space-y-2">
                  <p className="text-sm text-slate-500 py-3 text-center bg-slate-50 rounded-lg">
                    Không có lệnh điều phối nào đang chạy.
                  </p>
                  {orders.length > 0 && (
                    <ul className="space-y-1 text-xs text-slate-600">
                      {orders.slice(0, 3).map((o) => (
                        <li key={o.orderId} className="flex justify-between p-2 bg-slate-50 rounded">
                          <span>
                            {hubLabel(o.sourceHubId)} → {hubLabel(o.targetHubId)} ({o.vehicleIds.length} xe)
                          </span>
                          <span className="font-semibold">{o.status}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                (() => {
                  const km = distanceKm(
                    HUB_CONFIG.find((h) => h.id === activeOrder.sourceHubId),
                    HUB_CONFIG.find((h) => h.id === activeOrder.targetHubId),
                  );
                  const totalMin = km != null ? Math.max(1, Math.round((km / AVG_SPEED_KMH) * 60)) : 15;
                  const elapsed = Math.max(0, (now - new Date(activeOrder.createdAt).getTime()) / 60000);
                  const pct = Math.min(95, Math.round((elapsed / totalMin) * 100));
                  const remain = Math.max(1, Math.round(totalMin - elapsed));
                  return (
                    <div className="p-3 rounded-lg border border-slate-200 space-y-3">
                      <div className="flex justify-between gap-2">
                        <div>
                          <div className="font-bold text-blue-600">#{activeOrder.orderId}</div>
                          <div className="text-xs text-slate-500">
                            Khởi tạo lúc {formatTime(activeOrder.createdAt)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-slate-500">Ước tính đến nơi</div>
                          <div className="font-bold text-blue-600">~ {remain} phút</div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 text-sm font-semibold">
                        <span className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-700" />
                          {hubLabel(activeOrder.sourceHubId)}
                        </span>
                        <span className="px-2 py-0.5 text-[11px] font-normal border rounded bg-white text-slate-500">
                          {activeOrder.vehicleIds.length} phương tiện →
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                          {hubLabel(activeOrder.targetHubId)}
                        </span>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="flex items-center gap-1 text-blue-700">
                            <Icon.Truck /> Đang di chuyển
                          </span>
                          <span className="font-semibold text-blue-700">{pct}% quãng đường</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div className="h-full bg-blue-600" style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleCompleteOrder(activeOrder.orderId)}
                        className="w-full py-2.5 bg-teal-700 text-white text-sm font-semibold rounded-lg hover:bg-teal-800 flex items-center justify-center gap-2"
                      >
                        <Icon.Check />
                        Xác nhận hoàn tất điều phối
                      </button>
                    </div>
                  );
                })()
              )}
            </section>
          </div>
        </div>
      </div>
    );
  }

  /* ================================================================== */
  /*                           INCIDENT VIEW                             */
  /* ================================================================== */
  const openIncidentCount = incidents.filter((t) => t.status !== 'RESOLVED').length;
  const resolvedIncidentCount = incidents.filter((t) => t.status === 'RESOLVED').length;

  const getIncidentStatusMeta = (status: IncidentTicketItem['status']) => {
    if (status === 'RESOLVED') {
      return { label: 'Đã khắc phục', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    if (status === 'IN_PROGRESS') {
      return { label: 'Đang xử lý', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    }
    return { label: 'Mới ghi nhận', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  };

  return (
    <section className="space-y-5 text-slate-800">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Quản lý sự cố thiết bị
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Ghi nhận hỏng hóc phương tiện hoặc cổng sạc, tự động chuyển trạng thái bảo trì và phân công kỹ thuật viên.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadIncidents()}
          className="h-10 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition shadow-xs inline-flex items-center gap-2"
        >
          <RefreshCw size={15} className="text-slate-500" />
          <span>Làm mới danh sách</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <article className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-500">Tổng phiếu sự cố</span>
            <div className="mt-1 text-2xl font-bold text-slate-900">{incidents.length}</div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <ClipboardList size={20} />
          </span>
        </article>

        <article className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-500">Đang mở / Đang xử lý</span>
            <div className="mt-1 text-2xl font-bold text-amber-600">{openIncidentCount}</div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <AlertTriangle size={20} />
          </span>
        </article>

        <article className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-500">Đã khắc phục</span>
            <div className="mt-1 text-2xl font-bold text-emerald-700">{resolvedIncidentCount}</div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 size={20} />
          </span>
        </article>
      </div>

      {/* Create Incident Form Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <ShieldAlert size={17} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Báo cáo sự cố thiết bị mới</h2>
              <p className="text-xs text-slate-500">
                Thiết bị gặp sự cố sẽ chuyển sang trạng thái bảo trì (MAINTENANCE) và hủy/điều chuyển đơn đặt bị ảnh hưởng.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleCreateIncident} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <label className="md:col-span-3 flex flex-col gap-1.5 text-xs font-medium text-slate-600">
            Mã thiết bị
            <input
              className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              placeholder="VD: VEH_001, PORT_A1"
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              required
            />
          </label>

          <label className="md:col-span-3 flex flex-col gap-1.5 text-xs font-medium text-slate-600">
            Loại thiết bị
            <select
              className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              value={deviceType}
              onChange={(e) => setDeviceType(e.target.value as 'VEHICLE' | 'CHARGING_PORT')}
            >
              <option value="VEHICLE">Phương tiện (VEHICLE)</option>
              <option value="CHARGING_PORT">Cổng sạc (CHARGING_PORT)</option>
            </select>
          </label>

          <label className="md:col-span-3 flex flex-col gap-1.5 text-xs font-medium text-slate-600">
            Mô tả chi tiết lỗi
            <input
              className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              placeholder="VD: Khóa IoT kẹt, cổng sạc mất nguồn..."
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </label>

          <div className="md:col-span-3">
            <button
              type="submit"
              className="w-full h-10 px-4 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition shadow-xs inline-flex items-center justify-center gap-2"
            >
              <Wrench size={15} />
              <span>Báo cáo sự cố</span>
            </button>
          </div>
        </form>

        {incidentMsg && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-sm text-emerald-800"
          >
            <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
            <span>{incidentMsg}</span>
          </div>
        )}
        {incidentError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200/80 text-sm text-red-700"
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{incidentError}</span>
          </div>
        )}
      </div>

      {/* Incident List Table Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Danh sách phiếu sự cố</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Theo dõi trạng thái xử lý và phân công kỹ thuật viên phụ trách từng sự cố
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
            {incidents.length} phiếu
          </span>
        </div>

        {incidents.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <span className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center">
              <CheckCircle2 size={22} />
            </span>
            <p className="text-sm font-medium text-slate-700">Chưa có phiếu sự cố nào được ghi nhận</p>
            <p className="text-xs text-slate-500">
              Toàn bộ phương tiện và cổng sạc đang vận hành bình thường. Nhập mã thiết bị ở biểu mẫu trên để tạo phiếu khi phát sinh lỗi.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[740px]">
              <thead>
                <tr className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                  <th className="px-5 py-3 text-left">Thiết bị</th>
                  <th className="px-5 py-3 text-left">Phân loại</th>
                  <th className="px-5 py-3 text-left">Mô tả lỗi</th>
                  <th className="px-5 py-3 text-left">Trạng thái</th>
                  <th className="px-5 py-3 text-left">Kỹ thuật viên</th>
                  <th className="px-5 py-3 text-right">Phân công xử lý</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {incidents.map((t) => {
                  const statusMeta = getIncidentStatusMeta(t.status);
                  const isPort = t.deviceType === 'CHARGING_PORT';
                  return (
                    <tr key={t.ticketId} className="hover:bg-slate-50/70 transition">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">{t.deviceId}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{t.ticketId}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">
                          {isPort ? (
                            <PlugZap size={12} className="text-blue-600" />
                          ) : (
                            <Bike size={12} className="text-blue-600" />
                          )}
                          {isPort ? 'Cổng sạc' : 'Phương tiện'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 max-w-[260px]">{t.details}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-semibold ${statusMeta.cls}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {t.assignedStaffId ? (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                            <UserCheck size={13} className="text-emerald-600" />
                            {t.assignedStaffId}
                          </span>
                        ) : (
                          <span className="text-slate-400">Chưa gán</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <input
                            aria-label={`Mã kỹ thuật viên cho ${t.deviceId}`}
                            className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 w-28 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            placeholder="TECH-01"
                            value={staffInputs[t.ticketId] ?? ''}
                            onChange={(e) =>
                              setStaffInputs((prev) => ({ ...prev, [t.ticketId]: e.target.value }))
                            }
                          />
                          <button
                            type="button"
                            onClick={() => void handleAssignIncident(t.ticketId)}
                            className="h-9 px-3 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold transition shrink-0"
                          >
                            Phân công
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};