import { useState } from 'react';
import { Bike, CheckCircle2, Footprints } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, Notice, PageTitle, Pill, cx } from '../../shared';
import { Field } from '../shared/Field';
import { hubNames } from '../shared/data';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

export function VehicleBooking({ onNavigate }: Props) {
  const [vehicle, setVehicle] = useState('e-Scooter X-Pro 2024');
  return (
    <main className="page-content">
      <PageTitle>Đặt xe dùng chung</PageTitle>
      <div className="booking-columns">
        <Card className="booking-card"><div className="step-label">BƯỚC 1</div><h2>Chọn điểm nhận & xe</h2><Field label="1. Chọn Hub nhận xe" value="Hub KTX Khu B" options={hubNames} /><p className="inline-meta"><Footprints size={14} /> Cách bạn 250m · 12 xe khả dụng</p><div className="form-subhead"><strong>2. Chọn phương tiện</strong><small>Nhấn thẻ để chọn</small></div>
          {['e-Scooter X-Pro 2024', 'e-Bike Swift City', 'VinFast Evo 200 Lite'].map((item, index) => <button className={cx('select-vehicle', vehicle === item && 'chosen')} onClick={() => setVehicle(item)} key={item}><span className="icon-tile"><Bike size={20} /></span><span><strong>{item}</strong><small>Mã: VNUE-SC-{8821 + index} · Cột neo số 03</small></span><Pill tone="green">Pin {94 - index * 6}%</Pill></button>)}
          <Notice tone="warning">Thời gian giữ chỗ tối đa 15 phút sau khi nhấn Xác nhận đặt xe.</Notice>
        </Card>
        <Card className="booking-card"><div className="step-label">BƯỚC 2</div><h2>Chọn điểm trả & xác nhận</h2><div className="tint-panel user-panel"><strong>Nguyễn Văn A</strong><span><Pill tone="green">Đã xác thực sinh viên xanh</Pill></span><small>Sinh viên Đại học Quốc gia TP. Hồ Chí Minh</small></div><Field label="Điểm nhận xe" value="Hub KTX Khu B | Cột neo 03" /><Field label="Điểm trả xe dự kiến" value="Hub ĐH Khoa học Tự nhiên" options={hubNames} /><Field label="Thời gian trả xe dự kiến" value="09:30 AM" type="time" /><Notice tone="warning">Hub và thời gian trả xe sẽ không được thay đổi sau khi xác nhận đặt xe.</Notice><label className="check-row"><input type="checkbox" defaultChecked /> Tôi cam kết tuân thủ quy định an toàn giao thông và quy chế sử dụng phương tiện xanh của ĐHQG-HCM.</label><div className="button-row"><Button className="grow" onClick={() => onNavigate('STU_UC06_VehicleSuccess')} icon={<CheckCircle2 size={16} />}>Xác nhận đặt xe</Button><Button variant="outline">Hủy đơn đặt</Button></div></Card>
      </div>
    </main>
  );
}
