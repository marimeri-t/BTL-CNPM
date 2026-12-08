import { ArrowUpRight, Bike, CheckCircle2, KeyRound, MapPin, ParkingCircle, Plug, Zap } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, InfoLine, Meter, Notice, Pill, Stat } from '../../shared';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

type NavProps = {
  onNavigate: (id: string) => void;
};

const statusAssets = {
  vehicles: [
    ['VNUE-SC-8821', 'e-Scooter X-Pro 2024', 94, 'Sẵn sàng', 'Cột neo P-02'],
    ['VNUE-EB-4109', 'e-Bike CityCruiser', 86, 'Sẵn sàng', 'Cột neo P-05'],
    ['VNUE-SC-6540', 'e-Scooter X-Pro 2024', 50, 'Sẵn sàng', 'Ô đỗ P-01'],
    ['VNUE-EB-9932', 'e-Bike CityCruiser', 91, 'Đang đặt trước', 'Cột neo P-06'],
    ['VNUE-SC-1102', 'e-Scooter X-Pro 2024', 98, 'Sẵn sàng', 'Cột neo P-03'],
    ['VNUE-SC-2931', 'e-Scooter X-Pro 2024', 40, 'Đang nạp tại trụ', 'Ô đỗ P-04'],
  ] as const,
  ports: [
    ['Cổng sạc AC-01', '7 kW', 'Sẵn sàng', 'Trụ S01'],
    ['Cổng sạc DC-01', '22 kW', 'Đang sạc', 'Trụ C01'],
    ['Cổng sạc AC-02', '7 kW', 'Đã đặt trước', 'Trụ S02'],
    ['Cổng sạc AC-03', '7 kW', 'Sẵn sàng', 'Trụ S03'],
    ['Cổng sạc DC-02', '22 kW', 'Sẵn sàng', 'Trụ C02'],
    ['Cổng sạc AC-04', '7 kW', 'Sẵn sàng', 'Trụ S04'],
  ] as const,
};

export function HubDetail({ screen, onNavigate }: Props) {
  const operator = screen.role === 'operator';
  const selectedTab = screen.id.includes('ParkingStatus') ? 'Chỗ đỗ xe' : screen.id.includes('ChargingStatus') ? 'Cổng sạc' : 'Phương tiện';
  const tabs = operator ? ['Phương tiện', 'Chỗ đỗ xe', 'Cổng sạc'] : ['Phương tiện', 'Chỗ đỗ xe', 'Cổng sạc'];
  const destination = (tab: string) => {
    const prefix = operator ? 'OPS_UC13_' : 'STU_UC05_';
    onNavigate(`${prefix}${tab === 'Phương tiện' ? 'VehicleStatus' : tab === 'Chỗ đỗ xe' ? 'ParkingStatus' : 'ChargingStatus'}`);
  };
  return (
    <main className="page-content">
      {operator && <button className="breadcrumb" onClick={() => onNavigate('OPS_UC12_HubOverview')}><ArrowRightIcon />Quay lại Tổng quan mạng lưới</button>}
      <Card className="hub-detail-hero">
        <div><h1>Hub Ký túc xá Khu B</h1><p><MapPin size={15} /> Cổng chính Tòa BA5, Đại lộ Nguyễn Du, ĐHQG-HCM</p></div>
        <div className="detail-hero-stats"><Stat label="Xe khả dụng" value="04 / 06" /><Stat label="Ô đỗ còn trống" value="06 / 15" tone="teal" /><Stat label="Cổng sạc sẵn sàng" value="05 / 08" /></div>
      </Card>
      <div className="segmented detail-tabs">
        {tabs.map((tab) => <button key={tab} className={selectedTab === tab ? 'selected' : ''} onClick={() => destination(tab)}>{tab === 'Phương tiện' ? <Bike size={15} /> : tab === 'Chỗ đỗ xe' ? <ParkingCircle size={15} /> : <Zap size={15} />}{tab}</button>)}
      </div>
      {selectedTab === 'Phương tiện' ? (
        operator ? <VehicleTable /> : <StudentVehicleCards onNavigate={onNavigate} />
      ) : selectedTab === 'Chỗ đỗ xe' ? (
        operator ? <OperatorParkingGrid /> : <StudentParkingGrid onNavigate={onNavigate} />
      ) : operator ? <OperatorPortGrid /> : <StudentPortGrid onNavigate={onNavigate} />}
    </main>
  );
}

function ArrowRightIcon() {
  return <ArrowUpRight size={17} />;
}

function StudentVehicleCards({ onNavigate }: NavProps) {
  return (
    <div className="vehicle-grid">
      {statusAssets.vehicles.map(([id, name, battery, state, place], index) => (
        <Card className="vehicle-card" key={id}>
          <div className="vehicle-card-title"><span className="icon-tile"><Bike size={20} /></span><div><strong>{id}</strong><small>{name}</small></div><Pill tone={state === 'Sẵn sàng' ? 'green' : 'blue'}>{state}</Pill></div>
          <div className="battery-panel"><div><span>ϟ Mức pin</span><strong>{battery}%</strong></div><Meter value={battery} tone={battery > 50 ? 'teal' : 'amber'} /><div className="battery-range"><span>Phạm vi ước tính:</span><strong>~{Math.round(battery * .42)} km</strong></div></div>
          <div className="vehicle-place">Vị trí: <strong>{place}</strong></div>
          <Button className="full-width" disabled={state !== 'Sẵn sàng'} onClick={() => onNavigate('STU_UC06_VehicleBooking')} icon={<KeyRound size={15} />}>
            {state === 'Sẵn sàng' ? 'Đặt xe này ngay' : state === 'Đang đặt trước' ? 'Đã có sinh viên giữ' : 'Đang sạc pin'}
          </Button>
        </Card>
      ))}
    </div>
  );
}

function StudentParkingGrid({ onNavigate }: NavProps) {
  return (
    <>
      <div className="parking-grid">
        {['Còn trống', 'Đã có xe gửi', 'Đang giữ chỗ', 'Còn trống', 'Còn trống', 'Đã có xe gửi'].map((state, index) => (
          <Card className="parking-card" key={index}>
            <div className="parking-card-heading"><strong>Ô đỗ P-{String(index + 1).padStart(2, '0')}</strong><Pill tone={state === 'Còn trống' ? 'green' : state === 'Đang giữ chỗ' ? 'amber' : 'gray'}>{state}</Pill></div>
            <p><MapPin size={14} /> Dãy {index < 3 ? 'A - Khu mái che Solar' : 'B - Cổng phụ BA5'}</p>
            <Button className="full-width" variant={state === 'Còn trống' ? 'primary' : 'secondary'} disabled={state !== 'Còn trống'} onClick={() => onNavigate('STU_UC09_ParkingBooking')}>
              {state === 'Còn trống' ? '⊕ Đặt chỗ ô này' : state === 'Đang giữ chỗ' ? 'Đã có sinh viên giữ' : 'Đang bận (Dự kiến rời: 11:30)'}
            </Button>
          </Card>
        ))}
      </div>
      <Notice>Sinh viên có quyền giữ chỗ tối đa <strong>15 phút</strong> trước khi đến trạm. Hệ thống sẽ tự động hủy nếu không quét mã xác nhận tại trụ quét thẻ.</Notice>
    </>
  );
}

function StudentPortGrid({ onNavigate }: NavProps) {
  return (
    <>
      <div className="port-grid">
        {statusAssets.ports.map(([name, power, state, station]) => (
          <Card className="port-card" key={name}>
            <div className="port-card-title"><span className="icon-tile"><Plug size={18} /></span><div><strong>{name}</strong><small>{station} · Công AC</small></div><Pill tone={state === 'Sẵn sàng' ? 'green' : state === 'Đang sạc' ? 'blue' : 'amber'}>{state}</Pill></div>
            <div className="port-state-box"><strong>{power}</strong><span>{state === 'Đang sạc' ? '68% (còn 25p)' : state === 'Đã đặt trước' ? 'Lúc 10:00' : 'Sẵn sàng sạc'}</span></div>
            <Button className="full-width" disabled={state !== 'Sẵn sàng'} onClick={() => onNavigate('STU_UC10_ChargingBooking')} icon={<Zap size={15} />}>Đăng ký sạc cổng này</Button>
          </Card>
        ))}
      </div>
      <Notice>Tự động ngắt khi pin đạt 100%. Vui lòng di chuyển phương tiện trong vòng <strong>15 phút</strong> sau khi sạc xong.</Notice>
    </>
  );
}

function VehicleTable() {
  return (
    <Card className="table-card">
      <div className="table-head"><span>MÃ XE / TÊN XE</span><span>VỊ TRÍ HIỆN TẠI</span><span>MỨC PIN</span><span>TRẠNG THÁI VẬN HÀNH</span></div>
      {statusAssets.vehicles.map(([id, name, battery, state, place], index) => (
        <div className="table-row" key={id}><div className="table-device"><span className="icon-tile"><Bike size={18} /></span><span><strong>{id}</strong><small>{name}</small></span></div><strong>{place}</strong><div><div className="table-meter-label"><span>Dung lượng</span><strong>{battery}%</strong></div><Meter value={battery} tone={battery > 50 ? 'teal' : 'red'} /></div><Pill tone={state === 'Sẵn sàng' ? 'teal' : 'blue'}>{state}</Pill></div>
      ))}
    </Card>
  );
}

function OperatorParkingGrid() {
  return <div className="operator-parking-grid">{Array.from({ length: 8 }, (_, index) => <Card className="operator-parking-card" key={index}><div><strong>Ô B-{String(index + 1).padStart(2, '0')}</strong><Pill tone={index % 3 === 1 ? 'teal' : index % 3 === 2 ? 'amber' : 'blue'}>{index % 3 === 1 ? 'Chỗ trống' : index % 3 === 2 ? 'Đã đặt lịch' : 'Đang đỗ'}</Pill></div>{index % 3 === 1 ? <div className="parking-empty"><CheckCircle2 size={20} />Sẵn sàng đỗ xe</div> : <div className="tint-panel"><InfoLine label="Biển số" value="59-P1 832.94" /><InfoLine label="Giờ vào" value="07:45 • Hôm nay" /><InfoLine label="Giờ dự kiến" value="09:45 • Hôm nay" /></div>}<small>Khu Bãi xe cá nhân - Cụm B3</small></Card>)}</div>;
}

function OperatorPortGrid() {
  return <div className="operator-port-grid">{statusAssets.ports.concat(statusAssets.ports.slice(0, 2)).map(([name, power, state, station], index) => <Card className="operator-port-card" key={`${name}-${index}`}><div className="port-card-heading"><Pill tone="gray">{station}</Pill><Pill tone={state === 'Sẵn sàng' ? 'teal' : state === 'Đang sạc' ? 'blue' : 'amber'}>{state}</Pill></div><h3>{name}</h3><p><Zap size={15} /> Công suất: <strong>{power}</strong></p>{state === 'Đang sạc' ? <div className="tint-panel"><InfoLine label="Phương tiện đang sạc" value="VinFast Feliz S" /><InfoLine label="Mức pin nạp hiện tại" value="78%" /><Meter value={78} /></div> : <div className={state === 'Sẵn sàng' ? 'port-empty' : 'port-unavailable'}><CheckCircle2 size={20} />{state === 'Sẵn sàng' ? 'Sẵn sàng sạc' : state}</div>}</Card>)}</div>;
}
