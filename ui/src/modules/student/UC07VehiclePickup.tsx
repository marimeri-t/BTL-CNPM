import { Bike, MapPin, Timer } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, InfoLine, MapSketch, Notice, PageTitle, QrMark, SectionHeading } from '../../shared';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

export function VehicleQr({ onNavigate }: Props) {
  return (
    <main className="page-content">
      <PageTitle>Đơn đặt xe dùng chung</PageTitle>
      <div className="qr-layout">
        <Card className="qr-main"><div className="countdown-block"><span className="countdown-ring"><Timer size={25} /></span><div><small>THỜI GIAN NHẬN XE CÒN LẠI</small><strong>14:32</strong></div><Notice>Thời gian nhận xe tối đa <strong>15 phút</strong>. Sau thời gian này, phương tiện không còn được giữ trước nữa.</Notice></div><h2>Mã nhận xe tại trụ</h2><p>Di chuyển đến Trụ neo Cột số 03 tại Hub KTX Khu B để nhận xe.</p><div className="qr-code-panel"><div className="qr-paper"><QrMark seed="vehicle" /><small>Quét tại đầu đọc trên trụ neo</small></div><div><small>MÃ OTP MỞ KHÓA</small><strong className="otp-code">849·201</strong><p>Nhập 6 chữ số này trên bàn phím tại Cột 03 nếu không dùng camera quét mã.</p></div></div><Button className="full-width" variant="danger" onClick={() => onNavigate('STU_UC06_VehicleBooking')}>Hủy đơn đặt</Button></Card>
        <aside className="stack"><Card><SectionHeading icon={<Bike size={16} />}>Thông tin xe đã chọn</SectionHeading><div className="vehicle-photo"><img src="/assets/vehicle-photo.png" alt="Xe điện tại trạm Smart E-Mobility Hub" /></div><InfoLine label="Mức pin hiện tại" value="94%" /><InfoLine label="Vị trí xe" value="Cột số 03 · Hub KTX Khu B" /><InfoLine label="Khoảng cách tới xe" value="250m (3 phút đi bộ)" /></Card><Card><SectionHeading icon={<MapPin size={16} />}>Vị trí trạm đón xe</SectionHeading><MapSketch variant="route" /><p className="caption">Trụ neo số 03 nằm cạnh lối vào sảnh chính nhà B4, Ký túc xá Khu B ĐHQG-HCM.</p></Card></aside>
      </div>
    </main>
  );
}
