import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { useWebSocket } from '../../shared/useWebSocket';
import { ApiEnvelope } from '../../shared/types';
import { VnuRealMap } from './VnuRealMap';

// ============================================================================
// KIỂU DỮ LIỆU KHỚP VỚI BACKEND (SearchModels & Shared Core)
// ============================================================================

type SortCriteria = 'DISTANCE' | 'AVAILABLE_VEHICLES' | 'FREE_SLOTS' | 'FREE_PORTS';
type HubRole = 'ORIGIN' | 'DESTINATION';
type DetailTab = 'VEHICLES' | 'SLOTS' | 'PORTS';

interface PresetLocation {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
}

interface HubItem {
  hubId: string;
  name: string;
  address?: string;
  capacity?: number;
  isAvailable?: boolean;
  location?: { latitude: number; longitude: number };
}

interface HubSearchResult {
  hub: HubItem;
  role: HubRole;
  distanceKm: number;
  availableVehicles: number;
  freeSlots: number;
  freePorts: number;
}

interface VehicleItem {
  vehicleId: string;
  name?: string;
  vehicleType?: string;
  batteryLevel: number;
  status: string;
  currentSlot?: { slotId: string };
}

interface SlotItem {
  slotId: string;
  hubId: string;
  zone?: string;
  status: string;
  estimatedLeaveTime?: string;
}

interface PortItem {
  portId: string;
  portNumber?: string;
  hubId: string;
  portType: string;
  powerOutput?: number;
  status: string;
  chargeProgress?: number;
  remainingMinutes?: number;
  nextAppointment?: string;
}

interface HubDetailPayload {
  hub: HubItem;
  vehicles: VehicleItem[];
  allVehicles?: VehicleItem[];
  slots: SlotItem[];
  ports: PortItem[];
  isDataFresh: boolean;
}

interface PortDetailPayload {
  port: PortItem;
  compatibleVehicleTypes: string[];
}

// Danh sách các điểm mốc cố định (khớp 100% tọa độ GPS trong VnuRealMap.tsx)
const VNU_FIXED_LOCATIONS: PresetLocation[] = [
  { id: 'LOC_KTX_B', label: 'Ký túc xá Khu B ĐHQG-HCM', latitude: 10.881757, longitude: 106.783073 },
  { id: 'LOC_KTX_A', label: 'Ký túc xá Khu A ĐHQG-HCM', latitude: 10.877806, longitude: 106.805889 },
  { id: 'LOC_BK', label: 'ĐH Bách Khoa Cơ sở 2 (Nhà H6)', latitude: 10.881817, longitude: 106.805537 },
  { id: 'LOC_METRO', label: 'Ga Metro Suối Tiên ĐHQG-HCM', latitude: 10.880313, longitude: 106.814790 },
  { id: 'LOC_KHTN', label: 'ĐH Khoa học Tự nhiên (Linh Trung)', latitude: 10.875624485269478, longitude: 106.79931574828005 },
];

export const SearchView: React.FC = () => {
  const { token } = useAuth();
  const { events } = useWebSocket();

  // --- UC04 State ---
  const [originId, setOriginId] = useState<string>('LOC_CURRENT');
  const [destId, setDestId] = useState<string>('LOC_METRO');
  const [roleTab, setRoleTab] = useState<HubRole>('ORIGIN');
  const [filters, setFilters] = useState({
    hasVehicle: false,
    hasFreeSlot: false,
    hasFreePort: false,
  });
  const [sortBy, setSortBy] = useState<SortCriteria>('DISTANCE');
  const [results, setResults] = useState<HubSearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [mapExpanded, setMapExpanded] = useState<boolean>(false);

  // Tọa độ GPS thực tế của thiết bị (tách biệt hoàn toàn khỏi danh sách địa điểm cố định)
  const [userGps, setUserGps] = useState<{
    latitude: number;
    longitude: number;
    status: 'DETECTING' | 'READY' | 'UNAVAILABLE';
  }>({
    latitude: 10.8792,
    longitude: 106.8035,
    status: 'DETECTING',
  });

  const detectUserGps = () => {
    if (!navigator.geolocation) {
      setUserGps((prev) => ({ ...prev, status: 'UNAVAILABLE' }));
      return;
    }
    setUserGps((prev) => ({ ...prev, status: 'DETECTING' }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserGps({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          status: 'READY',
        });
      },
      () => {
        setUserGps((prev) => ({ ...prev, status: 'UNAVAILABLE' }));
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  // --- UC05 State ---
  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);
  const [hubDetail, setHubDetail] = useState<HubDetailPayload | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('VEHICLES');
  const [selectedPortDetail, setSelectedPortDetail] = useState<PortDetailPayload | null>(null);
  const [realtimeNotice, setRealtimeNotice] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string>('');

  // Tự động định vị GPS và chạy tìm kiếm ban đầu khi vào màn hình
  useEffect(() => {
    if (token && !hasSearched) {
      detectUserGps();
      void executeSearch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Tự động cập nhật khoảng cách khi trình duyệt bắt được tọa độ GPS thực tế
  useEffect(() => {
    if (token && hasSearched && userGps.status === 'READY' && (originId === 'LOC_CURRENT' || destId === 'LOC_CURRENT')) {
      void executeSearch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userGps.latitude, userGps.longitude, userGps.status]);

  // Cập nhật lại kết quả ngay khi đổi chip lọc hoặc tiêu chí sắp xếp (TC-M2-04, TC-M2-05)
  useEffect(() => {
    if (hasSearched && token) {
      void executeSearch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, sortBy]);

  // Đồng bộ real-time qua WebSocket khi đang xem chi tiết Hub (TC-M2-13)
  useEffect(() => {
    if (!selectedHubId || !token || events.length === 0) return;
    const latest = events[0];
    if (latest.type === 'TELEMETRY_UPDATED' || latest.type === 'RESOURCE_UPDATED') {
      void loadHubDetail(selectedHubId, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);

  const resolveLocation = (locId: string): PresetLocation | undefined => {
    if (locId === 'LOC_CURRENT') {
      return {
        id: 'LOC_CURRENT',
        label: 'Vị trí hiện tại của bạn',
        latitude: userGps.latitude,
        longitude: userGps.longitude,
      };
    }
    return VNU_FIXED_LOCATIONS.find((l) => l.id === locId);
  };

  const handleSwapLocations = () => {
    setOriginId(destId);
    setDestId(originId);
    setError('');
  };

  const executeSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    setSelectedPortDetail(null);

    if (!token) {
      setError('Vui lòng đăng nhập tài khoản Sinh viên trước khi tra cứu.');
      return;
    }

    const origin = resolveLocation(originId);
    const destination = resolveLocation(destId);

    if (!origin || !destination || origin.id === destination.id) {
      setError('Điểm xuất phát và điểm đến không được trùng nhau. Vui lòng chọn lại lộ trình.');
      return;
    }

    try {
      setLoading(true);
      const res = await apiRequest<ApiEnvelope<HubSearchResult[]>>(
        '/search/hubs',
        {
          method: 'POST',
          body: JSON.stringify({
            origin: { latitude: origin.latitude, longitude: origin.longitude },
            destination: { latitude: destination.latitude, longitude: destination.longitude },
            filters,
            sortBy,
          }),
        },
        token,
      );
      setResults(res.data ?? []);
      setHasSearched(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const loadHubDetail = async (hubId: string, isRealtimeRefresh = false) => {
    if (!token) {
      setError('Vui lòng đăng nhập để xem chi tiết tài nguyên tại Hub.');
      return;
    }

    try {
      setError('');
      const res = await apiRequest<ApiEnvelope<HubDetailPayload>>(
        `/search/hubs/${hubId}`,
        { method: 'GET' },
        token,
      );
      if (res.data) {
        setSelectedHubId(hubId);
        setHubDetail(res.data);
        if (isRealtimeRefresh) {
          setRealtimeNotice('Trạng thái tài nguyên vừa được cập nhật theo cảm biến thời gian thực.');
          setTimeout(() => setRealtimeNotice(''), 4000);
        }
      }
    } catch (err) {
      setError((err as Error).message);
      setSelectedHubId(null);
      setHubDetail(null);
      if (hasSearched) void executeSearch();
    }
  };

  const handleSelectVehicle = async (vehicleId: string) => {
    if (!token) return;
    try {
      setError('');
      const res = await apiRequest<ApiEnvelope<{ vehicle: VehicleItem; estimatedRangeKm: number }>>(
        `/search/vehicles/${vehicleId}`,
        { method: 'GET' },
        token,
      );
      if (res.data) {
        void navigator.clipboard?.writeText(vehicleId);
        window.dispatchEvent(
          new CustomEvent('mobility:select-vehicle', { detail: { hubId: selectedHubId, vehicleId } }),
        );
      }
    } catch (err) {
      setError((err as Error).message);
      if (selectedHubId) void loadHubDetail(selectedHubId);
    }
  };

  const handleInspectPort = async (portId: string) => {
    if (!token) return;
    try {
      setError('');
      const res = await apiRequest<ApiEnvelope<PortDetailPayload>>(
        `/search/ports/${portId}`,
        { method: 'GET' },
        token,
      );
      if (res.data) {
        setSelectedPortDetail(res.data);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const displayedHubs = useMemo(() => {
    const byRole = results.filter((r) => r.role === roleTab);
    return byRole.length > 0 ? byRole : results;
  }, [results, roleTab]);

  const toggleFilter = (key: keyof typeof filters) => {
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetFilters = () => {
    setFilters({ hasVehicle: false, hasFreeSlot: false, hasFreePort: false });
    setSortBy('DISTANCE');
  };

  const isAllFilter = !filters.hasVehicle && !filters.hasFreeSlot && !filters.hasFreePort;

  const currentLocationOptionLabel =
    userGps.status === 'READY'
      ? `Vị trí hiện tại của bạn (${userGps.latitude.toFixed(5)}, ${userGps.longitude.toFixed(5)})`
      : userGps.status === 'DETECTING'
        ? 'Vị trí hiện tại của bạn (Đang định vị GPS...)'
        : 'Vị trí hiện tại của bạn';

  return (
    <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-2xl p-6 shadow-xs text-slate-900 space-y-5">
      {/* =====================================================================
          MÀN HÌNH 1: TRA CỨU HUB THEO LỘ TRÌNH (UC04 - STU_UC04_HubSearch)
         ===================================================================== */}
      {!selectedHubId || !hubDetail ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Tra cứu Hub theo lộ trình
            </h2>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Sắp xếp theo:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortCriteria)}
                className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700 font-medium focus:outline-none focus:border-[#0052CC]"
              >
                <option value="DISTANCE">Khoảng cách gần nhất</option>
                <option value="AVAILABLE_VEHICLES">Nhiều xe khả dụng nhất</option>
                <option value="FREE_SLOTS">Nhiều chỗ đỗ trống nhất</option>
                <option value="FREE_PORTS">Nhiều cổng sạc trống nhất</option>
              </select>
            </div>
          </div>

          {/* Khung tìm kiếm trắng theo chuẩn Figma UC04 */}
          <form
            onSubmit={executeSearch}
            className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              {/* Điểm xuất phát */}
              <div className="md:col-span-5">
                <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#0052CC]" />
                    Điểm xuất phát
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOriginId('LOC_CURRENT');
                      detectUserGps();
                    }}
                    className="text-[11px] font-semibold text-[#0052CC] hover:underline"
                  >
                    ⌖ Cập nhật GPS
                  </button>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                    ⌖
                  </span>
                  <select
                    value={originId}
                    onChange={(e) => setOriginId(e.target.value)}
                    className="w-full bg-slate-50/80 border border-slate-200 rounded-xl pl-8 pr-3 py-2.5 text-sm text-slate-800 focus:bg-white focus:border-[#0052CC] focus:outline-none"
                  >
                    <option value="LOC_CURRENT">{currentLocationOptionLabel}</option>
                    {VNU_FIXED_LOCATIONS.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Nút đảo chiều ⇄ */}
              <div className="md:col-span-1 flex justify-center pb-0.5">
                <button
                  type="button"
                  onClick={handleSwapLocations}
                  title="Đảo điểm xuất phát và điểm đến"
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition"
                >
                  ⇄
                </button>
              </div>

              {/* Điểm đến hoặc tên Hub */}
              <div className="md:col-span-4">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#0052CC]" />
                  Điểm đến hoặc tên Hub
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                    📍
                  </span>
                  <select
                    value={destId}
                    onChange={(e) => setDestId(e.target.value)}
                    className="w-full bg-slate-50/80 border border-slate-200 rounded-xl pl-8 pr-3 py-2.5 text-sm text-slate-800 focus:bg-white focus:border-[#0052CC] focus:outline-none"
                  >
                    <option value="LOC_CURRENT">{currentLocationOptionLabel}</option>
                    {VNU_FIXED_LOCATIONS.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Nút Tìm kiếm Hub */}
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-[#0052CC] hover:bg-[#0043A8] disabled:bg-blue-300 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition"
                >
                  <span>🛵</span>
                  <span>{loading ? 'Đang tìm...' : 'Tìm kiếm Hub'}</span>
                </button>
              </div>
            </div>

            {/* Hàng chip Lọc nhanh */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="text-slate-500 font-medium mr-1">Lọc nhanh:</span>
              <button
                type="button"
                onClick={resetFilters}
                className={`px-3.5 py-1.5 rounded-full font-semibold transition ${
                  isAllFilter
                    ? 'bg-[#0052CC] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                Tất cả Hub ({results.length})
              </button>
              <button
                type="button"
                onClick={() => toggleFilter('hasVehicle')}
                className={`px-3.5 py-1.5 rounded-full font-medium transition ${
                  filters.hasVehicle
                    ? 'bg-[#0052CC] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                ⚡ Còn xe điện
              </button>
              <button
                type="button"
                onClick={() => toggleFilter('hasFreeSlot')}
                className={`px-3.5 py-1.5 rounded-full font-medium transition ${
                  filters.hasFreeSlot
                    ? 'bg-[#0052CC] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                🅿️ Còn chỗ đỗ trống
              </button>
              <button
                type="button"
                onClick={() => toggleFilter('hasFreePort')}
                className={`px-3.5 py-1.5 rounded-full font-medium transition ${
                  filters.hasFreePort
                    ? 'bg-[#0052CC] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                🔌 Còn cổng sạc trống
              </button>
            </div>
          </form>

          {/* Thông báo lỗi nghiệp vụ / mạng */}
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void executeSearch()}
                className="text-xs font-bold underline ml-3"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* Khu vực kết quả + Bản đồ Thật Khu đô thị ĐHQG-HCM */}
          {hasSearched && !error && (
            <div className="space-y-4">
              {/* Segmented Tab: Hub gần điểm đi | Hub gần điểm đến */}
              <div className="inline-flex bg-slate-200/70 p-1 rounded-xl text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setRoleTab('ORIGIN')}
                  className={`px-4 py-2 rounded-lg transition ${
                    roleTab === 'ORIGIN'
                      ? 'bg-[#0052CC] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hub gần điểm đi
                </button>
                <button
                  type="button"
                  onClick={() => setRoleTab('DESTINATION')}
                  className={`px-4 py-2 rounded-lg transition ${
                    roleTab === 'DESTINATION'
                      ? 'bg-[#0052CC] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hub gần điểm đến
                </button>
              </div>

              {results.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-2">
                  <p className="text-base font-bold text-slate-800">
                    Không tìm thấy Hub hoặc phương tiện phù hợp với điều kiện lọc hiện tại
                  </p>
                  <p className="text-xs text-slate-500">
                    Gợi ý: Hãy bỏ bớt tiêu chí lọc hoặc chọn điểm xuất phát / điểm đến khác trong khu đô thị ĐHQG-HCM.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-2 px-4 py-2 bg-[#0052CC] text-white text-xs font-semibold rounded-xl"
                  >
                    Xóa bộ lọc & Tìm lại
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Cột trái (7/12): Danh sách thẻ Hub */}
                  <div className={`${mapExpanded ? 'lg:col-span-5' : 'lg:col-span-7'} space-y-4`}>
                    {displayedHubs.map((item, idx) => {
                      const walkMinutes = Math.max(1, Math.round((item.distanceKm * 1000) / 80));
                      const distanceLabel =
                        item.distanceKm < 1
                          ? `${Math.round(item.distanceKm * 1000)}m`
                          : `${item.distanceKm} km`;
                      const totalPorts = Math.max(
                        item.freePorts,
                        item.hub.capacity ? Math.ceil(item.hub.capacity / 2) : 6,
                      );

                      return (
                        <div
                          key={item.hub.hubId}
                          className="bg-white border border-slate-200/90 hover:border-blue-300 rounded-2xl p-5 shadow-xs transition space-y-3.5"
                        >
                          <div className="flex items-start justify-between">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-[#0052CC] font-bold">
                                  Hub #{String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="text-slate-500 font-medium">
                                  ▲ Cách bạn {distanceLabel} • {walkMinutes} phút đi bộ
                                </span>
                              </div>
                              <h3 className="text-lg font-bold text-slate-900">{item.hub.name}</h3>
                              <p className="text-xs text-slate-500">
                                {item.hub.address ?? 'Khu đô thị Đại học Quốc gia TP.HCM, Thủ Đức'}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => void loadHubDetail(item.hub.hubId)}
                              title="Xem nhanh chi tiết Hub"
                              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-[#0052CC] flex items-center justify-center transition"
                            >
                              →
                            </button>
                          </div>

                          {/* Khối thông số xám nhạt 3 cột giống Figma */}
                          <div className="grid grid-cols-3 gap-3 bg-slate-50 rounded-xl p-3">
                            <div>
                              <span className="text-[11px] text-slate-500 block">Xe khả dụng</span>
                              <span className="text-sm font-extrabold text-[#0052CC]">
                                🛵 {item.availableVehicles} xe
                              </span>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-500 block">Chỗ đỗ trống</span>
                              <span className="text-sm font-extrabold text-slate-800">
                                🅿️ {item.freeSlots} chỗ
                              </span>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-500 block">Cổng sạc pin</span>
                              <span className="text-sm font-extrabold text-emerald-600">
                                🔌 {item.freePorts}/{totalPorts} cổng
                              </span>
                            </div>
                          </div>

                          {/* Hàng tiện ích & Nút Xem chi tiết Hub */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-medium">
                                Mở cửa 24/7
                              </span>
                              <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 font-medium">
                                Cột sạc nhanh DC
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => void loadHubDetail(item.hub.hubId)}
                              className="px-4 py-2 bg-[#0052CC] hover:bg-[#0043A8] text-white text-xs font-semibold rounded-xl transition"
                            >
                              Xem chi tiết Hub
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Cột phải (5/12): Bản đồ Thật Khu đô thị ĐHQG-HCM (VnuRealMap) */}
                  <div
                    className={`${
                      mapExpanded ? 'lg:col-span-7' : 'lg:col-span-5'
                    } bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-3`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                        🗺️ Bản đồ Trực quan Khu đô thị
                      </span>
                      <button
                        type="button"
                        onClick={() => setMapExpanded((prev) => !prev)}
                        className="text-xs font-semibold text-[#0052CC] hover:underline"
                      >
                        {mapExpanded ? '↙ Thu nhỏ' : '↗ Phóng to'}
                      </button>
                    </div>

                    <div className={mapExpanded ? 'h-[480px]' : 'h-[390px]'}>
                      <VnuRealMap
                        expanded={mapExpanded}
                        userLocation={{
                          latitude: userGps.latitude,
                          longitude: userGps.longitude,
                          label: 'Vị trí của bạn',
                        }}
                        onLocateMe={() => {
                          setOriginId('LOC_CURRENT');
                          detectUserGps();
                        }}
                        onSelectHub={(id) => void loadHubDetail(id)}
                        hubs={results.map((r) => ({
                          hubId: r.hub.hubId,
                          name: r.hub.name,
                          availableVehicles: r.availableVehicles,
                          latitude: r.hub.location?.latitude ?? 0,
                          longitude: r.hub.location?.longitude ?? 0,
                        }))}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        /* =====================================================================
           MÀN HÌNH 2: CHI TIẾT HUB, XE, CHỖ ĐỖ & CỔNG SẠC (UC05 - 3 Ảnh Figma)
           ===================================================================== */
        <div className="space-y-5">
          {/* Thanh điều hướng trên cùng */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedHubId(null);
                setHubDetail(null);
                setSelectedPortDetail(null);
                setToastMessage('');
              }}
              className="text-xs font-semibold text-slate-600 hover:text-[#0052CC] flex items-center gap-1"
            >
              ← Quay lại danh sách Hub
            </button>

            <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-xs text-slate-600 font-medium flex items-center gap-2 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {hubDetail.isDataFresh ? 'Đồng bộ dữ liệu thời gian thực: Vừa xong' : 'Dữ liệu trạm'}
            </span>
          </div>

          {realtimeNotice && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
              🔄 {realtimeNotice}
            </div>
          )}
          {toastMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
              <span>✅ {toastMessage}</span>
              <button
                type="button"
                onClick={() => setToastMessage('')}
                className="font-bold text-emerald-700 ml-3"
              >
                ✕
              </button>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Header Card tổng quan Hub + 3 thẻ số liệu */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">{hubDetail.hub.name}</h2>
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                <span className="text-[#0052CC]">📍</span>
                {hubDetail.hub.address ?? 'Cổng chính Tòa BA5, Đại lộ Nguyễn Du, Ký túc xá Khu B, ĐHQG-HCM'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-slate-50 border border-slate-200/70 rounded-xl px-4 py-2.5 min-w-[125px]">
                <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase block">
                  XE KHẢ DỤNG
                </span>
                <div className="mt-0.5">
                  <span className="text-xl font-extrabold text-[#0052CC]">
                    {String(hubDetail.vehicles.length).padStart(2, '0')}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">
                    {' '}
                    / {String((hubDetail.allVehicles ?? hubDetail.vehicles).length).padStart(2, '0')}
                  </span>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200/70 rounded-xl px-4 py-2.5 min-w-[125px]">
                <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase block">
                  Ô ĐỖ CÒN TRỐNG
                </span>
                <div className="mt-0.5">
                  <span className="text-xl font-extrabold text-emerald-600">
                    {String(hubDetail.slots.filter((s) => s.status === 'AVAILABLE').length).padStart(2, '0')}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">
                    {' '}
                    / {String(hubDetail.slots.length).padStart(2, '0')}
                  </span>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200/70 rounded-xl px-4 py-2.5 min-w-[125px]">
                <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase block">
                  CỔNG SẠC SẴN SÀNG
                </span>
                <div className="mt-0.5">
                  <span className="text-xl font-extrabold text-[#0052CC]">
                    {String(hubDetail.ports.filter((p) => p.status === 'AVAILABLE').length).padStart(2, '0')}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">
                    {' '}
                    / {String(hubDetail.ports.length).padStart(2, '0')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Hàng Tab chuyển đổi + Chú thích màu trạng thái bên phải */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex bg-slate-200/70 p-1 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('VEHICLES')}
                className={`px-4 py-2 rounded-lg transition ${
                  activeTab === 'VEHICLES'
                    ? 'bg-[#0052CC] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🛵 Phương tiện
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('SLOTS')}
                className={`px-4 py-2 rounded-lg transition ${
                  activeTab === 'SLOTS'
                    ? 'bg-[#0052CC] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🅿️ Chỗ đỗ xe
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('PORTS')}
                className={`px-4 py-2 rounded-lg transition ${
                  activeTab === 'PORTS'
                    ? 'bg-[#0052CC] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ⚡ Cổng sạc
              </button>
            </div>

            {activeTab === 'VEHICLES' && (
              <div className="flex items-center gap-4 text-xs text-slate-600 font-medium">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Pin &gt; 50%
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Pin &lt;= 50%
                </span>
              </div>
            )}
            {activeTab === 'SLOTS' && (
              <div className="flex items-center gap-4 text-xs text-slate-600 font-medium">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Còn trống
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Đã có xe gửi
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Đang giữ chỗ
                </span>
              </div>
            )}
            {activeTab === 'PORTS' && (
              <div className="flex items-center gap-4 text-xs text-slate-600 font-medium">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Sẵn sàng sạc
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0052CC]" /> Đang sạc pin
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Có lịch hẹn
                </span>
              </div>
            )}
          </div>

          {/* TAB 1: PHƯƠNG TIỆN (STU_UC05_VehicleStatus) */}
          {activeTab === 'VEHICLES' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(hubDetail.allVehicles ?? hubDetail.vehicles).map((veh) => {
                const isRentable = veh.status === 'AVAILABLE' && veh.batteryLevel > 20;
                const estKm = Math.round((veh.batteryLevel / 100) * 45);
                const isCharging = veh.status === 'CHARGING';
                const isReserved = veh.status === 'RESERVED';

                return (
                  <div
                    key={veh.vehicleId}
                    className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0052CC] flex items-center justify-center text-lg">
                          🛵
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-slate-900">{veh.vehicleId}</h4>
                          <p className="text-xs text-slate-500">
                            {veh.name ?? veh.vehicleType ?? 'e-Scooter X-Pro 2024'}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${
                          isRentable
                            ? 'bg-emerald-50 text-emerald-700'
                            : isReserved
                              ? 'bg-blue-50 text-[#0052CC]'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isRentable
                          ? 'Sẵn sàng'
                          : isReserved
                            ? 'Đang đặt trước'
                            : isCharging
                              ? 'Đang nạp tại trụ'
                              : veh.status}
                      </span>
                    </div>

                    <div className="bg-slate-50 rounded-xl p-3 space-y-2 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">⚡ Mức pin</span>
                        <span
                          className={`font-bold ${
                            isCharging ? 'text-[#0052CC]' : 'text-slate-900'
                          }`}
                        >
                          {veh.batteryLevel}%{isCharging ? ' (Đang sạc)' : ''}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            veh.batteryLevel > 50 ? 'bg-emerald-600' : 'bg-amber-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, veh.batteryLevel))}%` }}
                        />
                      </div>
                      <div className="flex justify-between items-center pt-0.5">
                        <span className="text-slate-500">Phạm vi ước tính:</span>
                        <span className="font-bold text-slate-800">~{estKm} km</span>
                      </div>
                    </div>

                    <div className="flex justify-between text-xs text-slate-500">
                      <span>
                        Vị trí:{' '}
                        <strong className="text-slate-800">
                          {veh.currentSlot?.slotId ? `Ô đỗ ${veh.currentSlot.slotId}` : 'Ô đỗ P-01'}
                        </strong>
                      </span>
                      {isCharging && (
                        <span>
                          Đầy sau: <strong className="text-slate-800">25 phút</strong>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!isRentable}
                      onClick={() => void handleSelectVehicle(veh.vehicleId)}
                      className={`w-full py-2.5 rounded-xl text-xs font-semibold transition ${
                        isRentable
                          ? 'bg-[#0052CC] hover:bg-[#0043A8] text-white'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {isRentable
                        ? '🔑 Đặt xe này ngay'
                        : isReserved
                          ? '🔒 Đã có sinh viên giữ'
                          : isCharging
                            ? '⚡ Đang sạc pin'
                            : 'Không khả dụng'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: CHỖ ĐỖ XE (STU_UC05_ParkingStatus) */}
          {activeTab === 'SLOTS' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {hubDetail.slots.map((slot) => {
                  const isFree = slot.status === 'AVAILABLE';
                  const isReserved = slot.status === 'RESERVED';
                  return (
                    <div
                      key={slot.slotId}
                      className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-3.5"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="font-bold text-base text-slate-900">Ô đỗ {slot.slotId}</h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            🏠 {slot.zone ?? 'Dãy A - Khu mái che Solar'}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${
                            isFree
                              ? 'bg-emerald-50 text-emerald-700'
                              : isReserved
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isFree ? '● Còn trống' : isReserved ? '● Đang giữ chỗ' : '● Đã có xe gửi'}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={!isFree}
                        onClick={() => {
                          void navigator.clipboard?.writeText(slot.slotId);
                          window.dispatchEvent(
                            new CustomEvent('mobility:select-slot', {
                              detail: { hubId: selectedHubId, slotId: slot.slotId },
                            }),
                          );
                        }}
                        className={`w-full py-2.5 rounded-xl text-xs font-semibold transition ${
                          isFree
                            ? 'bg-[#0052CC] hover:bg-[#0043A8] text-white'
                            : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {isFree
                          ? '⊕ Đặt chỗ ô này'
                          : isReserved
                            ? '🔒 Đã có sinh viên giữ'
                            : `🕒 Đang bận (Dự kiến rời: ${slot.estimatedLeaveTime ?? '11:30'})`}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="bg-blue-50/70 border border-blue-100 rounded-xl px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
                <span className="text-[#0052CC] font-bold">ⓘ</span>
                <span>
                  Sinh viên có quyền giữ chỗ tối đa <strong>15 phút</strong> trước khi đến trạm. Hệ
                  thống sẽ tự động hủy nếu không quét mã xác nhận tại trụ quét thẻ.
                </span>
              </div>
            </div>
          )}

          {/* TAB 3: CỔNG SẠC (STU_UC05_ChargingStatus + TC-M2-12) */}
          {activeTab === 'PORTS' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {hubDetail.ports.map((port) => {
                  const isFree = port.status === 'AVAILABLE';
                  const isCharging = port.status === 'IN_USE' || port.status === 'CHARGING';
                  return (
                    <div
                      key={port.portId}
                      className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0052CC] flex items-center justify-center text-lg">
                            ⛽
                          </div>
                          <div>
                            <h4 className="font-bold text-sm text-slate-900">
                              Cổng sạc {port.portNumber ?? port.portId}
                            </h4>
                            <p className="text-xs text-slate-500">
                              Khu A1 • Cổng {port.portId}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${
                            isFree
                              ? 'bg-emerald-50 text-emerald-700'
                              : isCharging
                                ? 'bg-blue-50 text-[#0052CC]'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {isFree ? 'Sẵn sàng' : isCharging ? 'Đang sạc' : 'Đã đặt trước'}
                        </span>
                      </div>

                      <div className="bg-slate-50 rounded-xl p-3 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500">⚡ Công suất điện</span>
                          <span className="font-bold text-slate-900">
                            {port.powerOutput ?? (port.portType.includes('DC') ? 22 : 7)} kW
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Tình trạng sạc:</span>
                          <span
                            className={`font-semibold ${
                              isFree
                                ? 'text-emerald-600'
                                : isCharging
                                  ? 'text-[#0052CC]'
                                  : 'text-amber-600'
                            }`}
                          >
                            {isFree
                              ? 'Sẵn sàng sạc'
                              : isCharging
                                ? `${port.chargeProgress ?? 68}% (còn ${port.remainingMinutes ?? 25}p)`
                                : `Lúc ${port.nextAppointment ?? '10:00'}`}
                          </span>
                        </div>
                        {isCharging && (
                          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0052CC] rounded-full"
                              style={{ width: `${port.chargeProgress ?? 68}%` }}
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleInspectPort(port.portId)}
                          className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600"
                          title="Xem loại xe tương thích (TC-M2-12)"
                        >
                          Xe hỗ trợ
                        </button>
                        <button
                          type="button"
                          disabled={!isFree}
                          onClick={() => {
                            void navigator.clipboard?.writeText(port.portId);
                            window.dispatchEvent(
                              new CustomEvent('mobility:select-port', {
                                detail: { hubId: selectedHubId, portId: port.portId },
                              }),
                            );
                          }}
                          className={`flex-1 py-2 rounded-xl text-xs font-semibold transition ${
                            isFree
                              ? 'bg-[#0052CC] hover:bg-[#0043A8] text-white'
                              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {isFree
                            ? '⚡ Đăng ký sạc cổng này'
                            : isCharging
                              ? `🕒 Đang sạc (còn ${port.remainingMinutes ?? 25}p)`
                              : '🔒 Đã có lịch hẹn'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedPortDetail && (
                <div className="bg-white border border-blue-200 rounded-xl p-4 text-xs flex items-center justify-between shadow-2xs">
                  <div>
                    <span className="font-bold text-[#0052CC] block">
                      Danh sách phương tiện tương thích — Cổng {selectedPortDetail.port.portId} (
                      {selectedPortDetail.port.portType})
                    </span>
                    <span className="text-slate-700 mt-0.5 block">
                      Hỗ trợ sạc: <strong>{selectedPortDetail.compatibleVehicleTypes.join(', ')}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPortDetail(null)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 font-semibold"
                  >
                    Đóng
                  </button>
                </div>
              )}

              <div className="bg-blue-50/70 border border-blue-100 rounded-xl px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
                <span className="text-[#0052CC] font-bold">ⓘ</span>
                <span>
                  Tự động ngắt khi pin đạt 100%. Vui lòng di chuyển phương tiện trong vòng{' '}
                  <strong>15 phút</strong> sau khi sạc xong để nhường vị trí cho sinh viên khác.
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Footer chuẩn Figma */}
      <footer className="pt-3 border-t border-slate-200/70 text-[11px] text-slate-400">
        © 2026 Smart E-Mobility Hub — Đại học Quốc gia TP.HCM.
      </footer>
    </div>
  );
};