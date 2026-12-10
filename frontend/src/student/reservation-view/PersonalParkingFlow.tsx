import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bike,
  Calendar,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  LogIn,
  LogOut,
  MapPin,
  Timer,
  X,
} from 'lucide-react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';
import { VnuRealMap, type MapHubPin } from '../search-view/VnuRealMap';
import { PERSONAL_PARKING_CHECKIN_HOLD_MINUTES } from './reservationRules';
import {
  ConfirmCancelModal,
  CountdownHeader,
  GeoCoords,
  HubSummary,
  QrCodeSvg,
  formatCountdownMMSS,
  formatDateShort,
  formatOtpSpaced,
  formatShortCode,
  formatSlotLabel,
  formatTimeHHMM,
  getHubDisplayName,
  requestBrowserGeo,
} from './M3Primitives';

interface ParkingSlotItem {
  slotId: string;
  hubId: string;
  status: string;
}

interface ParkingTicketData {
  ticketId: string;
  slotId: string;
  hubId?: string;
  hubName?: string;
  startTime: string;
  endTime: string;
  qrCode: string;
  pinCode?: string;
  licensePlate: string;
  holdExpiresAt: string;
  checkedInAt?: string | null;
}

interface ActiveParkingPayload {
  parkingTicket: ParkingTicketData | null;
}

type ParkingScreen = 'booking' | 'success' | 'qr' | 'ticket';
type ExtendOptionId = '+1h' | '+2h' | '+4h' | 'eod';

function defaultParkingSchedule() {
  const start = new Date(Date.now() + 30 * 60 * 1000);
  start.setSeconds(0, 0);
  let end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
  if (end.getDate() !== start.getDate()) {
    start.setDate(start.getDate() + 1);
    start.setHours(8, 0, 0, 0);
    end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
  }
  const date = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  const arrival = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`;
  const leave = `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`;
  return { date, arrival, leave };
}

function combineDateAndTime(dateStr: string, timeStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = timeStr.split(':').map(Number);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return new Date(Number.NaN);
  }
  const d = new Date(year, (month || 1) - 1, day || 1, hour || 0, minute || 0, 0, 0);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return new Date(Number.NaN);
  }
  return d;
}

export const PersonalParkingFlow: React.FC<{
  preselectedHubId?: string;
  preselectedSlotId?: string;
  onGoHome?: () => void;
}> = ({ preselectedHubId, preselectedSlotId, onGoHome }) => {
  const { token, fullName } = useAuth();

  const [screen, setScreen] = useState<ParkingScreen>('booking');
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [userCoords, setUserCoords] = useState<GeoCoords | null>(null);
  const [parkingHubId, setParkingHubId] = useState(preselectedHubId || '');
  const [slots, setSlots] = useState<ParkingSlotItem[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState(preselectedSlotId || '');

  const [initialSchedule] = useState(defaultParkingSchedule);
  const [dateStr, setDateStr] = useState(initialSchedule.date);
  const [arrivalTime, setArrivalTime] = useState(initialSchedule.arrival);
  const [leaveTime, setLeaveTime] = useState(initialSchedule.leave);
  const [licensePlate, setLicensePlate] = useState('');

  const [activeTicket, setActiveTicket] = useState<ParkingTicketData | null>(null);
  const [extendChoice, setExtendChoice] = useState<ExtendOptionId>('+2h');
  const [copiedPin, setCopiedPin] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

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
    if (preselectedHubId) setParkingHubId(preselectedHubId);
    if (preselectedSlotId) setSelectedSlotId(preselectedSlotId);
  }, [preselectedHubId, preselectedSlotId]);

  const loadHubs = async () => {
    if (!token) return;
    try {
      const res = await apiRequest<ApiEnvelope<HubSummary[]>>('/reservations/hubs', {}, token);
      if (!Array.isArray(res.data)) throw new Error('Dữ liệu Hub trả về không hợp lệ.');
      const list = res.data;
      setHubs(list);
      if (list.length > 0) {
        const selectedHub =
          preselectedHubId && list.some((hub) => hub.hubId === preselectedHubId)
            ? preselectedHubId
            : list.some((hub) => hub.hubId === parkingHubId)
              ? parkingHubId
              : list[0].hubId;
        setParkingHubId(selectedHub);
        void loadParkingSlots(selectedHub, preselectedSlotId);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const loadParkingSlots = async (
    hubId = parkingHubId,
    preferredSlotId?: string,
    dStr = dateStr,
    aTime = arrivalTime,
    lTime = leaveTime,
  ) => {
    if (!token || !hubId) return;
    setError('');
    try {
      const startDate = combineDateAndTime(dStr, aTime);
      const endDate = combineDateAndTime(dStr, lTime);
      if (
        Number.isNaN(startDate.getTime()) ||
        Number.isNaN(endDate.getTime()) ||
        endDate <= startDate
      ) {
        setSlots([]);
        setSelectedSlotId('');
        setError('Vui lòng chọn ngày và khung giờ đỗ hợp lệ.');
        return;
      }
      const query = new URLSearchParams({ hubId });
      query.set('startTime', startDate.toISOString());
      query.set('endTime', endDate.toISOString());
      const res = await apiRequest<ApiEnvelope<ParkingSlotItem[]>>(
        `/reservations/parking/slots?${query.toString()}`,
        {},
        token,
      );
      if (!Array.isArray(res.data)) throw new Error('Dữ liệu ô đỗ trả về không hợp lệ.');
      const list = res.data;
      setSlots(list);
      const targetSlot = preferredSlotId || selectedSlotId;
      if (targetSlot && list.some((s) => s.slotId === targetSlot)) {
        setSelectedSlotId(targetSlot);
      } else {
        setSelectedSlotId(list.length > 0 ? list[0].slotId : '');
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const loadActiveParking = async () => {
    if (!token) return;
    try {
      const res = await apiRequest<ApiEnvelope<ActiveParkingPayload>>('/reservations/my-active', {}, token);
      if (!res.data) throw new Error('Không thể tải trạng thái vé đỗ hiện tại.');
      const ticket = res.data.parkingTicket;
      if (ticket) {
        setActiveTicket(ticket);
        setScreen((prev) => {
          if (prev !== 'booking') return prev;
          return ticket.checkedInAt ? 'ticket' : 'qr';
        });
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    if (!token) return;
    void loadHubs();
    void loadParkingSlots(parkingHubId, preselectedSlotId);
    void loadActiveParking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleReserveParking = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (!selectedSlotId) {
        throw new Error('Vui lòng chọn một ô đỗ còn trống trước khi xác nhận.');
      }
      const startDate = combineDateAndTime(dateStr, arrivalTime);
      const endDate = combineDateAndTime(dateStr, leaveTime);
      const normalizedPlate = licensePlate.trim();
      if (
        Number.isNaN(startDate.getTime()) ||
        Number.isNaN(endDate.getTime()) ||
        endDate <= startDate ||
        startDate.getTime() < Date.now() - 60_000
      ) {
        throw new Error('Vui lòng chọn ngày và khung giờ đỗ hợp lệ trong tương lai.');
      }
      if (!normalizedPlate) {
        throw new Error('Vui lòng nhập biển số xe cá nhân.');
      }

      const res = await apiRequest<ApiEnvelope<ParkingTicketData>>(
        '/reservations/parking/reserve',
        {
          method: 'POST',
          body: JSON.stringify({
            slotId: selectedSlotId,
            startTime: startDate.toISOString(),
            endTime: endDate.toISOString(),
            licensePlate: normalizedPlate,
          }),
        },
        token,
      );

      if (!res.data?.ticketId || !res.data.qrCode || !res.data.pinCode) {
        throw new Error('Máy chủ chưa trả về vé đỗ hợp lệ.');
      }
      setActiveTicket(res.data);
      setScreen('success');
      await loadParkingSlots(parkingHubId);
    } catch (err) {
      await loadParkingSlots(parkingHubId);
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckInAndOpenTicket = async () => {
    if (!activeTicket) return;
    if (activeTicket.checkedInAt) {
      setScreen('ticket');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<ApiEnvelope<ParkingTicketData>>(
        `/reservations/parking/${encodeURIComponent(activeTicket.ticketId)}/checkin`,
        { method: 'POST' },
        token,
      );
      if (!res.data?.ticketId) throw new Error('Máy chủ chưa xác nhận check-in.');
      setActiveTicket(res.data);
      setScreen('ticket');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const getExtendMinutes = (option: ExtendOptionId, ticket: ParkingTicketData): number => {
    if (option === '+1h') return 60;
    if (option === '+2h') return 120;
    if (option === '+4h') return 240;
    const end = new Date(ticket.endTime);
    const eod = new Date(end);
    eod.setHours(22, 0, 0, 0);
    const diff = Math.round((eod.getTime() - end.getTime()) / 60_000);
    return Math.max(0, diff);
  };

  const handleExtendParking = async () => {
    if (!activeTicket) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const extraMinutes = getExtendMinutes(extendChoice, activeTicket);
      if (extraMinutes <= 0) {
        throw new Error('Khung giờ hiện tại đã kết thúc trong ngày; hãy chọn một khoảng gia hạn hợp lệ.');
      }
      const res = await apiRequest<ApiEnvelope<ParkingTicketData>>(
        `/reservations/parking/${encodeURIComponent(activeTicket.ticketId)}/extend`,
        {
          method: 'POST',
          body: JSON.stringify({ extraMinutes }),
        },
        token,
      );
      if (!res.data?.ticketId) throw new Error('Máy chủ chưa xác nhận gia hạn vé.');
      setActiveTicket(res.data);
      setMessage(
        `Đã gia hạn thêm ${extraMinutes >= 60 ? `${(extraMinutes / 60).toFixed(0)} giờ` : `${extraMinutes} phút`}.`,
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCancelParking = async () => {
    if (!activeTicket) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiRequest<ApiEnvelope>(
        `/reservations/parking/${encodeURIComponent(activeTicket.ticketId)}/cancel`,
        { method: 'POST' },
        token,
      );
      setConfirmCancelOpen(false);
      setActiveTicket(null);
      setScreen('booking');
      setMessage('Đã hủy đơn đặt chỗ đỗ và giải phóng ô đỗ.');
      await loadParkingSlots(parkingHubId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copyPin = () => {
    if (!activeTicket?.pinCode) return;
    void navigator.clipboard?.writeText(activeTicket.pinCode);
    setCopiedPin(true);
    window.setTimeout(() => setCopiedPin(false), 1800);
  };

  const ticketHubId = activeTicket?.hubId || parkingHubId;
  const ticketHubName = getHubDisplayName(hubs, ticketHubId, activeTicket?.hubName);
  const parkingMapHubs = useMemo<MapHubPin[]>(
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
  const parkingMapUserLocation = useMemo(
    () => (userCoords ? { ...userCoords, label: 'Vị trí của bạn' } : null),
    [userCoords],
  );

  // --- SCREEN: UC09 SUCCESS (Figma Image 3) ---
  if (screen === 'success' && activeTicket) {
    const shortCode = formatShortCode('PARK', activeTicket.ticketId);
    const slotLabel = formatSlotLabel(activeTicket.slotId);
    const startText = formatTimeHHMM(activeTicket.startTime);
    const endText = formatTimeHHMM(activeTicket.endTime);

    return (
      <div className="m3-page m3-centered-wrap">
        <section className="m3-card m3-success-card">
          <div className="m3-success-icon">
            <Check size={30} strokeWidth={2.8} />
            <span className="m3-success-badge-p">P</span>
          </div>
          <h1>Đặt chỗ đỗ thành công!</h1>
          <p className="m3-success-intro">
            Hệ thống đã giữ trước vị trí đỗ xe cho bạn. Vé có hiệu lực giữ chỗ trong {PERSONAL_PARKING_CHECKIN_HOLD_MINUTES} phút tính từ giờ hẹn đến để check-in qua barie.
          </p>

          <div className="m3-success-details">
            <div className="m3-success-head-row">
              <div>
                <small>MÃ ĐẶT CHỖ</small>
                <strong>{shortCode}</strong>
              </div>
              <span className="m3-pill" style={{ background: '#fff', color: '#0752ce' }}>
                <Clock3 size={12} /> Giờ chờ: {startText}
              </span>
            </div>

            <div className="m3-info-line">
              <span className="m3-info-label">
                <MapPin size={14} /> Vị trí ô đỗ
              </span>
              <span className="m3-info-value">
                {slotLabel}
                <small>Xe máy điện &amp; Xe đạp điện</small>
              </span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">
                <MapPin size={14} /> Địa điểm
              </span>
              <span className="m3-info-value">{ticketHubName}</span>
            </div>
            <div className="m3-info-line">
              <span className="m3-info-label">
                <Calendar size={14} /> Thời gian gửi dự kiến
              </span>
              <span className="m3-info-value">
                {startText} – {endText}, {formatDateShort(activeTicket.startTime)}
              </span>
            </div>
          </div>

          <button type="button" className="m3-btn m3-btn-primary m3-full" onClick={() => setScreen('qr')}>
            Xem đơn đặt chỗ <ArrowRight size={16} />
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

  // --- SCREEN: UC09 QR & PIN (Figma Image 1) ---
  if (screen === 'qr' && activeTicket) {
    const countdownText = formatCountdownMMSS(activeTicket.holdExpiresAt, nowMs);
    const holdExpired = new Date(activeTicket.holdExpiresAt).getTime() <= nowMs;
    const shortCode = formatShortCode('PARK', activeTicket.ticketId);
    const slotLabel = formatSlotLabel(activeTicket.slotId);
    const slotBadge = activeTicket.slotId.match(/SLOT_(\d+)$/i)?.[1]?.padStart(2, '0') || '—';
    const pinText = formatOtpSpaced(activeTicket.pinCode || '');

    return (
      <div className="m3-page">
        <h1 className="m3-page-title">Đơn đặt chỗ đỗ</h1>

        <div className="m3-qr-layout">
          <section className="m3-card">
            <CountdownHeader
              label="THỜI GIAN GIỮ CHỖ CÒN LẠI"
              timeText={countdownText}
              notice={
                <>
                  <AlertCircle size={15} />
                  <span>
                    Thời gian giữ chỗ tối đa <strong>{PERSONAL_PARKING_CHECKIN_HOLD_MINUTES} phút</strong> tính từ giờ đến dự kiến. Sau thời gian này, chỗ đỗ không còn được giữ nữa.
                  </span>
                </>
              }
            />

            <div className="m3-booking-code-bar">
              <div>
                <small>MÃ ĐẶT GIỮ CHỖ</small>
                <strong>{shortCode}</strong>
              </div>
              <span className="m3-pill m3-pill-green">
                {holdExpired ? 'Đã hết hạn check-in' : <><CheckCircle2 size={12} /> Đang chờ check-in</>}
              </span>
            </div>

            <div className="m3-qr-large-wrap">
              <QrCodeSvg seed={activeTicket.qrCode} size="lg" />
              <p className="m3-caption" style={{ textAlign: 'center', margin: 0 }}>
                QR chứa mã vé; check-in demo bằng nút xác nhận bên cạnh
              </p>
            </div>

            {pinText && (
              <div className="m3-otp-bar">
                <div className="m3-otp-bar-copy">
                  <strong>Mã số PIN / OTP dự phòng</strong>
                  <small>Dùng khi camera nhận diện lỗi</small>
                </div>
                <strong className="m3-otp-bar-code">{pinText}</strong>
                <button type="button" className="m3-copy-btn" onClick={copyPin} aria-label="Sao chép mã PIN">
                  <Copy size={17} />
                </button>
              </div>
            )}
            {copiedPin && (
              <div style={{ textAlign: 'right', color: '#078450', fontSize: 11, fontWeight: 600, marginTop: 6 }}>
                Đã sao chép mã PIN
              </div>
            )}
          </section>

          <aside className="m3-stack">
            <section className="m3-card">
              <div className="m3-section-head">
                <h2>
                  <Bike size={16} /> Thông tin đăng ký
                </h2>
              </div>

              <div className="m3-info-pair">
                <div className="m3-info-tile">
                  <span className="m3-info-tile-badge">P-{slotBadge}</span>
                  <div className="m3-info-tile-copy">
                    <small>Vị trí đỗ cố định</small>
                    <strong>{slotLabel}</strong>
                    <small>{ticketHubName}</small>
                  </div>
                </div>
                <div className="m3-info-tile">
                  <span className="m3-info-tile-badge is-soft">
                    <Bike size={18} />
                  </span>
                  <div className="m3-info-tile-copy">
                    <small>Biển số &amp; Chủ sở hữu</small>
                    <strong>{activeTicket.licensePlate}</strong>
                    <small>{fullName || 'Tài khoản của bạn'}</small>
                  </div>
                </div>
              </div>
            </section>

            <section className="m3-card">
              <div className="m3-section-head">
                <h2>Vị trí trạm đỗ</h2>
                <span className="m3-pill m3-pill-blue">{ticketHubName}</span>
              </div>
              <div className="m3-pickup-map">
                <VnuRealMap
                  hubs={parkingMapHubs}
                  userLocation={parkingMapUserLocation}
                  expanded={false}
                  focusHubId={ticketHubId}
                  onLocateMe={() => {
                    void requestBrowserGeo().then((coords) => {
                      if (coords) setUserCoords(coords);
                    });
                  }}
                />
              </div>
            </section>

            {error && (
              <div className="m3-notice m3-notice-danger">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              className="m3-btn m3-btn-outline m3-full"
              disabled={busy || (holdExpired && !activeTicket.checkedInAt)}
              onClick={() => void handleCheckInAndOpenTicket()}
            >
              <Timer size={16} />{' '}
              {activeTicket.checkedInAt
                ? 'Xem vé & Gia hạn thời gian đỗ'
                : 'Check-in vào bãi · Xem vé & Gia hạn'}
            </button>

            {!activeTicket.checkedInAt && (
              <button
                type="button"
                className="m3-btn m3-btn-danger m3-full"
                disabled={busy}
                onClick={() => setConfirmCancelOpen(true)}
              >
                <X size={16} /> Hủy đơn đặt
              </button>
            )}
          </aside>
        </div>

        <ConfirmCancelModal
          open={confirmCancelOpen}
          title="Xác nhận hủy chỗ đỗ?"
          description="Ô đỗ đã giữ trước sẽ được chuyển ngay về trạng thái trống cho sinh viên khác."
          busy={busy}
          onClose={() => setConfirmCancelOpen(false)}
          onConfirm={() => void handleCancelParking()}
        />
      </div>
    );
  }

  // --- SCREEN: UC09 TICKET & EXTEND (Figma Image 4) ---
  if (screen === 'ticket' && activeTicket) {
    const slotLabel = formatSlotLabel(activeTicket.slotId);
    const slotBadge = activeTicket.slotId.match(/SLOT_(\d+)$/i)?.[1]?.padStart(2, '0') || '01';
    const startMs = new Date(activeTicket.startTime).getTime();
    const endMs = new Date(activeTicket.endTime).getTime();
    const totalMins = Math.max(1, Math.round((endMs - startMs) / 60_000));
    const totalHours = Math.floor(totalMins / 60);
    const totalRemMins = totalMins % 60;
    const elapsedMins = Math.max(0, Math.min(totalMins, Math.round((nowMs - startMs) / 60_000)));
    const remainingMins = Math.max(0, totalMins - elapsedMins);
    const progressPct = Math.max(6, Math.min(100, Math.round((elapsedMins / totalMins) * 100)));

    const formatDurationHM = (mins: number) => {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return h > 0 ? `${h}h ${m}m` : `${m}m`;
    };

    const optionCards: Array<{ id: ExtendOptionId; label: string }> = [
      { id: '+1h', label: '+1 giờ' },
      { id: '+2h', label: '+2 giờ' },
      { id: '+4h', label: '+4 giờ' },
      { id: 'eod', label: 'Hết ngày' },
    ];

    return (
      <div className="m3-page m3-narrow-page">
        <button type="button" className="m3-back-link" onClick={() => setScreen('qr')}>
          <ArrowLeft size={15} /> Xem mã QR check-in
        </button>
        <h1 className="m3-page-title">Vé đặt chỗ đỗ</h1>

        <div className="m3-stack">
          <section className="m3-card">
            <div className="m3-section-head">
              <h2>
                <Bike size={16} /> Thông tin đăng ký
              </h2>
            </div>
            <div className="m3-info-pair">
              <div className="m3-info-tile">
                <span className="m3-info-tile-badge">P-{slotBadge}</span>
                <div className="m3-info-tile-copy">
                  <small>Vị trí đỗ cố định</small>
                  <strong>
                    {slotLabel} · {ticketHubName}
                  </strong>
                </div>
              </div>
              <div className="m3-info-tile">
                <span className="m3-info-tile-badge is-soft">
                  <Bike size={18} />
                </span>
                <div className="m3-info-tile-copy">
                  <small>Biển số &amp; Chủ sở hữu</small>
                  <strong>{activeTicket.licensePlate || licensePlate}</strong>
                  <small>{fullName || 'Tài khoản của bạn'}</small>
                </div>
              </div>
            </div>
          </section>

          <section className="m3-card">
            <div className="m3-section-head">
              <h2>
                <Clock3 size={16} /> Khung thời gian đỗ xe hiện tại
              </h2>
              <span className="m3-pill m3-pill-blue">
                Tổng: {totalHours} giờ {totalRemMins} phút
              </span>
            </div>

            <div className="m3-time-range-box">
              <div className="m3-time-range">
                <div>
                  <small>BẮT ĐẦU TỪ</small>
                  <strong>{formatTimeHHMM(activeTicket.startTime)}</strong>
                  <span>Hôm nay ({formatDateShort(activeTicket.startTime)})</span>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <small>HẾT HẠN LÚC</small>
                  <strong style={{ color: '#0752ce' }}>{formatTimeHHMM(activeTicket.endTime)}</strong>
                  <span>Hôm nay ({formatDateShort(activeTicket.endTime)})</span>
                </div>
              </div>

              <div className="m3-progress-meta">
                <span>Đã trôi qua: {formatDurationHM(elapsedMins)}</span>
                <span style={{ color: '#0752ce', fontWeight: 600 }}>Còn lại: {formatDurationHM(remainingMins)}</span>
              </div>
              <div className="m3-progress-track">
                <div className="m3-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          </section>

          <section className="m3-card m3-extend-card">
            <div className="m3-section-head" style={{ marginBottom: 6 }}>
              <h2>
                <Timer size={17} /> Gia hạn thêm thời gian đỗ xe
              </h2>
            </div>
            <p className="m3-caption" style={{ marginTop: 0 }}>
              Bạn cần đỗ xe lâu hơn? Chọn thêm thời gian trước khi hết hạn gửi để giữ vị trí an toàn.
            </p>

            <div className="m3-step-label" style={{ color: '#596174', marginTop: 14 }}>
              CHỌN THỜI GIAN MUỐN GIA HẠN THÊM:
            </div>
            <div className="m3-duration-options">
              {optionCards.map((opt) => {
                const addMins = getExtendMinutes(opt.id, activeTicket);
                const newEnd = new Date(endMs + addMins * 60_000);
                const subLabel = opt.id === 'eod' ? `Đến ${formatTimeHHMM(newEnd)}` : `Tới ${formatTimeHHMM(newEnd)}`;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={extendChoice === opt.id ? 'is-selected' : ''}
                    onClick={() => setExtendChoice(opt.id)}
                  >
                    <span>{opt.label}</span>
                    <small>{subLabel}</small>
                  </button>
                );
              })}
            </div>

            {message && (
              <div className="m3-notice m3-notice-success" style={{ marginBottom: 14 }}>
                <CheckCircle2 size={16} />
                <span>{message}</span>
              </div>
            )}
            {error && (
              <div className="m3-notice m3-notice-danger" style={{ marginBottom: 14 }}>
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="m3-btn-row">
              <button
                type="button"
                className="m3-btn m3-btn-primary m3-grow"
                disabled={busy}
                onClick={() => void handleExtendParking()}
              >
                <CheckCircle2 size={16} /> Xác nhận gia hạn đỗ xe
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // --- SCREEN: UC09 BOOKING (Figma Image 5) ---
  const selectedHubDisplayName = getHubDisplayName(hubs, parkingHubId);

  return (
    <div className="m3-page">
      <h1 className="m3-page-title">Đặt chỗ đỗ xe điện</h1>

      <div className="m3-parking-book-layout">
        <div className="m3-stack">
          <section className="m3-card">
            <div className="m3-section-head">
              <h2>
                <span className="m3-accent-bar" /> 1. Chọn Hub đỗ xe
              </h2>
            </div>
            <select
              aria-label="Chọn Hub đỗ xe"
              className="m3-select"
              value={parkingHubId}
              onChange={(e) => {
                setParkingHubId(e.target.value);
                void loadParkingSlots(e.target.value);
              }}
            >
              {hubs.map((h) => (
                <option key={h.hubId} value={h.hubId}>
                  {h.name}
                </option>
              ))}
            </select>
          </section>

          <section className="m3-card">
            <div className="m3-section-head">
              <h2>
                <span className="m3-accent-bar" /> 2. Danh sách ô đỗ khả dụng
              </h2>
              <span className="m3-pill m3-pill-blue">{slots.length} ô trống</span>
            </div>

            {slots.length === 0 ? (
              <div className="m3-notice m3-notice-warning">
                <AlertCircle size={16} />
                <span>Khung giờ này tại {selectedHubDisplayName} đã kín chỗ đỗ cá nhân.</span>
              </div>
            ) : (
              slots.map((s) => {
                const isChosen = selectedSlotId === s.slotId;
                return (
                  <button
                    key={s.slotId}
                    type="button"
                    className={`m3-slot-choice ${isChosen ? 'is-chosen' : ''}`}
                    onClick={() => setSelectedSlotId(s.slotId)}
                  >
                    <span className="m3-slot-icon">P</span>
                    <span>
                      {formatSlotLabel(s.slotId)} ({getHubDisplayName(hubs, s.hubId)})
                    </span>
                  </button>
                );
              })
            )}
          </section>
        </div>

        <section className="m3-card">
          <div className="m3-section-head">
            <h2>
              <span className="m3-accent-bar" /> Thời gian &amp; thông tin người gửi
            </h2>
          </div>

          <div className="m3-three-fields">
            <div className="m3-field">
              <label className="m3-field-label" htmlFor="m3-park-date">
                <Calendar size={14} /> Ngày gửi
              </label>
              <input
                id="m3-park-date"
                type="date"
                className="m3-input"
                value={dateStr}
                onChange={(e) => {
                  const next = e.target.value;
                  setDateStr(next);
                  void loadParkingSlots(parkingHubId, selectedSlotId, next, arrivalTime, leaveTime);
                }}
              />
            </div>
            <div className="m3-field">
              <label className="m3-field-label" htmlFor="m3-park-arrive">
                <LogIn size={14} /> Giờ đến dự kiến
              </label>
              <input
                id="m3-park-arrive"
                type="time"
                className="m3-input"
                value={arrivalTime}
                onChange={(e) => {
                  const next = e.target.value;
                  setArrivalTime(next);
                  void loadParkingSlots(parkingHubId, selectedSlotId, dateStr, next, leaveTime);
                }}
              />
            </div>
            <div className="m3-field">
              <label className="m3-field-label" htmlFor="m3-park-leave">
                <LogOut size={14} /> Giờ rời đi dự kiến
              </label>
              <input
                id="m3-park-leave"
                type="time"
                className="m3-input"
                value={leaveTime}
                onChange={(e) => {
                  const next = e.target.value;
                  setLeaveTime(next);
                  void loadParkingSlots(parkingHubId, selectedSlotId, dateStr, arrivalTime, next);
                }}
              />
            </div>
          </div>

          <div className="m3-field">
            <label className="m3-field-label" htmlFor="m3-park-plate">
              <Bike size={14} /> Biển số xe cá nhân
            </label>
            <input
              id="m3-park-plate"
              type="text"
              className="m3-input"
              value={licensePlate}
              onChange={(e) => setLicensePlate(e.target.value)}
              maxLength={20}
              required
              placeholder="Ví dụ: 59-P1 832.94"
            />
          </div>

          <div className="m3-notice m3-notice-info" style={{ marginBottom: 18 }}>
            <AlertCircle size={16} />
            <span>
              <strong>Quy định giữ chỗ:</strong> Vé đỗ xe có hiệu lực giữ chỗ tối đa{' '}
              <strong style={{ color: '#0752ce' }}>{PERSONAL_PARKING_CHECKIN_HOLD_MINUTES} phút</strong> tính từ đầu khung giờ đăng ký. Sau thời gian này nếu không check-in, ô đỗ sẽ tự động hoàn về trạng thái trống.
            </span>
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

          <div className="m3-btn-row">
            <button
              type="button"
              className="m3-btn m3-btn-primary m3-grow"
              disabled={busy}
              onClick={() => void handleReserveParking()}
            >
              <CheckCircle2 size={16} /> Xác nhận đặt chỗ đỗ
            </button>
            <button
              type="button"
              className="m3-btn m3-btn-secondary"
              disabled={busy}
              onClick={() => {
                setError('');
                setMessage('');
                void loadParkingSlots(parkingHubId);
              }}
            >
              <X size={15} /> Hủy / Chọn ô khác
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
