import React from 'react';
import { ArrowLeft, Bike, CheckCircle2, Zap } from 'lucide-react';
import type { ChargingPortItem, HubDetails, MonitoringTab, ParkingSlotItem, VehicleItem } from './types';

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

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    AVAILABLE: 'Sẵn sàng',
    RESERVED: 'Đã đặt trước',
    MOVING: 'Đang di chuyển',
    IN_USE: 'Đang sử dụng',
    CHARGING: 'Đang sạc',
    NEEDS_CHARGING: 'Cần sạc',
    MAINTENANCE: 'Bảo trì',
    TRANSFERRING: 'Đang điều chuyển',
    OFFLINE: 'Mất kết nối',
    OCCUPIED: 'Đang sử dụng',
    ACTIVE: 'Đang hoạt động',
    IDLE: 'Tạm nghỉ',
    FAULTY: 'Lỗi',
  };
  return labels[status] ?? status;
}

function statusClass(status: string): string {
  if (status === 'AVAILABLE') return 'status-available';
  if (status === 'MAINTENANCE' || status === 'IDLE') return 'status-muted';
  if (status === 'FAULTY' || status === 'OFFLINE') return 'status-danger';
  if (status === 'RESERVED') return 'status-warning';
  if (status === 'CHARGING') return 'status-charging';
  return 'status-active';
}

function batteryClass(level: number): string {
  if (level >= 70) return 'battery-teal';
  if (level >= 30) return 'battery-blue';
  return 'battery-red';
}

function LastUpdated({ value }: { value: string }) {
  const timestamp = new Date(value).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return <small className="monitoring-last-updated">Cập nhật lần cuối: {timestamp}</small>;
}

function VehicleList({ vehicles }: { vehicles: VehicleItem[] }) {
  return (
    <div className="monitoring-device-list">
      <div className="monitoring-table-heading vehicle-columns">
        <span>Mã xe / tên xe</span><span>Vị trí hiện tại</span><span>Mức pin</span><span>Trạng thái vận hành</span>
      </div>
      {vehicles.length === 0 ? <p className="monitoring-empty">Hub chưa có phương tiện.</p> : vehicles.map((vehicle) => (
        <div className="monitoring-table-row vehicle-columns" key={vehicle.vehicleId}>
          <div className="monitoring-device-name"><span className="monitoring-icon-tile"><Bike size={18} /></span><span><strong>{vehicle.vehicleId}</strong><small>{vehicle.name}</small></span></div>
          <strong className="monitoring-vehicle-location">{vehicle.currentSlot?.slotId ?? vehicle.currentHub?.name ?? '—'}</strong>
          <div className={`monitoring-battery ${batteryClass(vehicle.batteryLevel)}`}>
            <div><span>Dung lượng</span><strong>{vehicle.batteryLevel}%</strong></div>
            <div className="monitoring-meter"><span style={{ width: `${Math.min(100, Math.max(0, vehicle.batteryLevel))}%` }} /></div>
          </div>
          <div className="monitoring-status-detail">
            <span className={`monitoring-status ${statusClass(vehicle.status)}`}>{statusLabel(vehicle.status)}</span>
            {vehicle.status === 'OFFLINE' && <LastUpdated value={vehicle.lastUpdated} />}
          </div>
        </div>
      ))}
    </div>
  );
}

function SlotList({ slots }: { slots: ParkingSlotItem[] }) {
  return (
    <div className="monitoring-slot-grid">
      {slots.length === 0 ? <p className="monitoring-empty">Hub chưa có chỗ đỗ.</p> : slots.map((slot) => (
        <article className="monitoring-slot-card" key={slot.slotId}>
          <div className="monitoring-slot-heading">
            <strong>{slot.slotId}</strong>
            <span className={`monitoring-status ${statusClass(slot.status)}`}>{statusLabel(slot.status)}</span>
          </div>
          <div className={`monitoring-slot-state ${statusClass(slot.status)}`}>
            <CheckCircle2 size={18} />
            <span>{slot.status === 'AVAILABLE' ? 'Sẵn sàng đỗ xe' : statusLabel(slot.status)}</span>
            {slot.status === 'OFFLINE' && <LastUpdated value={slot.lastUpdated} />}
          </div>
        </article>
      ))}
    </div>
  );
}

function PortList({ ports }: { ports: ChargingPortItem[] }) {
  return (
    <div className="monitoring-port-grid">
      {ports.length === 0 ? <p className="monitoring-empty">Hub chưa có cổng sạc.</p> : ports.map((port) => (
        <article className="monitoring-port-card" key={port.portId}>
          <div className="monitoring-port-title-row">
            <h3 style={{ fontSize: '16px' }}>{port.portId}</h3>
            <span className={`monitoring-status ${statusClass(port.status)}`}>{statusLabel(port.status)}</span>
          </div>
          <p><Zap size={14} />Công suất: <strong>{port.portType} {port.powerOutput} kW</strong></p>
          <div className={`monitoring-port-state ${statusClass(port.status)}`}>
            <CheckCircle2 size={18} />
            <span>{port.status === 'AVAILABLE' ? 'Sẵn sàng sạc' : statusLabel(port.status)}</span>
            {port.status === 'OFFLINE' && <LastUpdated value={port.lastUpdated} />}
          </div>
        </article>
      ))}
    </div>
  );
}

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
  const availableVehicles = details?.vehicles.filter((vehicle) => vehicle.status === 'AVAILABLE').length ?? 0;
  const freeSlots = details?.slots.filter((slot) => slot.status === 'AVAILABLE').length ?? 0;
  const freePorts = details?.ports.filter((port) => port.status === 'AVAILABLE').length ?? 0;
  const tabs: { id: MonitoringTab; label: string; icon: React.ReactNode }[] = [
    { id: 'vehicles', label: 'Phương tiện', icon: <Bike size={15} /> },
    { id: 'slots', label: 'Chỗ đỗ xe', icon: <span aria-hidden="true">▦</span> },
    { id: 'ports', label: 'Cổng sạc', icon: <Zap size={15} /> },
  ];

  return (
    <section className="monitoring-view monitoring-hub-detail">
      <button className="monitoring-breadcrumb" onClick={onBack}><ArrowLeft size={16} /> Quay lại Tổng quan mạng lưới</button>
      <div className="monitoring-detail-hero">
        <div className="monitoring-detail-title"><h2>{hubName}</h2></div>
        <div className="monitoring-detail-stats">
          <div className="monitoring-detail-stat"><small>Xe khả dụng</small><strong>{details ? `${availableVehicles} / ${details.vehicles.length}` : '—'}</strong></div>
          <div className="monitoring-detail-stat is-teal"><small>Ô đỗ còn trống</small><strong>{details ? `${freeSlots} / ${details.slots.length}` : '—'}</strong></div>
          <div className="monitoring-detail-stat"><small>Cổng sạc sẵn sàng</small><strong>{details ? `${freePorts} / ${details.ports.length}` : '—'}</strong></div>
        </div>
      </div>

      <div className="monitoring-tabs" role="tablist" aria-label="Thông tin chi tiết Hub">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={activeTab === tab.id ? 'is-active' : ''}
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => onTabChanged(hubId, tab.id)}
          >
            {tab.icon}{tab.label}
          </button>
        ))}
      </div>

      {error && <div className="monitoring-error" role="alert">{error}</div>}
      {loading ? <div className="monitoring-empty">Đang tải dữ liệu...</div> : (
        activeTab === 'vehicles' ? <VehicleList vehicles={details?.vehicles ?? []} />
          : activeTab === 'slots' ? <SlotList slots={details?.slots ?? []} />
            : <PortList ports={details?.ports ?? []} />
      )}
    </section>
  );
};
