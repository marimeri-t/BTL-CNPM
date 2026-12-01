import { useState } from 'react';
import { CheckCircle2, Clock3, Copy, Timer } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, InfoLine, MapSketch, Meter, Notice, PageTitle, Pill, QrMark, SectionHeading, cx } from '../../shared';
import { Field } from '../shared/Field';
import { hubNames } from '../shared/data';
import { SuccessCard } from '../shared/SuccessCard';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

type NavProps = {
  onNavigate: (id: string) => void;
};

export function ParkingBooking({ onNavigate }: NavProps) {
  const [slot, setSlot] = useState('Ô đỗ P-01 (Khu A)');
  return (
    <main className="page-content"><PageTitle>Đặt chỗ đỗ xe điện</PageTitle><div className="parking-book-layout"><div className="stack"><Card><SectionHeading>1. Chọn Hub đỗ xe</SectionHeading><Field label="" value="Hub KTX Khu B" options={hubNames} /></Card><Card><SectionHeading>2. Danh sách ô đỗ khả dụng</SectionHeading>{['Ô đỗ P-01 (Khu A)', 'Ô đỗ P-02 (Khu A)', 'Ô đỗ P-05 (Khu B)'].map((item) => <button key={item} className={cx('slot-choice', slot === item && 'chosen')} onClick={() => setSlot(item)}><span className="slot-icon">P</span><strong>{item}</strong></button>)}</Card></div><Card className="parking-schedule"><SectionHeading>Thời gian & thông tin người gửi</SectionHeading><div className="three-fields"><Field label="Ngày gửi" value="2026-05-10" type="date" /><Field label="Giờ đến dự kiến" value="07:30" type="time" /><Field label="Giờ rời đi dự kiến" value="17:00" type="time" /></div><Notice>Chỗ đỗ sẽ được hệ thống tự động giữ trước tối đa <strong>30 phút</strong> tính từ giờ hẹn đến.</Notice><div className="button-row"><Button className="grow" onClick={() => onNavigate('STU_UC09_ParkingSuccess')} icon={<CheckCircle2 size={16} />}>Xác nhận đặt chỗ đỗ</Button><Button variant="secondary">Hủy / Chọn ô khác</Button></div></Card></div></main>
  );
}

export function ParkingQr({ onNavigate }: NavProps) {
  return (
    <main className="page-content"><PageTitle>Đơn đặt chỗ đỗ</PageTitle><div className="qr-layout"><Card className="qr-main"><div className="countdown-block"><span className="countdown-ring"><Timer size={25} /></span><div><small>THỜI GIAN GIỮ CHỖ CÒN LẠI</small><strong>14:32</strong></div><Notice>Thời gian giữ chỗ tối đa 15 phút. Quét mã tại Hub để xác nhận.</Notice></div><div className="tint-panel booking-code"><small>MÃ ĐẶT GIỮ CHỖ</small><strong>#PARK-2025-P01</strong><Pill tone="green">Vé điện tử hợp lệ</Pill></div><div className="qr-large"><QrMark seed="parking" /></div><p className="caption centered">Quét mã QR tại đầu đọc barie vào để mở khóa chỗ đỗ</p><div className="otp-bar"><span><small>Mã số PIN / OTP dự phòng</small><small>Dùng khi camera nhận diện lỗi</small></span><strong>739 104</strong><button aria-label="Sao chép"><Copy size={17} /></button></div></Card><aside className="stack"><Card><SectionHeading>Thông tin đăng ký</SectionHeading><div className="info-pair"><InfoLine label="Vị trí đỗ cố định" value="Ô đỗ P-01 (Khu A)" /><InfoLine label="Biển số & Chủ sở hữu" value="59-P1 832.94 · Nguyễn Văn A" /></div></Card><Card><SectionHeading>Vị trí trạm đỗ</SectionHeading><MapSketch variant="route" /></Card><Button variant="danger" onClick={() => onNavigate('STU_UC09_ParkingBooking')}>Hủy đơn đặt</Button></aside></div></main>
  );
}

export function ParkingTicket() {
  const [duration, setDuration] = useState('+2 giờ');
  return (
    <main className="page-content narrow-page"><PageTitle>Vé đặt chỗ đỗ</PageTitle><Card><SectionHeading>Thông tin đăng ký</SectionHeading><div className="info-pair"><InfoLine label="Vị trí đỗ cố định" value="Ô đỗ P-01 (Khu A) · Hub KTX Khu B" /><InfoLine label="Biển số & Chủ sở hữu" value="59-P1 832.94 · Nguyễn Văn A" /></div></Card><Card><SectionHeading>Khung thời gian đỗ xe hiện tại</SectionHeading><div className="time-range"><div><small>BẮT ĐẦU TỪ</small><strong>07:30</strong><span>Hôm nay (07/04)</span></div><div><small>HẾT HẠN LÚC</small><strong>17:00</strong><span>Hôm nay (07/04)</span></div></div><Meter value={52} /></Card><Card className="extend-card"><SectionHeading icon={<Clock3 size={18} />}>Gia hạn thêm thời gian đỗ xe</SectionHeading><p>Bạn cần đỗ xe lâu hơn? Chọn thêm thời gian trước khi hết hạn gửi để giữ vị trí an toàn.</p><div className="duration-options">{['+1 giờ', '+2 giờ', '+4 giờ', 'Hết ngày'].map((item) => <button key={item} className={duration === item ? 'selected' : ''} onClick={() => setDuration(item)}>{item}<small>Đến {item === '+2 giờ' ? '19:00' : '18:00'}</small></button>)}</div><Button className="full-width">Xác nhận gia hạn đỗ xe</Button></Card></main>
  );
}
