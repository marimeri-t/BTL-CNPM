import { Check } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, InfoLine } from '../../shared';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

export function SuccessCard({ kind, onNavigate }: { kind: 'vehicle' | 'parking' | 'charging'; onNavigate: Props['onNavigate'] }) {
  const content = {
    vehicle: { title: 'Đặt xe thành công!', intro: 'Hệ thống đã khóa tạm thời phương tiện và giữ xe cho bạn. Bạn có 15 phút để đến Hub và nhận xe.', code: '#ORD-8821-KTXB', action: 'Xem đơn đặt xe', target: 'STU_UC07_VehicleQR' },
    parking: { title: 'Đặt chỗ đỗ thành công!', intro: 'Hệ thống đã giữ trước vị trí đỗ xe cho bạn. Bạn có 30 phút từ giờ hẹn đến trạm và check-in qua barie.', code: '#PARK-2025-P01', action: 'Xem đơn đặt chỗ', target: 'STU_UC09_ParkingQR' },
    charging: { title: 'Đặt lịch sạc thành công!', intro: 'Hệ thống đã giữ chỗ cổng sạc cho xe của bạn. Vui lòng đến Hub đúng giờ hẹn và cắm sạc vào phương tiện.', code: '#CHG-2025-S02', action: 'Xem tình trạng sạc', target: 'STU_UC10_ChargingQR' },
  }[kind];
  return (
    <main className="centered-page">
      <Card className="success-card"><div className="success-icon"><Check size={30} /></div><h1>{content.title}</h1><p>{content.intro}</p><div className="success-details"><InfoLine label="Mã đơn đặt" value={content.code} />{kind === 'vehicle' && <><InfoLine label="Phương tiện" value="e-Scooter X-Pro 2024" /><InfoLine label="Vị trí nhận xe" value="Cột neo số 03 - Hub KTX Khu B" /><InfoLine label="Hub trả xe" value="Hub ĐH Khoa học Tự nhiên" /></>}{kind === 'parking' && <><InfoLine label="Vị trí ô đỗ" value="Ô đỗ P-01 (Khu A)" /><InfoLine label="Địa điểm" value="Hub KTX Khu B - Đại lộ Nguyễn Du" /><InfoLine label="Thời gian gửi dự kiến" value="07:30 – 17:00, hôm nay" /></>}{kind === 'charging' && <><InfoLine label="Cổng sạc" value="Trụ S02 - Cổng AC-02" /><InfoLine label="Địa điểm" value="Hub KTX Khu B" /><InfoLine label="Nhu cầu sạc" value="30% → 90% (~5.4 kWh)" /></>}</div><Button className="full-width" onClick={() => onNavigate(content.target)}>{content.action} →</Button><button className="plain-link" onClick={() => onNavigate('STU_UC04_HubSearch')}>Quay lại trang chủ</button></Card>
    </main>
  );
}
