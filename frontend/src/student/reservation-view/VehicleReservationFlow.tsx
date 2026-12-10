import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BatteryCharging,
  Bike,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Footprints,
  MapPin,
  Navigation,
  ParkingCircle,
  RotateCcw,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';
import { VnuRealMap, type MapHubPin } from '../search-view/VnuRealMap';
import { MIN_RENTAL_BATTERY_LEVEL, VEHICLE_PICKUP_HOLD_MINUTES } from './reservationRules';
import {
  ConfirmCancelModal,
  CountdownHeader,
  GeoCoords,
  HubSummary,
  QrCodeSvg,
  RouteMapPreview,
  formatAnchorLabel,
  formatCountdownMMSS,
  formatDateShort,
  formatDistanceLabel,
  formatOtpTriplets,
  formatShortCode,
  formatSlotLabel,
  formatTimeHHMM,
  formatWalkLabel,
  getHubDisplayName,
  haversineKm,
  inferVehicleCategory,
  requestBrowserGeo,
} from './M3Primitives';

interface VehicleItem {
  vehicleId: string;
  name: string;
  licensePlate: string;
  batteryLevel: number;
  status: string;
  currentSlot?: { slotId: string } | null;
  currentHub?: { hubId: string; name: string } | null;
}

interface PickupCodeData {
  reservationId: string;
  otpCode: string;
  qrCode: string;
  expiresAt: string;
}

interface ActiveReservationDetail {
  reservationId: string;
  vehicleId: string;
  returnHubId: string;
  status: string;
  expiryTime: string;
  returnTime?: string;
  returnSlotId?: string | null;
  otpCode: string;
  qrCode: string;
  vehicleName?: string;
  licensePlate?: string;
  batteryLevel?: number;
  originHubId?: string;
  originHubName?: string;
  originSlotId?: string | null;
  returnHubName?: string;
}

interface ActiveTripDetail {
  tripId: string;
  vehicleId: string;
  startHubId: string;
  startTime: string;
  vehicleName?: string;
  licensePlate?: string;
  batteryLevel?: number;
  startHubName?: string;
  returnHubId?: string;
  returnHubName?: string;
  returnSlotId?: string | null;
  returnTime?: string | null;
}

interface ActiveStatePayload {
  reservation: ActiveReservationDetail | null;
  trip: ActiveTripDetail | null;
}

interface ReturnSummary {
  vehicleId: string;
  vehicleName: string;
  licensePlate: string;
  batteryLevel?: number;
  startHubName: string;
  startTimeText: string;
  endHubName: string;
  endTimeText: string;
  durationMinutes: number;
  slotId: string;
  nextStatus: string;
}

type VehicleScreen = 'booking' | 'success' | 'qr' | 'trip' | 'returned';

function defaultReturnTimeInput(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function buildReturnIsoFromTimeInput(timeText: string): string | null {
  const [hh, mm] = timeText.split(':').map(Number);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  const target = new Date();
  target.setHours(hh, mm, 0, 0);
  if (target.getTime() <= Date.now() + 5 * 60_000) {
    target.setDate(target.getDate() + 1);
  }
  return target.toISOString();
}

export const VehicleReservationFlow: React.FC<{
  preselectedHubId?: string;
  preselectedVehicleId?: string;
  onGoHome?: () => void;
}> = ({ preselectedHubId, preselectedVehicleId, onGoHome }) => {
  const { token, fullName } = useAuth();

  const [screen, setScreen] = useState<VehicleScreen>('booking');
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [userCoords, setUserCoords] = useState<GeoCoords | null>(null);

  const [originHubId, setOriginHubId] = useState(preselectedHubId || '');
  const [returnHubId, setReturnHubId] = useState('');
  const [returnTimeInput, setReturnTimeInput] = useState(defaultReturnTimeInput);
  const [agreed, setAgreed] = useState(false);

  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(preselectedVehicleId || '');

  const [reservationDetail, setReservationDetail] = useState<ActiveReservationDetail | null>(null);
  const [pickupCode, setPickupCode] = useState<PickupCodeData | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const [activeTrip, setActiveTrip] = useState<ActiveTripDetail | null>(null);
  const [returnChargingPortId, setReturnChargingPortId] = useState('');
  const [returnSummary, setReturnSummary] = useState<ReturnSummary | null>(null);

  const [nowMs, setNowMs] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    void requestBrowserGeo().then((coords) => {
      if (coords) setUserCoords(coords);
    });
  }, []);

  useEffect(() => {
    if (preselectedHubId) {
      setOriginHubId(preselectedHubId);
    }
    if (preselectedVehicleId) {
      setSelectedVehicleId(preselectedVehicleId);
    }
  }, [preselectedHubId, preselectedVehicleId]);

  const loadHubs = async () => {
    if (!token) return;
    try {
      const res = await apiRequest<ApiEnvelope<HubSummary[]>>('/reservations/hubs', {}, token);
      if (!Array.isArray(res.data)) throw new Error('Dữ liệu Hub trả về không hợp lệ.');
      const list = res.data;
      setHubs(list);
      if (list.length > 0) {
        const preferredOrigin =
          preselectedHubId && list.some((hub) => hub.hubId === preselectedHubId)
            ? preselectedHubId
            : list[0].hubId;
        const nextOrigin = list.some((hub) => hub.hubId === originHubId)
          ? originHubId
          : preferredOrigin;
        setOriginHubId(nextOrigin);
        setReturnHubId((current) =>
          list.some((hub) => hub.hubId === current && current !== nextOrigin)
            ? current
            : list.find((hub) => hub.hubId !== nextOrigin)?.hubId || nextOrigin,
        );
        void loadVehicles(nextOrigin);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const loadVehicles = async (hubId = originHubId, preferredVehicleId?: string) => {
    if (!token || !hubId) return;
    try {
      const res = await apiRequest<ApiEnvelope<VehicleItem[]>>(
        `/reservations/vehicles?hubId=${encodeURIComponent(hubId)}&minBattery=${MIN_RENTAL_BATTERY_LEVEL}`,
        {},
        token,
      );
      if (!Array.isArray(res.data)) throw new Error('Dữ liệu phương tiện trả về không hợp lệ.');
      const list = res.data;
      setVehicles(list);
      const targetId = preferredVehicleId || selectedVehicleId;
      if (list.length > 0 && !list.some((v) => v.vehicleId === targetId)) {
        setSelectedVehicleId(list[0].vehicleId);
      } else if (targetId && list.some((v) => v.vehicleId === targetId)) {
        setSelectedVehicleId(targetId);
      } else if (list.length === 0) {
        setSelectedVehicleId('');
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const loadMyActiveState = async () => {
    if (!token) return;
    try {
      const res = await apiRequest<ApiEnvelope<ActiveStatePayload>>('/reservations/my-active', {}, token);
      if (!res.data) throw new Error('Không thể tải trạng thái đặt xe hiện tại.');
      const activeRes = res.data.reservation;
      const trip = res.data.trip;

      if (trip) {
        setActiveTrip(trip);
        setReservationDetail(activeRes);
        if (trip.returnHubId) setReturnHubId(trip.returnHubId);
        setScreen('trip');
        return;
      }

      if (activeRes) {
        setReservationDetail(activeRes);
        setReturnHubId(activeRes.returnHubId);
        setPickupCode({
          reservationId: activeRes.reservationId,
          otpCode: activeRes.otpCode,
          qrCode: activeRes.qrCode,
          expiresAt: activeRes.expiryTime,
        });
        setOtpInput(activeRes.otpCode);
        setScreen((prev) => (prev === 'success' ? 'success' : 'qr'));
      } else {
        setReservationDetail(null);
        setPickupCode(null);
        setActiveTrip(null);
        setScreen((prev) => (prev === 'returned' ? 'returned' : 'booking'));
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    if (!token) return;
    void loadHubs();
    void loadMyActiveState();
    void loadVehicles(originHubId, preselectedVehicleId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.vehicleId === selectedVehicleId) ?? vehicles[0] ?? null,
    [vehicles, selectedVehicleId],
  );

  const activeOriginHubId = reservationDetail?.originHubId || originHubId;
  const activeReturnHubId = reservationDetail?.returnHubId || returnHubId;
  const originHubObj = hubs.find((h) => h.hubId === activeOriginHubId);
  const returnHubObj = hubs.find((h) => h.hubId === activeReturnHubId);
  const originHubName = getHubDisplayName(hubs, activeOriginHubId, reservationDetail?.originHubName);
  const returnHubName = getHubDisplayName(hubs, activeReturnHubId, reservationDetail?.returnHubName);
  const pickupMapHubs = useMemo<MapHubPin[]>(
    () =>
      hubs.map((hub) => ({
        hubId: hub.hubId,
        name: hub.name,
        availableVehicles: hub.availableVehicles,
        latitude: hub.location.latitude,
        longitude: hub.location.longitude,
      })),
    [hubs],
  );
  const pickupMapUserLocation = useMemo(
    () => (userCoords ? { ...userCoords, label: 'Vị trí của bạn' } : null),
    [userCoords],
  );

  const originDistanceKm = useMemo(() => {
    return userCoords && originHubObj ? haversineKm(userCoords, originHubObj.location) : null;
  }, [userCoords, originHubObj]);

  const handleReserveVehicle = async () => {
    if (!selectedVehicle) return;
    if (!agreed) {
      setError('Vui lòng xác nhận cam kết tuân thủ quy định sử dụng phương tiện.');
      return;
    }
    if (!returnHubId) {
      setError('Vui lòng chọn Hub trả xe.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const returnIso = buildReturnIsoFromTimeInput(returnTimeInput);
      if (!returnIso) {
        throw new Error('Vui lòng chọn giờ trả xe hợp lệ.');
      }
      const res = await apiRequest<
        ApiEnvelope<{
          reservationId: string;
          vehicleId: string;
          returnHubId: string;
          expiryTime: string;
          returnTime?: string;
          returnSlotId?: string | null;
          status: string;
        }>
      >(
        '/reservations/vehicles/reserve',
        {
          method: 'POST',
          body: JSON.stringify({
            vehicleId: selectedVehicle.vehicleId,
            returnHubId,
            returnTime: returnIso,
          }),
        },
        token,
      );

      if (!res.data) throw new Error('Máy chủ chưa trả về thông tin đơn đặt xe.');
      const codeRes = await apiRequest<ApiEnvelope<PickupCodeData>>(
        `/reservations/pickup/${encodeURIComponent(res.data.reservationId)}/code`,
        {},
        token,
      );
      if (!codeRes.data?.otpCode || !codeRes.data.qrCode || !codeRes.data.expiresAt) {
        throw new Error('Máy chủ chưa trả về mã nhận xe hợp lệ.');
      }
      const codeData = codeRes.data;
      setPickupCode(codeData);
      setOtpInput(codeData.otpCode);
      setReservationDetail({
        reservationId: res.data.reservationId,
        vehicleId: selectedVehicle.vehicleId,
        returnHubId,
        status: res.data.status,
        expiryTime: codeData.expiresAt,
        returnTime: res.data.returnTime,
        returnSlotId: res.data.returnSlotId ?? null,
        otpCode: codeData.otpCode,
        qrCode: codeData.qrCode,
        vehicleName: selectedVehicle.name,
        licensePlate: selectedVehicle.licensePlate,
        batteryLevel: selectedVehicle.batteryLevel,
        originHubId,
        originHubName,
        originSlotId: selectedVehicle.currentSlot?.slotId ?? null,
        returnHubName: getHubDisplayName(hubs, returnHubId),
      });
      setScreen('success');
      await loadVehicles(originHubId);
      await loadHubs();
    } catch (err) {
      setError((err as Error).message);
      await loadVehicles(originHubId);
      await loadHubs();
    } finally {
      setBusy(false);
    }
  };

  const handleCancelReservation = async () => {
    if (!reservationDetail?.reservationId) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiRequest<ApiEnvelope>(
        `/reservations/vehicles/${encodeURIComponent(reservationDetail.reservationId)}/cancel`,
        { method: 'POST' },
        token,
      );
      setConfirmCancelOpen(false);
      setReservationDetail(null);
      setPickupCode(null);
      setOtpInput('');
      setScreen('booking');
      setMessage('Đã hủy đơn đặt xe và giải phóng phương tiện cùng ô đỗ trả xe.');
      await loadVehicles(originHubId);
      await loadHubs();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPickup = async () => {
    if (!reservationDetail?.reservationId) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const liveCoords = userCoords ?? (await requestBrowserGeo(5000));
      if (!liveCoords) {
        throw new Error('Cần bật định vị trình duyệt để xác minh bạn đang ở gần Hub nhận xe.');
      }

      const res = await apiRequest<ApiEnvelope<{ tripId: string; startTime: string; startHubId: string; vehicleId: string }>>(
        `/reservations/pickup/${encodeURIComponent(reservationDetail.reservationId)}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({
            code: otpInput.trim(),
            latitude: liveCoords.latitude,
            longitude: liveCoords.longitude,
          }),
        },
        token,
      );
      if (!res.data?.tripId || !res.data.vehicleId || !res.data.startHubId || !res.data.startTime) {
        throw new Error('Máy chủ chưa trả về dữ liệu hành trình hợp lệ.');
      }
      setActiveTrip({
        tripId: res.data.tripId,
        vehicleId: res.data.vehicleId,
        startHubId: res.data.startHubId,
        startTime: res.data.startTime,
        vehicleName: reservationDetail.vehicleName,
        licensePlate: reservationDetail.licensePlate,
        batteryLevel: reservationDetail.batteryLevel,
        startHubName: originHubName,
        returnHubId: reservationDetail.returnHubId,
        returnHubName,
        returnSlotId: reservationDetail.returnSlotId,
        returnTime: reservationDetail.returnTime,
      });
      setScreen('trip');
      setMessage('Mở khóa IoT thành công! Hành trình đã bắt đầu.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleReturnVehicle = async () => {
    if (!activeTrip) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const liveCoords = await requestBrowserGeo(5000);
      if (!liveCoords) {
        throw new Error('Cần bật định vị trình duyệt để xác minh trả xe tại Hub.');
      }
      const targetHubId = activeTrip.returnHubId || returnHubId;
      if (!targetHubId) throw new Error('Không xác định được Hub trả xe đã đăng ký.');
      const res = await apiRequest<ApiEnvelope<{ nextStatus: string; slotId: string }>>(
        '/reservations/return',
        {
          method: 'POST',
          body: JSON.stringify({
            vehicleId: activeTrip.vehicleId,
            hubId: targetHubId,
            chargingPortId: returnChargingPortId.trim() || undefined,
            latitude: liveCoords.latitude,
            longitude: liveCoords.longitude,
          }),
        },
        token,
      );
      if (!res.data?.slotId || !res.data.nextStatus) {
        throw new Error('Máy chủ chưa xác nhận vị trí và trạng thái sau khi trả xe.');
      }

      const startMs = new Date(activeTrip.startTime).getTime();
      const mins = Math.max(1, Math.round((Date.now() - startMs) / 60_000));
      setReturnSummary({
        vehicleId: activeTrip.vehicleId,
        vehicleName: activeTrip.vehicleName || activeTrip.vehicleId,
        licensePlate: activeTrip.licensePlate || activeTrip.vehicleId,
        batteryLevel: activeTrip.batteryLevel,
        startHubName: activeTrip.startHubName || getHubDisplayName(hubs, activeTrip.startHubId),
        startTimeText: formatTimeHHMM(activeTrip.startTime),
        endHubName: getHubDisplayName(hubs, targetHubId),
        endTimeText: formatTimeHHMM(new Date()),
        durationMinutes: mins,
        slotId: res.data.slotId,
        nextStatus: res.data.nextStatus,
      });
      setActiveTrip(null);
      setReservationDetail(null);
      setPickupCode(null);
      setReturnChargingPortId('');
      setScreen('returned');
      await loadVehicles(originHubId);
      await loadHubs();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copyOtp = () => {
    if (!pickupCode?.otpCode) return;
    void navigator.clipboard?.writeText(pickupCode.otpCode);
    setCopiedOtp(true);
    window.setTimeout(() => setCopiedOtp(false), 1800);
  };

  // --- SCREEN: UC06 SUCCESS (Figma Image 7) ---
  if (screen === 'success' && reservationDetail) {
    const countdownText = formatCountdownMMSS(pickupCode?.expiresAt || reservationDetail.expiryTime, nowMs);
    const shortOrderCode = formatShortCode('ORD', reservationDetail.reservationId);
    const anchorLabel = formatAnchorLabel(reservationDetail.originSlotId);
    const returnSlotLabel = reservationDetail.returnSlotId
      ? formatSlotLabel(reservationDetail.returnSlotId)
      : 'Đã giữ chỗ tại Hub';
    const returnTimeDisplay = reservationDetail.returnTime
      ? `${formatTimeHHMM(reservationDetail.returnTime)} · ${formatDateShort(reservationDetail.returnTime)}`
      : 'Trong ngày';

    return (
      <div className="m3-page m3-centered-wrap">
        <section className="m3-card m3-success-card">
          <div className="m3-success-icon">
            <Check size={30} strokeWidth={2.8} />
          </div>
          <h1>Đặt xe thành công!</h1>
          <p className="m3-success-intro">
            Hệ thống đã giữ phương tiện cho bạn. Bạn có {VEHICLE_PICKUP_HOLD_MINUTES} phút để đến Hub và xác nhận nhận xe.
          </p>

          <div className="m3-success-details">
            <div className="m3-info-line">
              <span className="m3-info-label">Mã đơn đặt</span>
              <span className="m3-info-value">{shortOrderCode}</span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">Phương tiện</span>
              <span className="m3-info-value">
                {reservationDetail.vehicleName}
                <small>{reservationDetail.licensePlate || reservationDetail.vehicleId}</small>
              </span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">Vị trí nhận xe</span>
              <span className="m3-info-value">
                {anchorLabel} - {originHubName}
              </span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">Thời gian nhận xe còn lại</span>
              <span className="m3-pill m3-pill-blue">
                <Timer size={12} /> {countdownText}
              </span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">Hub trả xe</span>
              <span className="m3-info-value">{returnHubName}</span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">Ô đỗ trả xe</span>
              <span className="m3-info-value">{returnSlotLabel}</span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">Thời gian trả xe</span>
              <span className="m3-info-value">{returnTimeDisplay}</span>
            </div>
          </div>

          <button type="button" className="m3-btn m3-btn-primary m3-full" onClick={() => setScreen('qr')}>
            Xem đơn đặt xe <ArrowRight size={16} />
          </button>

          <button
            type="button"
            className="m3-plain-link"
            onClick={() => (onGoHome ? onGoHome() : setScreen('qr'))}
          >
            Quay lại trang chủ
          </button>
        </section>
      </div>
    );
  }

  // --- SCREEN: UC07 PICKUP QR & OTP (Figma Image 6) ---
  if (screen === 'qr' && reservationDetail && pickupCode) {
    const countdownText = formatCountdownMMSS(pickupCode.expiresAt, nowMs);
    const pickupExpired = new Date(pickupCode.expiresAt).getTime() <= nowMs;
    const anchorLabel = formatAnchorLabel(reservationDetail.originSlotId);
    const battery = reservationDetail.batteryLevel;
    const distanceWalkText =
      userCoords && originHubObj
        ? formatWalkLabel(haversineKm(userCoords, originHubObj.location))
        : 'Cho phép định vị để xem khoảng cách từ vị trí của bạn.';

    return (
      <div className="m3-page">
        <h1 className="m3-page-title">Đơn đặt xe dùng chung</h1>

        <div className="m3-qr-layout">
          <section className="m3-card">
            <CountdownHeader
              label="THỜI GIAN NHẬN XE CÒN LẠI"
              timeText={countdownText}
              notice={
                <>
                  <AlertCircle size={15} />
                  <span>
                    Thời gian nhận xe tối đa <strong>{VEHICLE_PICKUP_HOLD_MINUTES} phút</strong>. Sau thời gian này, phương tiện không còn được giữ trước nữa.
                  </span>
                </>
              }
            />

            <div className="m3-step-label">XÁC THỰC MỞ KHÓA XE</div>
            <h2 className="m3-card-title" style={{ marginBottom: 6 }}>
              Mã nhận xe tại trụ
            </h2>
            <p className="m3-caption" style={{ marginTop: 0 }}>
              Di chuyển đến Trụ neo <strong>{anchorLabel}</strong> tại <strong>{originHubName}</strong> để nhận xe.
            </p>

            <div className="m3-qr-code-panel">
              <div className="m3-qr-paper">
                <QrCodeSvg seed={pickupCode.qrCode} />
                <small>QR chứa mã đơn và OTP; xác nhận demo bằng OTP bên cạnh</small>
              </div>
              <div>
                <div className="m3-step-label" style={{ color: '#50596a' }}>
                  MÃ OTP MỞ KHÓA
                </div>
                <strong className="m3-otp-code">{formatOtpTriplets(pickupCode.otpCode)}</strong>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <p className="m3-caption" style={{ margin: 0 }}>
                    Nhập 6 chữ số này trên bàn phím tại {anchorLabel} nếu không dùng camera quét mã.
                  </p>
                  <button type="button" className="m3-copy-btn" onClick={copyOtp} title="Sao chép mã OTP">
                    <Copy size={16} />
                  </button>
                </div>
                {copiedOtp && <small style={{ color: '#078450', fontWeight: 600 }}>Đã sao chép mã OTP</small>}
              </div>
            </div>

            <div className="m3-otp-verify-bar">
              <input
                aria-label="Nhập mã OTP mở khóa xe"
                placeholder="Nhập 6 số OTP"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
              />
              <button
                type="button"
                className="m3-btn m3-btn-success m3-grow"
                disabled={busy || pickupExpired || !otpInput.trim()}
                onClick={() => void handleVerifyPickup()}
              >
                <CheckCircle2 size={16} />
                Xác minh &amp; Mở khóa IoT (Nhận xe)
              </button>
            </div>

            {error && (
              <div className="m3-notice m3-notice-danger" style={{ marginBottom: 14 }}>
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}
            {message && (
              <div className="m3-notice m3-notice-success" style={{ marginBottom: 14 }}>
                <CheckCircle2 size={16} />
                <span>{message}</span>
              </div>
            )}

            <button
              type="button"
              className="m3-btn m3-btn-danger m3-full"
              disabled={busy}
              onClick={() => setConfirmCancelOpen(true)}
            >
              Hủy đơn đặt
            </button>
          </section>

          <aside className="m3-stack">
            <section className="m3-card">
              <div className="m3-section-head">
                <h2>
                  <Bike size={16} /> THÔNG TIN XE ĐÃ CHỌN
                </h2>
                <span className="m3-pill m3-pill-blue">
                  {reservationDetail.licensePlate || reservationDetail.vehicleId}
                </span>
              </div>

              <div className="m3-vehicle-photo-wrap">
                <Bike size={42} aria-hidden="true" />
                <div className="m3-vehicle-photo-caption">
                  {reservationDetail.vehicleName} · Ảnh xe chưa được kết nối
                </div>
              </div>

              <div className="m3-info-line">
                <span className="m3-info-label">
                  <BatteryCharging size={14} /> Mức pin hiện tại
                </span>
                <span className="m3-info-value">
                  {battery === undefined ? (
                    'Chưa có dữ liệu'
                  ) : (
                    <>
                      <span className="m3-meter">
                        <span className="m3-meter-fill" style={{ width: `${Math.min(100, battery)}%` }} />
                      </span>
                      {battery}%
                    </>
                  )}
                </span>
              </div>
              <div className="m3-info-line">
                <span className="m3-info-label">
                  <MapPin size={14} /> Vị trí xe
                </span>
                <span className="m3-info-value">
                  {anchorLabel} · {originHubName}
                </span>
              </div>
              <div className="m3-info-line">
                <span className="m3-info-label">
                  <Footprints size={14} /> Vị trí / Khoảng cách
                </span>
                <span className="m3-info-value">{distanceWalkText}</span>
              </div>
            </section>

            <section className="m3-card">
              <div className="m3-section-head">
                <h2>
                  <MapPin size={16} /> Vị trí trạm đón xe
                </h2>
                <span className="m3-pill m3-pill-blue">{originHubName}</span>
              </div>
              <div className="m3-pickup-map">
                <VnuRealMap
                  hubs={pickupMapHubs}
                  userLocation={pickupMapUserLocation}
                  expanded={false}
                  focusHubId={activeOriginHubId}
                  onLocateMe={() => {
                    void requestBrowserGeo().then((coords) => {
                      if (coords) setUserCoords(coords);
                    });
                  }}
                />
              </div>
              <p className="m3-caption">
                Khu vực trạm {originHubName} · Điểm trả dự kiến: {returnHubName} (
                {reservationDetail.returnSlotId ? formatSlotLabel(reservationDetail.returnSlotId) : 'Đã giữ chỗ'}).
              </p>
            </section>
          </aside>
        </div>

        <ConfirmCancelModal
          open={confirmCancelOpen}
          title="Xác nhận hủy đơn đặt xe?"
          description="Phương tiện và ô đỗ giữ trước tại Hub trả sẽ được giải phóng ngay về trạng thái trống."
          busy={busy}
          onClose={() => setConfirmCancelOpen(false)}
          onConfirm={() => void handleCancelReservation()}
        />
      </div>
    );
  }

  // --- SCREEN: UC08 ACTIVE TRIP TRACKING ---
  if (screen === 'trip' && activeTrip) {
    const elapsedSec = Math.max(0, Math.floor((nowMs - new Date(activeTrip.startTime).getTime()) / 1000));
    const elapsedText = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;
    const destHubId = activeTrip.returnHubId || returnHubId;
    const destHubName = getHubDisplayName(hubs, destHubId, activeTrip.returnHubName);
    const startHubObj = hubs.find((h) => h.hubId === activeTrip.startHubId);
    const destHubObj = hubs.find((h) => h.hubId === destHubId);
    const routeDistLabel =
      startHubObj && destHubObj
        ? formatDistanceLabel(haversineKm(startHubObj.location, destHubObj.location))
        : 'Chưa có dữ liệu';
    const targetReturnSlot = activeTrip.returnSlotId
      ? formatSlotLabel(activeTrip.returnSlotId)
      : 'Ô đỗ trống tại Hub';

    return (
      <div className="m3-page">
        <h1 className="m3-page-title">Hành trình đang diễn ra</h1>
        <div className="m3-trip-layout">
          <div className="m3-stack">
            <section className="m3-card">
              <div className="m3-vehicle-top">
                <span className="m3-vehicle-thumb">
                  <Bike size={22} />
                </span>
                <div className="m3-vehicle-copy">
                  <small className="m3-step-label" style={{ marginBottom: 0 }}>
                    MÃ PHƯƠNG TIỆN
                  </small>
                  <strong style={{ fontSize: 19 }}>{activeTrip.vehicleName || activeTrip.vehicleId}</strong>
                  <span style={{ color: '#0752ce', fontWeight: 700, fontSize: 13 }}>
                    {activeTrip.licensePlate || activeTrip.vehicleId}
                  </span>
                </div>
              </div>

              <div className="m3-trip-stats">
                <div className="m3-trip-stat">
                  <small>
                    <Clock3 size={13} /> Thời gian
                  </small>
                  <strong>{elapsedText}</strong>
                </div>
                <div className="m3-trip-stat">
                  <small>
                    <BatteryCharging size={13} /> Mức pin
                  </small>
                  <strong>{activeTrip.batteryLevel === undefined ? 'Chưa có dữ liệu' : `${activeTrip.batteryLevel}%`}</strong>
                </div>
                <div className="m3-trip-stat">
                  <small>
                    <Navigation size={13} /> Khoảng cách Hub
                  </small>
                  <strong>{routeDistLabel}</strong>
                </div>
              </div>
            </section>

            <section className="m3-card">
              <div className="m3-section-head">
                <h2>
                  <MapPin size={16} /> Vị trí Hub trả xe
                </h2>
                <span className="m3-pill m3-pill-blue">{destHubName}</span>
              </div>
              <RouteMapPreview originLabel={destHubName} variant="trip" />
            </section>
          </div>

          <div className="m3-stack">
            <section className="m3-card">
              <div className="m3-section-head">
                <h2>
                  <ParkingCircle size={17} /> Thông tin trả xe đã đăng ký
                </h2>
              </div>

              <div className="m3-notice m3-notice-info">
                <AlertCircle size={16} />
                <span>
                  Ô đỗ trả xe đã được giữ theo đơn đặt. Vị trí thực tế chưa được theo dõi bằng GPS phương tiện.
                </span>
              </div>

              <div className="m3-trip-info-grid">
                <div className="m3-trip-cell">
                  <small>Hub trả xe</small>
                  <strong>{destHubName}</strong>
                </div>
                <div className="m3-trip-cell">
                  <small>Vị trí ô đỗ trả xe</small>
                  <strong style={{ color: '#0752ce' }}>{targetReturnSlot}</strong>
                </div>
              </div>

              <div className="m3-field">
                <label className="m3-field-label">Cổng sạc khi trả xe (tùy chọn)</label>
                <input
                  className="m3-input"
                  placeholder="Ví dụ: PORT_M1 (để trống nếu chỉ đỗ xe)"
                  value={returnChargingPortId}
                  onChange={(e) => setReturnChargingPortId(e.target.value)}
                />
              </div>

              <div className="m3-instruction-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700 }}>
                  <ShieldCheck size={16} color="#008477" /> Hướng dẫn trả xe tại trụ
                </div>
                <ol>
                  <li>
                    Di chuyển xe vào đúng khu vực <strong>{destHubName}</strong>.
                  </li>
                  <li>
                    Đưa đầu xe vào ô đỗ trống (<strong>{targetReturnSlot}</strong>), đảm bảo xe đã vào chốt khóa an toàn.
                  </li>
                  <li>
                    Nhấn nút <strong>“Trả xe / Kết thúc chuyến đi”</strong> phía dưới để khóa IoT.
                  </li>
                </ol>
              </div>

              {error && (
                <div className="m3-notice m3-notice-danger" style={{ marginBottom: 14 }}>
                  <AlertCircle size={16} />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                className="m3-btn m3-btn-primary m3-full"
                disabled={busy}
                onClick={() => void handleReturnVehicle()}
              >
                <RotateCcw size={16} /> Trả xe / Kết thúc chuyến đi
              </button>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // --- SCREEN: UC08 RETURN SUCCESS ---
  if (screen === 'returned' && returnSummary) {
    return (
      <div className="m3-page m3-centered-wrap">
        <section className="m3-card m3-success-card" style={{ width: 'min(100%, 720px)' }}>
          <div className="m3-success-icon">
            <CheckCircle2 size={30} />
          </div>
          <h1>Trả phương tiện thành công!</h1>
          <div className="m3-success-details" style={{ marginTop: 18 }}>
            <div className="m3-info-line">
              <span className="m3-info-label">Phương tiện bàn giao</span>
              <span className="m3-info-value">
                {returnSummary.vehicleName} ({returnSummary.licensePlate})
              </span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">Hub bắt đầu</span>
              <span className="m3-info-value">
                {returnSummary.startHubName} · {returnSummary.startTimeText}
              </span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">Hub kết thúc</span>
              <span className="m3-info-value">
                {returnSummary.endHubName} · {returnSummary.endTimeText}
              </span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">Ô đỗ trả xe &amp; trạng thái</span>
              <span className="m3-pill m3-pill-teal">
                {formatSlotLabel(returnSummary.slotId)} · {returnSummary.nextStatus}
              </span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">Tổng thời gian</span>
              <span className="m3-info-value">{returnSummary.durationMinutes} phút</span>
            </div>
          </div>
          <button
            type="button"
            className="m3-btn m3-btn-primary m3-full"
            onClick={() => {
              setReturnSummary(null);
              setScreen('booking');
            }}
          >
            Đặt chuyến mới <ArrowRight size={16} />
          </button>
          {onGoHome && (
            <button type="button" className="m3-plain-link" onClick={onGoHome}>
              Quay lại trang chủ
            </button>
          )}
        </section>
      </div>
    );
  }

  // --- SCREEN: UC06 BOOKING (Figma Image 2) ---
  const selectedSlotLabel = selectedVehicle
    ? formatAnchorLabel(selectedVehicle.currentSlot?.slotId)
    : 'Chưa chọn xe';
  const distanceBannerText =
    originDistanceKm !== null
      ? userCoords
        ? `Cách vị trí của bạn ${formatDistanceLabel(originDistanceKm)} • ${vehicles.length} xe khả dụng`
        : `Khoảng cách tới điểm trả ${formatDistanceLabel(originDistanceKm)} • ${vehicles.length} xe khả dụng`
      : `${vehicles.length} xe khả dụng tại trạm`;

  return (
    <div className="m3-page">
      <h1 className="m3-page-title">Đặt xe dùng chung</h1>

      <div className="m3-booking-columns">
        {/* BƯỚC 1: Chọn điểm nhận & xe */}
        <section className="m3-card">
          <div className="m3-step-label">BƯỚC 1</div>
          <h2 className="m3-card-title">Chọn điểm nhận &amp; xe</h2>

          <div className="m3-field">
            <div className="m3-field-head">
              <label className="m3-field-label" htmlFor="m3-origin-hub">
                <MapPin size={15} /> 1. Chọn Hub nhận xe
              </label>
              <span className="m3-pill m3-pill-green">{vehicles.length} xe khả dụng</span>
            </div>
            <select
              id="m3-origin-hub"
              className="m3-select"
              value={originHubId}
              onChange={(e) => {
                const nextHub = e.target.value;
                setOriginHubId(nextHub);
                if (returnHubId === nextHub && hubs.length > 1) {
                  const alt = hubs.find((h) => h.hubId !== nextHub);
                  if (alt) setReturnHubId(alt.hubId);
                }
                void loadVehicles(nextHub);
              }}
            >
              {hubs.map((h) => (
                <option key={h.hubId} value={h.hubId}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>

          <p className="m3-inline-meta">
            <Footprints size={14} /> {distanceBannerText}
          </p>

          <div className="m3-field-head" style={{ marginBottom: 10 }}>
            <strong style={{ fontSize: 13.5 }}>2. Chọn phương tiện</strong>
            <span className="m3-field-hint">Nhấn thẻ để chọn</span>
          </div>

          <div className="m3-vehicle-list">
            {vehicles.length === 0 ? (
              <div className="m3-notice m3-notice-warning">
                <AlertCircle size={16} />
                <span>Hiện không có xe khả dụng (pin trên {MIN_RENTAL_BATTERY_LEVEL}%) tại {originHubName}. Vui lòng chọn Hub khác.</span>
              </div>
            ) : (
              vehicles.map((item) => {
                const isChosen = selectedVehicle?.vehicleId === item.vehicleId;
                const slotText = formatAnchorLabel(item.currentSlot?.slotId);
                return (
                  <button
                    key={item.vehicleId}
                    type="button"
                    className={`m3-vehicle-item ${isChosen ? 'is-chosen' : ''}`}
                    onClick={() => setSelectedVehicleId(item.vehicleId)}
                  >
                    <div className="m3-vehicle-top">
                      <span className="m3-vehicle-thumb">
                        <Bike size={20} />
                      </span>
                      <div className="m3-vehicle-copy">
                        <div className="m3-vehicle-name-row">
                          <strong>{item.name}</strong>
                          {isChosen && <span className="m3-pill m3-pill-blue">• Đang chọn</span>}
                        </div>
                        <small>
                          Mã: {item.licensePlate} • {slotText}
                        </small>
                      </div>
                      {isChosen ? (
                        <CheckCircle2 size={20} color="#0752ce" />
                      ) : (
                        <span className="m3-pill" style={{ background: '#f3f5fb', color: '#475166' }}>
                          Chọn
                        </span>
                      )}
                    </div>
                    <div className="m3-vehicle-meta-row">
                      <span className="m3-battery-ok">
                        <BatteryCharging size={13} /> Pin {item.batteryLevel}%
                      </span>
                      <span>
                        <MapPin size={13} /> {slotText}
                      </span>
                      <span>{inferVehicleCategory(item.name)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="m3-notice m3-notice-warning">
            <Clock3 size={16} />
            <span>
              <strong>Lưu ý thời gian:</strong> Thời gian giữ chỗ tối đa {VEHICLE_PICKUP_HOLD_MINUTES} phút sau khi nhấn Xác nhận đặt xe.
            </span>
          </div>
        </section>

        {/* BƯỚC 2: Chọn điểm trả & xác nhận */}
        <section className="m3-card">
          <div className="m3-step-label">BƯỚC 2</div>
          <h2 className="m3-card-title">Chọn điểm trả &amp; xác nhận</h2>

          <div className="m3-user-panel">
            <span className="m3-user-panel-eyebrow">SINH VIÊN THỰC HIỆN ĐẶT XE</span>
            <strong>{fullName || 'Tài khoản của bạn'}</strong>
            <span className="m3-pill m3-pill-green">Đã xác thực tài khoản</span>
            <small>Đại học Quốc gia TP. Hồ Chí Minh</small>
          </div>

          <div className="m3-field">
            <div className="m3-field-head">
              <span className="m3-field-label">Điểm nhận xe</span>
              <span className="m3-field-hint">Cố định theo vị trí xe</span>
            </div>
            <div className="m3-readonly-box">
              <span className="m3-readonly-dot" />
              <span>
                {originHubName} <span style={{ color: '#8d96aa' }}>|</span> {selectedSlotLabel}
              </span>
            </div>
          </div>

          <div className="m3-field">
            <div className="m3-field-head">
              <label className="m3-field-label" htmlFor="m3-return-hub">
                <MapPin size={15} /> Điểm trả xe dự kiến
              </label>
              {returnHubObj && (
                <span className="m3-field-hint">Còn {returnHubObj.availableSlots} ô đỗ trống</span>
              )}
            </div>
            <select
              id="m3-return-hub"
              className="m3-select"
              value={returnHubId}
              onChange={(e) => setReturnHubId(e.target.value)}
            >
              {hubs.map((h) => (
                <option key={h.hubId} value={h.hubId}>
                  {h.name} ({h.availableSlots} chỗ trống)
                </option>
              ))}
            </select>
          </div>

          <div className="m3-field">
            <div className="m3-field-head">
              <label className="m3-field-label" htmlFor="m3-return-time">
                Thời gian trả xe dự kiến
              </label>
              <span className="m3-field-hint">Giờ đã qua sẽ chuyển sang ngày mai</span>
            </div>
            <input
              id="m3-return-time"
              type="time"
              className="m3-input"
              value={returnTimeInput}
              onChange={(e) => setReturnTimeInput(e.target.value)}
            />
          </div>

          <div className="m3-notice m3-notice-warning">
            <AlertCircle size={16} />
            <span>
              <strong>Lưu ý:</strong> Hub và thời gian trả xe sẽ không được thay đổi sau khi xác nhận đặt xe.
            </span>
          </div>

          <label className="m3-check-row">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              Tôi cam kết tuân thủ quy định an toàn giao thông và quy chế sử dụng phương tiện xanh của ĐHQG-HCM.
            </span>
          </label>

          {error && (
            <div className="m3-notice m3-notice-danger" style={{ marginBottom: 14 }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}
          {message && (
            <div className="m3-notice m3-notice-success" style={{ marginBottom: 14 }}>
              <CheckCircle2 size={16} />
              <span>{message}</span>
            </div>
          )}

          <div className="m3-btn-row">
            <button
              type="button"
              className="m3-btn m3-btn-primary m3-grow"
              disabled={busy || !selectedVehicle || !agreed}
              onClick={() => void handleReserveVehicle()}
            >
              <CheckCircle2 size={16} /> Xác nhận đặt xe
            </button>
            <button
              type="button"
              className="m3-btn m3-btn-outline"
              disabled={busy}
              onClick={() => {
                setError('');
                setMessage('');
                if (vehicles.length > 0) setSelectedVehicleId(vehicles[0].vehicleId);
                void loadVehicles(originHubId);
              }}
            >
              <RotateCcw size={15} /> Làm mới danh sách
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
