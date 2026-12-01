import { ArrowRight, ArrowUp, Bike, MapPin, ParkingCircle, Plug, RefreshCw, ShieldAlert, Truck, Zap } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, MapSketch, Meter, Modal, Notice, PageTitle, Pill, SectionHeading, Stat } from '../../shared';
import { hubData } from './hubData';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

export function HubOverview({ screen, onNavigate }: Props) {
  const popup = screen.id === 'OPS_UC14_AlertPopup';
  return (
    <main className="page-content operator-overview">
      <PageTitle action={<Button icon={<RefreshCw size={16} />}>Làm mới dữ liệu</Button>}>Tổng quan mạng lưới Mobility Hub</PageTitle>
      <div className="stats-grid four">
        <Stat label="Số Hub hoạt động" value={<>5 <small>Trạm Hub</small></>} detail="4 Bình thường · 1 Mất tín hiệu" icon={<Plug size={18} />} />
        <Stat label="Xe điện dùng chung" value={<>142 <small>/ 230 xe khả dụng</small></>} detail="Đang sử dụng: 38.2%" icon={<Bike size={18} />} />
        <Stat label="Chỗ đỗ xe" value={<>95 <small>/ 335 ô trống</small></>} detail="Đã đỗ: 71.6%" tone="teal" icon={<ParkingCircle size={18} />} />
        <Stat label="Cổng sạc điện" value={<>28 <small>/ 46 cổng sẵn sàng</small></>} detail="Đã sạc: 60.9%" tone="green" icon={<Zap size={18} />} />
      </div>
      <div className="overview-sort"><ArrowUp size={15} /> Sắp xếp theo: Tỷ lệ xe đang sử dụng (cao → thấp)</div>
      <div className="overview-grid">
        <div className="stack">
          {hubData.map((hub, index) => (
            <Card key={hub.name} className={`hub-overview-card border-${hub.tone}`}>
              <div className="overview-card-heading"><div><h2>{hub.name}</h2><p><MapPin size={14} />{hub.location}</p></div><Pill tone={hub.tone === 'red' ? 'red' : hub.tone === 'amber' ? 'amber' : hub.tone === 'gray' ? 'gray' : 'green'}>{hub.tone === 'red' ? `✱ Quá tải (${hub.rate}%)` : hub.tone === 'amber' ? `Cần chú ý (${hub.rate}%)` : hub.tone === 'gray' ? 'Mất kết nối' : `${hub.rate}% xe đã dùng`}</Pill></div>
              <div className="hub-counts"><div><small>Xe khả dụng</small><strong>{hub.vehicles}</strong></div><div><small>Chỗ đỗ trống</small><strong>{hub.slots}</strong></div><div><small>Cổng sạc pin</small><strong>{hub.ports}</strong></div></div>
              <div className="overview-card-actions"><Button onClick={() => onNavigate(`OPS_UC13_${index === 0 ? 'VehicleStatus' : 'ParkingStatus'}`)}>Xem chi tiết →</Button>{hub.tone === 'gray' && <Button variant="danger">Báo kỹ thuật viên</Button>}</div>
            </Card>
          ))}
        </div>
        <aside className="stack overview-aside">
          <button className="alert-banner" onClick={() => onNavigate('OPS_UC14_AlertList')}><ShieldAlert size={18} /><strong>Cảnh báo quá tải Hub</strong><Pill tone="red">2 cảnh báo</Pill><ArrowRight size={17} /></button>
          <Card><SectionHeading icon={<MapPin size={17} />}>Bản đồ mạng lưới Hub</SectionHeading><MapSketch variant="route" /><div className="map-footer">● 5 Trạm phủ sóng</div></Card>
        </aside>
      </div>
      {popup && <Modal title="Cảnh báo quá tải tài nguyên Hub" onClose={() => onNavigate('OPS_UC12_HubOverview')} footer={<><Button variant="link" onClick={() => onNavigate('OPS_UC12_HubOverview')}>Bỏ qua tạm thời</Button><Button icon={<Truck size={16} />} onClick={() => onNavigate('OPS_UC15_DispatchCreate')}>Điều phối xe</Button></>}>
        <Notice tone="danger">Phát hiện Hub có nguy cơ quá tải nghiêm trọng (Vượt ngưỡng 90%).<small>Thời gian ghi nhận: 08:24 sáng</small></Notice>
        <div className="alert-hub"><div><MapPin size={17} /><strong>Hub Ga Metro Đại học Quốc Gia</strong><Pill tone="red">96% xe sử dụng</Pill></div><Meter value={96} tone="red" /><span>Trạng thái: Cực kỳ đông đúc</span></div>
        <div className="three-stats"><Stat label="Xe khả dụng" value="1 / 23" tone="red" /><Stat label="Cổng sạc pin" value="7 / 8" /><Stat label="Ô đỗ xe" value="32 / 46" /></div>
      </Modal>}
    </main>
  );
}
