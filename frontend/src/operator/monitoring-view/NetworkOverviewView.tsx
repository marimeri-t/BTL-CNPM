import React from 'react';
import {
  ArrowDownWideNarrow,
  ArrowRight,
  ArrowUpWideNarrow,
  Bike,
  Building2,
  ChevronRight,
  MapPin,
  ParkingCircle,
  Plug,
  RefreshCw,
  ShieldAlert,
  Wrench,
  Zap,
} from 'lucide-react';
import type { HubOverviewItem } from './types';
import './NetworkOverviewView.css';

interface Props {
  hubs: HubOverviewItem[];
  alertCount: number;
  loading: boolean;
  sortByLevel: boolean;
  error: string;
  onRefresh: () => void;
  onSortToggle: (sortByLevel: boolean) => void;
  onHubSelected: (hubId: string) => void;
  onOpenAlertListClicked: () => void;
  /** Tuỳ chọn: bấm "Báo lỗi kỹ thuật" ở Hub mất kết nối */
  onReportIssue?: (hubId: string) => void;
}

type Tone = 'red' | 'amber' | 'green' | 'gray';

function metric(value: number): string {
  return value.toLocaleString('vi-VN');
}

function percentage(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 1000) / 10 : 0;
}

function toneFor(hub: HubOverviewItem): Tone {
  if (!hub.isAvailable) return 'gray';
  if (hub.alertLevel === 'OVERLOAD') return 'red';
  if (hub.alertLevel === 'ATTENTION') return 'amber';
  return 'green';
}

function levelLabel(hub: HubOverviewItem): string {
  if (!hub.isAvailable) return 'Mất kết nối';
  if (hub.alertLevel === 'OVERLOAD') return `Quá tải (${Math.round(hub.usageRate * 100)}%)`;
  if (hub.alertLevel === 'ATTENTION') return `Cần chú ý (${Math.round(hub.usageRate * 100)}%)`;
  return `${Math.round(hub.usageRate * 100)}% xe đã dùng`;
}

/* ---------- Bản đồ sơ đồ mạng lưới (SVG, không cần thư viện bản đồ) ---------- */

const MAP_W = 300;
const MAP_H = 190;
const MAP_PAD = 30;

function NetworkMap({
  hubs,
  onHubSelected,
}: {
  hubs: HubOverviewItem[];
  onHubSelected: (hubId: string) => void;
}) {
  const located = hubs.filter((h) => h.location);

  if (located.length === 0) {
    return <div className="ov-map-empty">Chưa có toạ độ Hub</div>;
  }

  const lats = located.map((h) => h.location!.latitude);
  const lngs = located.map((h) => h.location!.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const spanLat = maxLat - minLat || 0.01;
  const spanLng = maxLng - minLng || 0.01;

  const project = (lat: number, lng: number) => ({
    x: MAP_PAD + ((lng - minLng) / spanLng) * (MAP_W - MAP_PAD * 2),
    y: MAP_PAD + ((maxLat - lat) / spanLat) * (MAP_H - MAP_PAD * 2),
  });

  return (
    <svg
      className="ov-map-svg"
      viewBox={`0 0 ${MAP_W} ${MAP_H}`}
      role="img"
      aria-label="Bản đồ mạng lưới Hub"
    >
      {/* đường phố minh hoạ */}
      <g className="ov-map-roads">
        <path d="M0 150 C80 120 140 140 300 70" />
        <path d="M60 0 C90 60 120 110 110 190" />
        <path d="M0 40 L300 120" />
        <path d="M200 0 C210 70 240 130 260 190" />
      </g>

      {located.map((hub) => {
        const { x, y } = project(hub.location!.latitude, hub.location!.longitude);
        const tone = toneFor(hub);
        const labelRight = x < MAP_W * 0.6;
        return (
          <g
            key={hub.hubId}
            className={`ov-map-pin tone-${tone}`}
            transform={`translate(${x} ${y})`}
            onClick={() => onHubSelected(hub.hubId)}
            tabIndex={0}
            role="button"
            aria-label={hub.name}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onHubSelected(hub.hubId);
            }}
          >
            <title>{hub.name}</title>
            <circle r="11" className="ov-map-pin-halo" />
            <circle r="6.5" className="ov-map-pin-dot" />
            <text
              x={labelRight ? 14 : -14}
              y="3.5"
              textAnchor={labelRight ? 'start' : 'end'}
              className="ov-map-pin-label"
            >
              {hub.name.replace(/^Hub\s+/i, '')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- Thanh tiến trình nhỏ trong thẻ thống kê ---------- */

function Bar({ value, tone }: { value: number; tone: 'blue' | 'green' | 'teal' }) {
  return (
    <div className="ov-bar" aria-hidden="true">
      <span className={`ov-bar-fill ${tone}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export const NetworkOverviewView: React.FC<Props> = ({
  hubs,
  alertCount,
  loading,
  sortByLevel,
  error,
  onRefresh,
  onSortToggle,
  onHubSelected,
  onOpenAlertListClicked,
  onReportIssue,
}) => {
  const totals = hubs.reduce(
    (result, hub) => ({
      availableVehicles: result.availableVehicles + (hub.availableVehicleCount ?? 0),
      vehicles: result.vehicles + (hub.totalVehicleCount ?? 0),
      freeSlots: result.freeSlots + (hub.freeSlotCount ?? 0),
      slots: result.slots + (hub.totalSlotCount ?? 0),
      freePorts: result.freePorts + (hub.freePortCount ?? 0),
      ports: result.ports + (hub.totalPortCount ?? 0),
    }),
    { availableVehicles: 0, vehicles: 0, freeSlots: 0, slots: 0, freePorts: 0, ports: 0 },
  );

  const activeHubCount = hubs.filter((hub) => hub.isAvailable).length;
  const normalHubCount = hubs.filter((hub) => hub.isAvailable && hub.alertLevel === 'NORMAL').length;
  const offlineHubCount = hubs.length - activeHubCount;
  const watchHubCount = activeHubCount - normalHubCount;
  const vehicleUsage = percentage(totals.vehicles - totals.availableVehicles, totals.vehicles);
  const slotUsage = percentage(totals.slots - totals.freeSlots, totals.slots);
  const portUsage = percentage(totals.ports - totals.freePorts, totals.ports);

  return (
    <section className="ov">
      {/* Tiêu đề */}
      <div className="ov-title-row">
        <h1 className="ov-title">Tổng quan mạng lưới Mobility Hub</h1>
        <button type="button" className="ov-btn ov-btn-primary" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'ov-spin' : ''} />
          <span>Làm mới dữ liệu</span>
        </button>
      </div>

      {error && (
        <div className="ov-error" role="alert">
          {error}
        </div>
      )}

      {/* 4 thẻ thống kê */}
      <div className="ov-stats">
        <article className="ov-stat">
          <div className="ov-stat-top">
            <span className="ov-stat-label">Số Hub hoạt động</span>
            <span className="ov-icon-tile">
              <Building2 size={17} />
            </span>
          </div>
          <div className="ov-stat-value">
            {metric(activeHubCount)} <small>Trạm Hub</small>
          </div>
          <div className="ov-stat-legend">
            <span>
              <i className="ov-dot green" />
              {normalHubCount} Bình thường
            </span>
            {watchHubCount > 0 && (
              <span>
                <i className="ov-dot amber" />
                {watchHubCount} Cần theo dõi
              </span>
            )}
            {offlineHubCount > 0 && (
              <span>
                <i className="ov-dot red" />
                {offlineHubCount} Mất kết nối
              </span>
            )}
          </div>
        </article>

        <article className="ov-stat">
          <div className="ov-stat-top">
            <span className="ov-stat-label">Xe đang dùng được</span>
            <span className="ov-icon-tile">
              <Bike size={17} />
            </span>
          </div>
          <div className="ov-stat-value">
            {metric(totals.availableVehicles)} <small>/ {metric(totals.vehicles)} xe khả dụng</small>
          </div>
          <div className="ov-stat-meta">Đang sử dụng: {vehicleUsage}%</div>
          <Bar value={vehicleUsage} tone="blue" />
        </article>

        <article className="ov-stat">
          <div className="ov-stat-top">
            <span className="ov-stat-label">Chỗ đỗ xe</span>
            <span className="ov-icon-tile">
              <ParkingCircle size={17} />
            </span>
          </div>
          <div className="ov-stat-value">
            {metric(totals.freeSlots)} <small>/ {metric(totals.slots)} ô trống</small>
          </div>
          <div className="ov-stat-meta">Đã đỗ: {slotUsage}%</div>
          <Bar value={slotUsage} tone="green" />
        </article>

        <article className="ov-stat">
          <div className="ov-stat-top">
            <span className="ov-stat-label">Cổng sạc điện</span>
            <span className="ov-icon-tile">
              <Plug size={17} />
            </span>
          </div>
          <div className="ov-stat-value">
            {metric(totals.freePorts)} <small>/ {metric(totals.ports)} cổng sẵn sàng</small>
          </div>
          <div className="ov-stat-meta">Đang sạc: {portUsage}%</div>
          <Bar value={portUsage} tone="teal" />
        </article>
      </div>

      {/* Thanh sắp xếp */}
      <div className="ov-toolbar">
        <button
          type="button"
          className={`ov-sort${sortByLevel ? ' is-active' : ''}`}
          onClick={() => onSortToggle(!sortByLevel)}
        >
          {sortByLevel ? <ArrowDownWideNarrow size={15} /> : <ArrowUpWideNarrow size={15} />}
          <span>
            Sắp xếp theo:{' '}
            <strong>{sortByLevel ? 'Mức cảnh báo (cao → thấp)' : 'Thứ tự mặc định'}</strong>
          </span>
        </button>
      </div>

      {/* 2 cột: danh sách Hub + cột phụ */}
      <div className="ov-layout">
        <div className="ov-hub-list">
          {hubs.length === 0 ? (
            <p className="ov-empty">Chưa có dữ liệu trạm Hub.</p>
          ) : (
            hubs.map((hub) => {
              const tone = toneFor(hub);
              const offline = !hub.isAvailable;
              const value = (v: number | null | undefined) => (offline ? '--' : v ?? 0);

              return (
                <article key={hub.hubId} className={`ov-hub tone-${tone}`}>
                  <div className="ov-hub-head">
                    <div className="ov-hub-name">
                      <h3>{hub.name}</h3>
                      <p>
                        <MapPin size={13} />
                        <span>
                          {hub.hubId}
                          {hub.location
                            ? ` · (${hub.location.latitude.toFixed(4)}, ${hub.location.longitude.toFixed(4)})`
                            : ''}
                        </span>
                      </p>
                    </div>

                    <span className={`ov-badge tone-${tone}`}>
                      {!offline && <Zap size={11} />}
                      <span>{levelLabel(hub)}</span>
                    </span>
                  </div>

                  <div className="ov-metrics">
                    <div className="ov-metric">
                      <span className="ov-metric-label">Xe khả dụng</span>
                      <strong>
                        <Bike size={14} />
                        {value(hub.availableVehicleCount)} / {hub.totalVehicleCount ?? 0} xe
                      </strong>
                    </div>
                    <div className="ov-metric">
                      <span className="ov-metric-label">Chỗ đỗ trống</span>
                      <strong>
                        <ParkingCircle size={14} />
                        {value(hub.freeSlotCount)} / {hub.totalSlotCount ?? 0} chỗ
                      </strong>
                    </div>
                    <div className="ov-metric">
                      <span className="ov-metric-label">Cổng sạc pin trống</span>
                      <strong>
                        <Plug size={14} />
                        {value(hub.freePortCount)} / {hub.totalPortCount ?? 0} cổng
                      </strong>
                    </div>
                  </div>

                  {offline ? (
                    <div className="ov-actions">
                      <button type="button" className="ov-btn ov-btn-soft" onClick={onRefresh}>
                        <RefreshCw size={14} />
                        <span>Thử kết nối lại</span>
                      </button>
                      <button
                        type="button"
                        className="ov-btn ov-btn-danger-soft"
                        onClick={() => onReportIssue?.(hub.hubId)}
                        disabled={!onReportIssue}
                      >
                        <Wrench size={14} />
                        <span>Báo lỗi kỹ thuật</span>
                      </button>
                    </div>
                  ) : (
                    <div className="ov-actions">
                      <button
                        type="button"
                        className="ov-btn ov-btn-primary"
                        onClick={() => onHubSelected(hub.hubId)}
                      >
                        <span>Xem chi tiết</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        <aside className="ov-side">
          <button type="button" className="ov-alert-card" onClick={onOpenAlertListClicked}>
            <ShieldAlert size={17} />
            <span className="ov-alert-title">Cảnh báo quá tải Hub</span>
            <span className="ov-alert-count">{alertCount} cảnh báo</span>
            <ChevronRight size={16} />
          </button>

          <section className="ov-map-card">
            <h2>Bản đồ mạng lưới Hub</h2>
            <NetworkMap hubs={hubs} onHubSelected={onHubSelected} />
            <div className="ov-map-footer">
              <span>{hubs.length} Trạm phủ sóng</span>
              <div className="ov-map-legend">
                <span><i className="ov-dot green" />Bình thường</span>
                <span><i className="ov-dot amber" />Chú ý</span>
                <span><i className="ov-dot red" />Quá tải</span>
                <span><i className="ov-dot gray" />Mất kết nối</span>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
};