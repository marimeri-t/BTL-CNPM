import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, ChevronUp, Radio, Sparkles, WifiOff, X } from 'lucide-react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';
import { useWebSocket, WsMessage } from '../../shared/useWebSocket';

interface StoredNotification {
  id: string;
  eventKey: string;
  category: 'vehicle' | 'parking' | 'charging' | 'incident' | 'system';
  subType: string;
  message: string;
  timestamp: string;
  tone: 'blue' | 'emerald' | 'amber' | 'red';
  meta?: {
    hubId?: string;
    portId?: string;
    vehicleId?: string;
    slotId?: string;
    deviceId?: string;
  };
}

interface ActiveStateResponse {
  reservation: {
    reservationId: string;
    vehicleId: string;
    originHubName?: string;
  } | null;
  trip: {
    tripId: string;
    vehicleId: string;
    startTime: string;
  } | null;
  parkingTicket: {
    ticketId: string;
    slotId: string;
    checkedInAt?: string | null;
  } | null;
}

interface ChargingPortItem {
  portId: string;
  hubId: string;
}

function storageKeyFor(userId: string | null): string {
  return `emobility_student_notifications:${userId || 'guest'}`;
}

function readStoredNotifications(key: string): StoredNotification[] {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredNotification[]) : [];
  } catch {
    return [];
  }
}

function writeStoredNotifications(key: string, list: StoredNotification[]): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function parseWsEvent(evt: WsMessage): StoredNotification | null {
  if (evt.type === 'TELEMETRY_UPDATED') return null;

  const payload =
    evt.payload && typeof evt.payload === 'object'
      ? (evt.payload as Record<string, unknown>)
      : null;

  const customMessage =
    typeof payload?.message === 'string' && payload.message.trim() ? payload.message.trim() : '';
  const subType = typeof payload?.type === 'string' ? payload.type : evt.type;
  const portId = typeof payload?.portId === 'string' ? payload.portId : undefined;
  const hubId = typeof payload?.hubId === 'string' ? payload.hubId : undefined;
  const vehicleId = typeof payload?.vehicleId === 'string' ? payload.vehicleId : undefined;
  const slotId = typeof payload?.slotId === 'string' ? payload.slotId : undefined;
  const deviceId = typeof payload?.deviceId === 'string' ? payload.deviceId : undefined;

  if (evt.type === 'RESOURCE_UPDATED') {
    switch (subType) {
      case 'CHARGING_REGISTERED':
        return {
          id: `${evt.timestamp}-CHARGING_REGISTERED-${portId ?? ''}`,
          eventKey: `CHARGING_REGISTERED:${portId ?? ''}`,
          category: 'charging',
          subType,
          message:
            customMessage ||
            `Đăng ký lịch sạc thành công${portId ? ` · Cổng ${portId}` : ''}${hubId ? ` (${hubId})` : ''}`,
          timestamp: evt.timestamp,
          tone: 'emerald',
          meta: { hubId, portId },
        };
      case 'VEHICLE_RESERVED':
        return {
          id: `${evt.timestamp}-VEHICLE_RESERVED`,
          eventKey: 'VEHICLE_RESERVED',
          category: 'vehicle',
          subType,
          message: customMessage || `Đã giữ xe dùng chung${vehicleId ? ` · ${vehicleId}` : ''}`,
          timestamp: evt.timestamp,
          tone: 'blue',
          meta: { vehicleId },
        };
      case 'VEHICLE_PICKUP':
        return {
          id: `${evt.timestamp}-VEHICLE_PICKUP`,
          eventKey: 'VEHICLE_PICKUP',
          category: 'vehicle',
          subType,
          message: customMessage || 'Đã mở khóa IoT và bắt đầu chuyến đi',
          timestamp: evt.timestamp,
          tone: 'blue',
          meta: { vehicleId },
        };
      case 'VEHICLE_RETURNED':
        return {
          id: `${evt.timestamp}-VEHICLE_RETURNED`,
          eventKey: 'VEHICLE_RETURNED',
          category: 'vehicle',
          subType,
          message:
            customMessage ||
            `Đã trả xe thành công${vehicleId ? ` · ${vehicleId}` : ''}${hubId ? ` tại ${hubId}` : ''}`,
          timestamp: evt.timestamp,
          tone: 'emerald',
          meta: { vehicleId, hubId },
        };
      case 'RESERVATION_CANCELLED':
        return {
          id: `${evt.timestamp}-RESERVATION_CANCELLED`,
          eventKey: 'RESERVATION_CANCELLED',
          category: 'vehicle',
          subType,
          message: customMessage || 'Đã hủy đơn đặt xe và giải phóng phương tiện',
          timestamp: evt.timestamp,
          tone: 'amber',
        };
      case 'RESERVATIONS_EXPIRED':
        return {
          id: `${evt.timestamp}-RESERVATIONS_EXPIRED`,
          eventKey: 'RESERVATIONS_EXPIRED',
          category: 'vehicle',
          subType,
          message: customMessage || 'Đơn đặt xe đã tự động hủy do quá hạn check-in 15 phút',
          timestamp: evt.timestamp,
          tone: 'amber',
        };
      case 'PARKING_RESERVED':
        return {
          id: `${evt.timestamp}-PARKING_RESERVED`,
          eventKey: 'PARKING_RESERVED',
          category: 'parking',
          subType,
          message: customMessage || `Đã giữ chỗ đỗ xe cá nhân${slotId ? ` · ${slotId}` : ''}`,
          timestamp: evt.timestamp,
          tone: 'blue',
          meta: { slotId },
        };
      case 'PARKING_CHECKIN':
        return {
          id: `${evt.timestamp}-PARKING_CHECKIN`,
          eventKey: 'PARKING_CHECKIN',
          category: 'parking',
          subType,
          message: customMessage || `Check-in bãi đỗ thành công${slotId ? ` · ${slotId}` : ''}`,
          timestamp: evt.timestamp,
          tone: 'emerald',
          meta: { slotId },
        };
      case 'PARKING_CANCELLED':
        return {
          id: `${evt.timestamp}-PARKING_CANCELLED`,
          eventKey: 'PARKING_CANCELLED',
          category: 'parking',
          subType,
          message: customMessage || 'Đã hủy đặt chỗ đỗ xe cá nhân',
          timestamp: evt.timestamp,
          tone: 'amber',
        };
      case 'PARKING_EXPIRED':
        return {
          id: `${evt.timestamp}-PARKING_EXPIRED`,
          eventKey: 'PARKING_EXPIRED',
          category: 'parking',
          subType,
          message: customMessage || 'Vé đỗ xe cá nhân đã tự động hủy do quá hạn check-in',
          timestamp: evt.timestamp,
          tone: 'amber',
        };
      case 'PARKING_COMPLETED':
        return {
          id: `${evt.timestamp}-PARKING_COMPLETED`,
          eventKey: 'PARKING_COMPLETED',
          category: 'parking',
          subType,
          message: customMessage || 'Phiên đỗ xe cá nhân đã kết thúc',
          timestamp: evt.timestamp,
          tone: 'emerald',
        };
      case 'INCIDENT_CREATED':
        return {
          id: `${evt.timestamp}-INCIDENT_CREATED-${deviceId ?? ''}`,
          eventKey: `INCIDENT_CREATED:${deviceId ?? ''}`,
          category: 'incident',
          subType,
          message: customMessage || `Cảnh báo bảo trì thiết bị${deviceId ? ` · ${deviceId}` : ''}`,
          timestamp: evt.timestamp,
          tone: 'red',
          meta: { deviceId },
        };
      default:
        return {
          id: `${evt.timestamp}-${subType}`,
          eventKey: `RESOURCE:${subType}`,
          category: 'system',
          subType,
          message: customMessage || 'Cập nhật trạng thái phương tiện / tài nguyên mạng lưới',
          timestamp: evt.timestamp,
          tone: 'blue',
        };
    }
  }

  if (evt.type === 'NOTIFICATION') {
    return {
      id: `${evt.timestamp}-NOTIFICATION`,
      eventKey: `NOTIFICATION:${customMessage || evt.timestamp}`,
      category: 'system',
      subType: 'NOTIFICATION',
      message: customMessage || 'Thông báo mới từ hệ thống Smart E-Mobility Hub',
      timestamp: evt.timestamp,
      tone: 'amber',
    };
  }

  if (evt.type === 'OPERATOR_CHARGING_OVERDUE') {
    return {
      id: `${evt.timestamp}-OVERDUE-${portId ?? ''}`,
      eventKey: `OVERDUE:${portId ?? ''}`,
      category: 'charging',
      subType: 'OPERATOR_CHARGING_OVERDUE',
      message: customMessage || `Cảnh báo quá giờ giữ cổng sạc${portId ? ` · ${portId}` : ''}`,
      timestamp: evt.timestamp,
      tone: 'red',
      meta: { hubId, portId },
    };
  }

  return null;
}

/**
 * Loại bỏ các thông báo cũ không còn đúng với trạng thái mới vừa phát sinh.
 */
function mergeWithSuperseding(
  prev: StoredNotification[],
  incoming: StoredNotification,
): StoredNotification[] {
  const filtered = prev.filter((item) => {
    if (item.eventKey === incoming.eventKey) return false;

    // Nhóm trạng thái đặt xe / chuyến đi dùng chung
    if (incoming.category === 'vehicle') {
      if (
        incoming.subType === 'VEHICLE_RESERVED' &&
        ['VEHICLE_RESERVED', 'RESERVATION_CANCELLED', 'RESERVATIONS_EXPIRED', 'VEHICLE_RETURNED'].includes(
          item.subType,
        )
      ) {
        return false;
      }
      if (
        incoming.subType === 'VEHICLE_PICKUP' &&
        ['VEHICLE_RESERVED', 'VEHICLE_PICKUP'].includes(item.subType)
      ) {
        return false;
      }
      if (
        ['VEHICLE_RETURNED', 'RESERVATION_CANCELLED', 'RESERVATIONS_EXPIRED'].includes(
          incoming.subType,
        ) &&
        ['VEHICLE_RESERVED', 'VEHICLE_PICKUP', 'RESERVATION_CANCELLED', 'RESERVATIONS_EXPIRED'].includes(
          item.subType,
        )
      ) {
        return false;
      }
    }

    // Nhóm trạng thái chỗ đỗ xe cá nhân
    if (incoming.category === 'parking') {
      if (
        incoming.subType === 'PARKING_RESERVED' &&
        ['PARKING_RESERVED', 'PARKING_CANCELLED', 'PARKING_EXPIRED', 'PARKING_COMPLETED'].includes(
          item.subType,
        )
      ) {
        return false;
      }
      if (
        incoming.subType === 'PARKING_CHECKIN' &&
        ['PARKING_RESERVED', 'PARKING_CHECKIN'].includes(item.subType)
      ) {
        return false;
      }
      if (
        ['PARKING_CANCELLED', 'PARKING_EXPIRED', 'PARKING_COMPLETED'].includes(incoming.subType) &&
        ['PARKING_RESERVED', 'PARKING_CHECKIN', 'PARKING_CANCELLED', 'PARKING_EXPIRED'].includes(
          item.subType,
        )
      ) {
        return false;
      }
    }

    return true;
  });

  return [incoming, ...filtered].slice(0, 20);
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function dotToneClass(tone: StoredNotification['tone']): string {
  if (tone === 'emerald') return 'bg-emerald-500';
  if (tone === 'amber') return 'bg-amber-500';
  if (tone === 'red') return 'bg-red-500';
  return 'bg-blue-600';
}

export const NotificationView: React.FC = () => {
  const { token, userId } = useAuth();
  const { events, connected } = useWebSocket();
  const storageKey = storageKeyFor(userId);

  const [notifications, setNotifications] = useState<StoredNotification[]>(() =>
    readStoredNotifications(storageKey),
  );
  const [expanded, setExpanded] = useState(false);
  const processedTimestampsRef = useRef<Set<string>>(new Set());

  // Nạp lại danh sách khi đổi tài khoản đăng nhập
  useEffect(() => {
    setNotifications(readStoredNotifications(storageKey));
    processedTimestampsRef.current.clear();
  }, [storageKey]);

  // Lưu vào sessionStorage mỗi khi danh sách thông báo thay đổi
  useEffect(() => {
    writeStoredNotifications(storageKey, notifications);
  }, [storageKey, notifications]);

  // Đối chiếu trạng thái thật từ Backend khi tải trang / F5 để tự gỡ thông báo đã lỗi thời
  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    const reconcileWithBackend = async () => {
      try {
        const activeRes = await apiRequest<ApiEnvelope<ActiveStateResponse>>(
          '/reservations/my-active',
          {},
          token,
        );
        const active = activeRes.data;

        // Kiểm tra các thông báo đăng ký sạc đã lưu xem cổng còn đang bận hay đã trống lại
        const currentStored = readStoredNotifications(storageKey);
        const chargingHubs = Array.from(
          new Set(
            currentStored
              .filter((n) => n.subType === 'CHARGING_REGISTERED' && n.meta?.hubId && n.meta?.portId)
              .map((n) => n.meta!.hubId!),
          ),
        );

        const availablePortIds = new Set<string>();
        await Promise.all(
          chargingHubs.map(async (hubId) => {
            try {
              const portRes = await apiRequest<ApiEnvelope<ChargingPortItem[]>>(
                `/charging/ports?hubId=${encodeURIComponent(hubId)}`,
                {},
                token,
              );
              for (const p of portRes.data ?? []) {
                availablePortIds.add(p.portId);
              }
            } catch {
              // Bỏ qua nếu không tải được cổng của hub này
            }
          }),
        );

        if (cancelled) return;

        setNotifications((prev) => {
          let next = prev.filter((item) => {
            if (item.subType === 'VEHICLE_RESERVED' && !active?.reservation) return false;
            if (item.subType === 'VEHICLE_PICKUP' && !active?.trip) return false;
            if (
              item.subType === 'PARKING_RESERVED' &&
              (!active?.parkingTicket || Boolean(active.parkingTicket.checkedInAt))
            ) {
              return false;
            }
            if (
              item.subType === 'PARKING_CHECKIN' &&
              (!active?.parkingTicket || !active.parkingTicket.checkedInAt)
            ) {
              return false;
            }
            if (
              item.subType === 'CHARGING_REGISTERED' &&
              item.meta?.portId &&
              availablePortIds.has(item.meta.portId)
            ) {
              return false;
            }
            return true;
          });

          // Đồng bộ ngược nếu đang có phiên hoạt động thật trên Backend mà chưa có trong danh sách
          if (active?.trip && !next.some((n) => n.subType === 'VEHICLE_PICKUP')) {
            next = mergeWithSuperseding(next, {
              id: `sync-trip-${active.trip.tripId}`,
              eventKey: 'VEHICLE_PICKUP',
              category: 'vehicle',
              subType: 'VEHICLE_PICKUP',
              message: `Đang trong chuyến đi với xe ${active.trip.vehicleId}`,
              timestamp: active.trip.startTime || new Date().toISOString(),
              tone: 'blue',
              meta: { vehicleId: active.trip.vehicleId },
            });
          } else if (active?.reservation && !next.some((n) => n.subType === 'VEHICLE_RESERVED')) {
            next = mergeWithSuperseding(next, {
              id: `sync-res-${active.reservation.reservationId}`,
              eventKey: 'VEHICLE_RESERVED',
              category: 'vehicle',
              subType: 'VEHICLE_RESERVED',
              message: `Đang giữ xe dùng chung · ${active.reservation.vehicleId}`,
              timestamp: new Date().toISOString(),
              tone: 'blue',
              meta: { vehicleId: active.reservation.vehicleId },
            });
          }

          if (active?.parkingTicket) {
            if (active.parkingTicket.checkedInAt && !next.some((n) => n.subType === 'PARKING_CHECKIN')) {
              next = mergeWithSuperseding(next, {
                id: `sync-park-in-${active.parkingTicket.ticketId}`,
                eventKey: 'PARKING_CHECKIN',
                category: 'parking',
                subType: 'PARKING_CHECKIN',
                message: `Đang đỗ xe cá nhân tại ${active.parkingTicket.slotId}`,
                timestamp: active.parkingTicket.checkedInAt,
                tone: 'emerald',
                meta: { slotId: active.parkingTicket.slotId },
              });
            } else if (
              !active.parkingTicket.checkedInAt &&
              !next.some((n) => n.subType === 'PARKING_RESERVED')
            ) {
              next = mergeWithSuperseding(next, {
                id: `sync-park-res-${active.parkingTicket.ticketId}`,
                eventKey: 'PARKING_RESERVED',
                category: 'parking',
                subType: 'PARKING_RESERVED',
                message: `Đang giữ chỗ đỗ xe cá nhân · ${active.parkingTicket.slotId}`,
                timestamp: new Date().toISOString(),
                tone: 'blue',
                meta: { slotId: active.parkingTicket.slotId },
              });
            }
          }

          return next;
        });
      } catch {
        // Giữ nguyên danh sách hiện tại nếu mất kết nối tạm thời
      }
    };

    void reconcileWithBackend();
    return () => {
      cancelled = true;
    };
  }, [token, storageKey]);

  // Xử lý sự kiện WebSocket mới đến theo đúng thứ tự
  useEffect(() => {
    if (events.length === 0) return;

    const fresh = [...events]
      .reverse()
      .filter((evt) => {
        const sig = `${evt.timestamp}:${evt.type}:${JSON.stringify(evt.payload ?? {})}`;
        if (processedTimestampsRef.current.has(sig)) return false;
        processedTimestampsRef.current.add(sig);
        return true;
      });

    if (fresh.length === 0) return;

    setNotifications((prev) => {
      let next = prev;
      for (const evt of fresh) {
        const parsed = parseWsEvent(evt);
        if (parsed) {
          next = mergeWithSuperseding(next, parsed);
        }
      }
      return next;
    });
  }, [events]);

  const dismissNotification = (id: string) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  };

  const visibleNotifications = expanded ? notifications.slice(0, 8) : notifications.slice(0, 3);

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100 bg-slate-50/70">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Bell size={16} />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 leading-tight">
              Thông báo & Nhắc nhở thời gian thực
            </h2>
            <p className="text-xs text-slate-500">
              Tự động đồng bộ trạng thái đặt xe, sạc pin và cảnh báo từ hệ thống
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {connected ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-xs font-medium">
              <Radio size={12} className="animate-pulse" />
              Trực tuyến ({notifications.length})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-medium">
              <WifiOff size={12} />
              Đang kết nối lại...
            </span>
          )}
          {notifications.length > 3 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 transition"
            >
              {expanded ? (
                <>
                  Thu gọn <ChevronUp size={13} />
                </>
              ) : (
                <>
                  Xem thêm ({notifications.length - 3}) <ChevronDown size={13} />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="px-5 py-3.5">
        {notifications.length === 0 ? (
          <div className="flex items-center gap-2.5 text-sm text-slate-500 py-1">
            <Sparkles size={15} className="text-slate-400 shrink-0" />
            <span>
              {connected
                ? 'Hiện chưa có thông báo mới. Các nhắc nhở sạc pin và cập nhật chuyến đi sẽ hiển thị tại đây.'
                : 'Đang chờ kết nối WebSocket tới máy chủ Backend (/ws)...'}
            </span>
          </div>
        ) : (
          <ul className="space-y-2">
            {visibleNotifications.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50/80 border border-slate-100 text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${dotToneClass(item.tone)}`} />
                  <span className="font-medium text-slate-800 truncate">{item.message}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-slate-500 tabular-nums">{formatTime(item.timestamp)}</span>
                  <button
                    type="button"
                    aria-label="Ẩn thông báo"
                    onClick={() => dismissNotification(item.id)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition"
                  >
                    <X size={13} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
