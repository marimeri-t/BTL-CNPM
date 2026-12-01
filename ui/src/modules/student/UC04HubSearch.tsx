import { useState } from 'react';
import { Bike, Crosshair, MapPin, Navigation, Plug } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, MapSketch, PageTitle, Pill, SectionHeading } from '../../shared';
import { Field } from '../shared/Field';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

export function HubSearch({ onNavigate }: Props) {
  const [filter, setFilter] = useState('Tất cả Hub (6)');
  const filters = ['Tất cả Hub (6)', 'Còn xe điện', 'Còn chỗ đỗ trống', 'Còn cổng sạc trống'];
  return (
    <main className="page-content">
      <PageTitle>Tra cứu Hub theo lộ trình</PageTitle>
      <Card className="search-panel">
        <div className="search-fields">
          <Field label="Điểm xuất phát" value="Vị trí hiện tại của bạn" icon={<Crosshair size={16} />} />
          <button className="swap-button" aria-label="Đổi điểm đi và đến">↔</button>
          <Field label="Điểm đến hoặc tên Hub" value="KTX Khu B, ĐH Bách Khoa, Ga Metro..." icon={<MapPin size={16} />} />
          <Button icon={<Bike size={16} />}>Tìm kiếm Hub</Button>
        </div>
        <div className="quick-filters">
          <small>Lọc nhanh:</small>
          {filters.map((item) => <button key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)}>{item}</button>)}
        </div>
      </Card>
      <div className="hub-search-layout">
        <div>
          <div className="segmented search-tabs"><button className="selected">Hub gần điểm đi</button><button>Hub gần điểm đến</button></div>
          <div className="hub-result-list">
            {[
              ['Hub Ký túc xá Khu B', '250m', '12 xe', '18 chỗ', '5/6 cổng'],
              ['Hub Ga Metro ĐHQG-HCM', '650m', '24 xe', '32 chỗ', '8/8 cổng'],
              ['Hub ĐH Bách Khoa Cơ sở 2', '1.1 km', '9 xe', '6 chỗ', '3/4 cổng'],
            ].map(([name, distance, vehicles, slots, ports], index) => (
              <Card className="hub-result" key={name}>
                <div className="result-meta"><Pill>Hub #{String(index + 1).padStart(2, '0')}</Pill><span><Navigation size={13} /> Cách bạn {distance} · {index + 3} phút đi bộ</span></div>
                <h2>{name}</h2>
                <p>Cổng chính, khuôn viên ĐHQG-HCM, TP. Thủ Đức</p>
                <div className="hub-counts">
                  <div><small>Xe khả dụng</small><strong className="blue-text"><Bike size={15} />{vehicles}</strong></div>
                  <div><small>Chỗ đỗ trống</small><strong>🅿 {slots}</strong></div>
                  <div><small>Cổng sạc pin</small><strong className="teal-text"><Plug size={15} />{ports}</strong></div>
                </div>
                <div className="hub-result-bottom"><Pill tone="teal">Mở cửa 24/7</Pill><span>Cột sạc nhanh DC</span><Button onClick={() => onNavigate('STU_UC05_VehicleStatus')}>Xem chi tiết Hub</Button></div>
              </Card>
            ))}
          </div>
        </div>
        <Card className="map-card">
          <SectionHeading icon={<MapPin size={17} />}>Bản đồ Trực quan Khu đô thị</SectionHeading>
          <MapSketch />
        </Card>
      </div>
    </main>
  );
}
