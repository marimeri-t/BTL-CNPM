import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, Bus, GraduationCap, MapPin, Timer } from 'lucide-react';

export interface HubSummary {
  hubId: string;
  name: string;
  isAvailable: boolean;
  location: {
    latitude: number;
    longitude: number;
  };
  availableVehicles: number;
  availableSlots: number;
}

export interface GeoCoords {
  latitude: number;
  longitude: number;
}

export function haversineKm(a: GeoCoords, b: GeoCoords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistanceLabel(km: number): string {
  if (km < 1) {
    return `${Math.max(10, Math.round(km * 1000))}m`;
  }
  return `${km.toFixed(1)} km`;
}

export function formatWalkLabel(km: number): string {
  const distText = formatDistanceLabel(km);
  const walkMins = Math.max(1, Math.round((km * 1000) / 80));
  return `${distText} (${walkMins} phút đi bộ)`;
}

export function inferVehicleCategory(name?: string): string {
  const lower = (name || '').toLowerCase();
  if (lower.includes('scooter') || lower.includes('x-pro')) return 'Tối đa 25 km/h';
  if (lower.includes('bike') || lower.includes('swift')) return 'Trợ lực điện';
  return 'Xe máy điện';
}

export function getHubDisplayName(hubs: HubSummary[], hubId?: string | null, fallbackName?: string): string {
  if (!hubId) return fallbackName || '';
  return hubs.find((h) => h.hubId === hubId)?.name ?? fallbackName ?? hubId;
}

export function formatSlotLabel(slotId?: string | null): string {
  if (!slotId) return 'Chưa xác định';
  const match = slotId.match(/SLOT_(\d+)$/i);
  if (match) {
    return `Ô đỗ P-${match[1].padStart(2, '0')}`;
  }
  return slotId;
}

export function formatAnchorLabel(slotId?: string | null): string {
  if (!slotId) return 'Chưa xác định';
  const match = slotId.match(/SLOT_(\d+)$/i);
  if (match) {
    return `Cột neo số ${match[1].padStart(2, '0')}`;
  }
  return slotId;
}

export function formatShortCode(prefix: string, rawId: string): string {
  const clean = rawId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  return `#${prefix}-${clean || '—'}`;
}

export function formatOtpTriplets(otp: string): string {
  const digits = otp.replace(/\s+/g, '');
  if (digits.length === 6) {
    return `${digits.slice(0, 3)}·${digits.slice(3)}`;
  }
  return otp;
}

export function formatOtpSpaced(otp: string): string {
  const digits = otp.replace(/\s+/g, '');
  if (digits.length === 6) {
    return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  }
  return otp;
}

export function formatCountdownMMSS(targetIso?: string | null, nowMs: number = Date.now()): string {
  if (!targetIso) return '--:--';
  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) return '--:--';
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimeHHMM(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(d.getTime())) return '--:--';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDateShort(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function requestBrowserGeo(timeoutMs = 1500): Promise<GeoCoords | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

export const QrCodeSvg: React.FC<{ seed: string; size?: 'md' | 'lg' }> = ({ seed, size = 'md' }) => {
  const [dataUrl, setDataUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setDataUrl('');
    setError('');
    if (!seed.trim()) {
      setError('Chưa có nội dung để tạo mã QR.');
      return () => {
        active = false;
      };
    }

    void QRCode.toDataURL(seed, { errorCorrectionLevel: 'M', margin: 1 })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setError('Không thể tạo mã QR. Vui lòng tải lại đơn đặt.');
      });

    return () => {
      active = false;
    };
  }, [seed]);

  return (
    <>
      {dataUrl ? (
        <img
          className={`m3-qr-svg ${size === 'lg' ? 'is-lg' : ''}`}
          src={dataUrl}
          alt="Mã QR check-in"
        />
      ) : (
        <div className={`m3-qr-error ${size === 'lg' ? 'is-lg' : ''}`} role={error ? 'alert' : 'status'}>
          {error || 'Đang tạo mã QR...'}
        </div>
      )}
    </>
  );
};

export const RouteMapPreview: React.FC<{
  originLabel: string;
  destinationLabel?: string;
  variant?: 'route' | 'trip' | 'clean';
}> = ({ originLabel, destinationLabel, variant = 'route' }) => {
  const imageSrc = variant === 'trip' ? '/assets/trip-map.png' : '/assets/route-map.png';
  return (
    <div className="m3-map-sketch">
      <img className="m3-map-img" src={imageSrc} alt={`Sơ đồ minh họa ${originLabel}`} />
      {variant === 'route' && (
        <>
          <svg viewBox="0 0 600 340" preserveAspectRatio="none" aria-hidden="true">
            <path className="m3-map-route" d="M65 265 C165 210 240 220 320 155 S440 95 535 60" />
          </svg>
          <span className="m3-map-pin is-one">
            <Bus size={13} />
          </span>
          <span className="m3-map-label is-one">{originLabel}</span>
          {destinationLabel && (
            <>
              <span className="m3-map-pin is-two">
                <GraduationCap size={13} />
              </span>
              <span className="m3-map-label is-two">{destinationLabel}</span>
            </>
          )}
        </>
      )}
      {variant === 'clean' && (
        <>
          <span className="m3-map-pin" style={{ left: '46%', top: '42%' }}>
            <MapPin size={13} />
          </span>
          <span className="m3-map-label" style={{ left: '34%', top: '60%' }}>
            {originLabel}
          </span>
        </>
      )}
      <span className="m3-map-disclaimer">
        Sơ đồ minh họa, không dùng để dẫn đường hoặc xác minh vị trí.
      </span>
    </div>
  );
};

export const CountdownHeader: React.FC<{
  label: string;
  timeText: string;
  notice: React.ReactNode;
}> = ({ label, timeText, notice }) => (
  <div className="m3-countdown-block">
    <span className="m3-countdown-ring" aria-hidden="true">
      <Timer size={26} />
    </span>
    <div className="m3-countdown-digits">
      <small>{label}</small>
      <strong>{timeText}</strong>
    </div>
    <div className="m3-notice m3-notice-info">{notice}</div>
  </div>
);

export const ConfirmCancelModal: React.FC<{
  open: boolean;
  title: string;
  description: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}> = ({ open, title, description, busy = false, onClose, onConfirm }) => {
  if (!open) return null;
  return (
    <div className="m3-modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="m3-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="m3-modal-icon">
          <AlertTriangle size={24} />
        </div>
        <h3>{title}</h3>
        <p>{description}</p>
        <div className="m3-btn-row">
          <button type="button" className="m3-btn m3-btn-outline m3-grow" disabled={busy} onClick={onClose}>
            Giữ lại đơn
          </button>
          <button type="button" className="m3-btn m3-btn-danger m3-grow" disabled={busy} onClick={onConfirm}>
            Xác nhận hủy
          </button>
        </div>
      </section>
    </div>
  );
};
