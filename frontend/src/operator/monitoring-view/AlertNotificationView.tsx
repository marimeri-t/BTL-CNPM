import React from 'react';
import { AlertTriangle, ArrowLeft, Bike, Clock3, MapPin, Power, Truck, X, Zap } from 'lucide-react';
import type { HubOverviewItem, MonitoringAlert } from './types';

interface Props {
  alerts: MonitoringAlert[];
  hubs: HubOverviewItem[];
  hubNames: Record<string, string>;
  isOpen: boolean;
  popupAlert: MonitoringAlert | null;
  loading: boolean;
  error: string;
  onAcknowledgeClicked: (alert: MonitoringAlert) => void;
  onDispatchClicked: () => void;
  onCloseClicked: () => void;
  onBack: () => void;
}

function levelLabel(level: MonitoringAlert['level']): string {
  return level === 'OVERLOAD' ? 'Quá tải' : level === 'ATTENTION' ? 'Cần chú ý' : 'Bình thường';
}

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN');
}

function formatRelativeTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatTime(value);

  const minutesAgo = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (minutesAgo < 1) return 'Vừa xong';
  if (minutesAgo < 60) return `${minutesAgo} phút trước`;
  const hoursAgo = Math.floor(minutesAgo / 60);
  if (hoursAgo < 24) return `${hoursAgo} giờ trước`;
  return `${Math.floor(hoursAgo / 24)} ngày trước`;
}

export const AlertNotificationView: React.FC<Props> = ({
  alerts,
  hubs,
  hubNames,
  isOpen,
  popupAlert,
  loading,
  error,
  onAcknowledgeClicked,
  onDispatchClicked,
  onCloseClicked,
  onBack,
}) => {
  const sortedAlerts = [...alerts].sort((a, b) => {
    const levelRank = { OVERLOAD: 2, ATTENTION: 1, NORMAL: 0 };
    return levelRank[b.level] - levelRank[a.level] || b.usageRate - a.usageRate;
  });
  const overloadCount = alerts.filter((alert) => alert.level === 'OVERLOAD').length;
  const attentionCount = alerts.filter((alert) => alert.level === 'ATTENTION').length;
  const popupHub = popupAlert ? hubs.find((hub) => hub.hubId === popupAlert.hubId) : undefined;
  const popupUsageRate = popupHub?.usageRate ?? popupAlert?.usageRate ?? 0;
  const popupUsagePercent = Math.round(popupUsageRate * 100);
  const popupLevelClass = popupAlert?.level.toLowerCase() ?? 'overload';

  return (
    <>
      {isOpen && (
        <section className="monitoring-view monitoring-alert-page">
          <button className="monitoring-breadcrumb" onClick={onBack}>
            <ArrowLeft size={16} /> Quay lại Tổng quan mạng lưới
          </button>
          <div className="monitoring-page-heading">
            <h1>Danh sách cảnh báo Hub</h1>
          </div>
          <div className="monitoring-alert-stats">
            <article className="monitoring-alert-stat level-overload">
              <div>
                <small>Cảnh báo quá tải (≥90%)</small>
                <strong>{String(overloadCount).padStart(2, '0')} Trạm</strong>
              </div>
              <span className="monitoring-alert-stat-icon"><Power size={18} /></span>
            </article>
            <article className="monitoring-alert-stat level-attention">
              <div>
                <small>Cần chú ý (≥70%)</small>
                <strong>{String(attentionCount).padStart(2, '0')} Trạm</strong>
              </div>
              <span className="monitoring-alert-stat-icon"><AlertTriangle size={18} /></span>
            </article>
          </div>
          {error && <div className="monitoring-error" role="alert">{error}</div>}
          {loading ? <div className="monitoring-empty">Đang tải cảnh báo...</div> : sortedAlerts.length === 0 ? (
            <div className="monitoring-empty">Hiện không có cảnh báo đang mở.</div>
          ) : (
            <div className="monitoring-alert-list">
              {sortedAlerts.map((alert) => {
                const hub = hubs.find((item) => item.hubId === alert.hubId);
                const availableVehicles = hub?.availableVehicleCount;
                const totalVehicles = hub?.totalVehicleCount;
                const usagePercent = Math.round(alert.usageRate * 100);
                const levelClass = alert.level.toLowerCase();

                return (
                  <article className={`monitoring-alert-row level-${levelClass}`} key={alert.alertId}>
                    <div className="monitoring-alert-summary">
                      <h3>{hubNames[alert.hubId] ?? alert.hubId}</h3>
                      <div className="monitoring-alert-meta">
                        <span className={`monitoring-pill level-${levelClass}`}>
                          {alert.level === 'OVERLOAD' ? <Zap size={12} /> : <AlertTriangle size={12} />}
                          {levelLabel(alert.level)} ({usagePercent}%)
                        </span>
                        <span className="monitoring-alert-time"><Clock3 size={13} />{formatRelativeTime(alert.createdAt)}</span>
                      </div>
                    </div>
                    <div className="monitoring-alert-rate">
                      <strong><Bike size={14} />Xe khả dụng: {availableVehicles ?? '—'}/{totalVehicles ?? '—'} xe</strong>
                      <div className="monitoring-alert-rate-progress">
                        <div className="monitoring-meter">
                          <span style={{ width: `${Math.min(100, Math.max(0, alert.usageRate * 100))}%` }} />
                        </div>
                        <small>{usagePercent}% công suất</small>
                      </div>
                    </div>
                    <div className="monitoring-alert-actions">
                      <button className={`monitoring-button monitoring-alert-dispatch level-${levelClass}`} onClick={onDispatchClicked}>
                        <Truck size={14} /> Điều phối xe
                      </button>
                      <button className="monitoring-button monitoring-button-secondary" onClick={() => onAcknowledgeClicked(alert)}>
                        <X size={14} /> Bỏ qua
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {popupAlert && (
        <div className="monitoring-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) onCloseClicked();
        }}>
          <section className="monitoring-modal monitoring-alert-popup" role="dialog" aria-modal="true" aria-labelledby="monitoring-alert-title">
            <header>
              <h2 id="monitoring-alert-title">
                <span className="monitoring-popup-heading-icon"><AlertTriangle size={15} /></span>
                Cảnh báo quá tải tài nguyên Hub
              </h2>
              <button aria-label="Đóng cảnh báo" onClick={onCloseClicked}><X size={16} /></button>
            </header>
            <div className="monitoring-popup-content">
              <div className={`monitoring-popup-notice level-${popupLevelClass}`}>
                <strong>
                  <AlertTriangle size={13} />
                  {popupAlert.level === 'OVERLOAD'
                    ? 'Phát hiện Hub có nguy cơ quá tải nghiêm trọng (Vượt ngưỡng 90%)'
                    : 'Phát hiện Hub cần được chú ý (Vượt ngưỡng 70%)'}
                </strong>
                <small>Thời gian ghi nhận: {formatTime(popupAlert.createdAt)}</small>
              </div>
              <div className={`monitoring-popup-hub level-${popupLevelClass}`}>
                <div className="monitoring-popup-hub-title">
                  <strong><MapPin size={13} />{hubNames[popupAlert.hubId] ?? popupAlert.hubId}</strong>
                  <span>{popupUsagePercent}% xe sử dụng</span>
                </div>
                <div className="monitoring-popup-meter">
                  <span style={{ width: `${Math.min(100, Math.max(0, popupUsageRate * 100))}%` }} />
                </div>
              </div>
              <div className="monitoring-popup-metrics">
                <div>
                  <small>Xe khả dụng</small>
                  <strong>{popupHub?.availableVehicleCount ?? '—'} / {popupHub?.totalVehicleCount ?? '—'}</strong>
                </div>
                <div>
                  <small>Cổng sạc pin</small>
                  <strong>{popupHub?.freePortCount ?? '—'} / {popupHub?.totalPortCount ?? '—'}</strong>
                </div>
                <div>
                  <small>Ô đỗ xe</small>
                  <strong>{popupHub?.freeSlotCount ?? '—'} / {popupHub?.totalSlotCount ?? '—'}</strong>
                </div>
              </div>
            </div>
            <footer className="monitoring-popup-footer">
              <button className="monitoring-popup-dismiss" onClick={onCloseClicked}>Bỏ qua tạm thời</button>
              <button className="monitoring-button monitoring-popup-dispatch" onClick={onDispatchClicked}>
                <Truck size={13} /> Điều phối xe
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
};
