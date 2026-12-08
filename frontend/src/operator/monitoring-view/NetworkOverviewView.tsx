import React from 'react';
import {
  ArrowDownWideNarrow,
  ArrowRight,
  ArrowUpWideNarrow,
  Bike,
  Building2,
  MapPin,
  ParkingCircle,
  Plug,
  RefreshCw,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import type { HubOverviewItem } from './types';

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
}

function metric(value: number): string {
  return value.toLocaleString('vi-VN');
}

function percentage(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 1000) / 10 : 0;
}

function toneFor(hub: HubOverviewItem): 'red' | 'amber' | 'green' | 'gray' {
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
}) => {
  const totals = hubs.reduce(
    (result, hub) => ({
      availableVehicles: result.availableVehicles + (hub.availableVehicleCount ?? 0),
      vehicles: result.vehicles + hub.totalVehicleCount,
      freeSlots: result.freeSlots + (hub.freeSlotCount ?? 0),
      slots: result.slots + hub.totalSlotCount,
      freePorts: result.freePorts + (hub.freePortCount ?? 0),
      ports: result.ports + hub.totalPortCount,
    }),
    { availableVehicles: 0, vehicles: 0, freeSlots: 0, slots: 0, freePorts: 0, ports: 0 },
  );
  const activeHubCount = hubs.filter((hub) => hub.isAvailable).length;
  const normalHubCount = hubs.filter((hub) => hub.isAvailable && hub.alertLevel === 'NORMAL').length;
  const alertHubCount = hubs.length - normalHubCount;
  const vehicleUsage = percentage(totals.vehicles - totals.availableVehicles, totals.vehicles);
  const slotUsage = percentage(totals.slots - totals.freeSlots, totals.slots);
  const portUsage = percentage(totals.ports - totals.freePorts, totals.ports);

  return (
    <section className="monitoring-view operator-overview">
      <div className="page-title-row">
        <h1 className="page-title">Tổng quan mạng lưới Mobility Hub</h1>
        <button className="button button-primary" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'monitoring-spin' : ''} />
          <span>Làm mới dữ liệu</span>
        </button>
      </div>

      {error && <div className="monitoring-error" role="alert">{error}</div>}

      <div className="stats-grid four">
        <article className="card stat">
          <div className="stat-top">
            <span className="eyebrow">Số Hub hoạt động</span>
            <span className="icon-tile"><Building2 size={18} /></span>
          </div>
          <div className="stat-value">{metric(activeHubCount)} <small>Trạm Hub</small></div>
          <div className="stat-detail">{normalHubCount} Bình thường · {alertHubCount} Cần theo dõi</div>
        </article>
        <article className="card stat">
          <div className="stat-top">
            <span className="eyebrow">Xe điện dùng chung</span>
            <span className="icon-tile"><Bike size={18} /></span>
          </div>
          <div className="stat-value">{metric(totals.availableVehicles)} <small>/ {metric(totals.vehicles)} xe khả dụng</small></div>
          <div className="stat-detail">Đang sử dụng: {vehicleUsage}%</div>
        </article>
        <article className="card stat stat-teal">
          <div className="stat-top">
            <span className="eyebrow">Chỗ đỗ xe</span>
            <span className="icon-tile"><ParkingCircle size={18} /></span>
          </div>
          <div className="stat-value">{metric(totals.freeSlots)} <small>/ {metric(totals.slots)} ô trống</small></div>
          <div className="stat-detail">Đã đỗ: {slotUsage}%</div>
        </article>
        <article className="card stat stat-green">
          <div className="stat-top">
            <span className="eyebrow">Cổng sạc điện</span>
            <span className="icon-tile"><Zap size={18} /></span>
          </div>
          <div className="stat-value">{metric(totals.freePorts)} <small>/ {metric(totals.ports)} cổng sẵn sàng</small></div>
          <div className="stat-detail">Không khả dụng: {portUsage}%</div>
        </article>
      </div>

      <button
        className="overview-sort"
        onClick={() => onSortToggle(!sortByLevel)}
        aria-pressed={sortByLevel}
      >
        {sortByLevel ? <ArrowDownWideNarrow size={15} /> : <ArrowUpWideNarrow size={15} />}
        {sortByLevel
          ? 'Sắp xếp theo: Tỷ lệ xe đang sử dụng (cao → thấp)'
          : 'Thứ tự mặc định'}
      </button>

      <div className="overview-grid">
        <div className="stack">
          {loading && hubs.length === 0 ? (
            <div className="monitoring-empty">Đang tải dữ liệu Hub...</div>
          ) : hubs.length === 0 ? (
            <div className="monitoring-empty">Chưa có dữ liệu Hub.</div>
          ) : hubs.map((hub) => {
            const tone = toneFor(hub);
            return (
              <article className={`card hub-overview-card border-${tone}`} key={hub.hubId}>
                <div className="overview-card-heading">
                  <div>
                    <h2>{hub.name}</h2>
                  </div>
                  <span className={`pill pill-${tone}`}>
                    {tone === 'red' && <Zap size={12} />}
                    {levelLabel(hub)}
                  </span>
                </div>
                <div className="hub-counts">
                  <div>
                    <small>Xe khả dụng</small>
                    <strong className="resource-blue"><Bike size={14} />{hub.isAvailable ? metric(hub.availableVehicleCount ?? 0) : '--'} / {metric(hub.totalVehicleCount)} xe</strong>
                  </div>
                  <div>
                    <small>Chỗ đỗ trống</small>
                    <strong><ParkingCircle size={14} />{hub.isAvailable ? metric(hub.freeSlotCount ?? 0) : '--'} / {metric(hub.totalSlotCount)} chỗ</strong>
                  </div>
                  <div>
                    <small>Cổng sạc pin</small>
                    <strong className="resource-green"><Plug size={14} />{hub.isAvailable ? metric(hub.freePortCount ?? 0) : '--'} / {metric(hub.totalPortCount)} cổng</strong>
                  </div>
                </div>
                <div className="overview-card-actions">
                  <button className="button button-primary" onClick={() => onHubSelected(hub.hubId)}>
                    <span>Xem chi tiết</span><ArrowRight size={15} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <aside className="stack overview-aside">
          <button className="alert-banner" onClick={onOpenAlertListClicked}>
            <ShieldAlert size={18} />
            <strong>Cảnh báo Hub</strong>
            <span className="pill pill-red">{alertCount} cảnh báo</span>
            <ArrowRight size={17} />
          </button>
          <section className="card">
            <div className="section-heading">
              <h2><MapPin size={17} />Bản đồ mạng lưới Hub</h2>
            </div>
            <div className="map-sketch map-hub">
              <img className="map-base-image" src="/assets/hub-map.png" alt="Bản đồ minh họa các Hub trong mạng lưới" />
            </div>
            <div className="map-footer">● {hubs.length} Trạm phủ sóng</div>
          </section>
        </aside>
      </div>
    </section>
  );
};
