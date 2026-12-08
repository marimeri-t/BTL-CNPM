import { useState } from 'react';
import { BatteryCharging, CheckCircle2, Clock3, Copy, Navigation, Plug, Power, Timer, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, InfoLine, Meter, Notice, PageTitle, Pill, QrMark, SectionHeading, Stat, cx } from '../../shared';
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

function ChargingStepHeading({
  step,
  children,
  detail,
}: {
  step: number;
  children: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <div className="charging-step-heading">
      <span className="charging-step-number">{step}</span>
      <h2>{children}</h2>
      {detail && <span className="charging-step-detail">{detail}</span>}
    </div>
  );
}

export function ChargingBooking({ onNavigate }: NavProps) {
  const [port, setPort] = useState('Cổng AC-02');
  const [type, setType] = useState('AC 7kW Chuẩn');
  return (
    <main className="page-content charging-booking-page">
      <PageTitle>Đăng ký lịch sạc điện cho xe cá nhân</PageTitle>
      <div className="booking-columns charging-booking-columns">
        <div className="stack">
          <Card className="charging-hub-card">
            <ChargingStepHeading
              step={1}
              detail={<><Navigation size={14} /> Cách bạn ~250m</>}
            >
              Chọn điểm sạc (Hub)
            </ChargingStepHeading>
            <Field label="" value="Hub KTX Khu B" options={hubNames} />
          </Card>
          <Card className="charging-ports-card">
            <ChargingStepHeading step={2}>Chọn loại cổng sạc</ChargingStepHeading>
            <div className="segmented charging-type-toggle">
              {['AC 7kW Chuẩn', 'DC 22kW Nhanh'].map((item) => (
                <button
                  className={type === item ? 'selected' : ''}
                  key={item}
                  onClick={() => setType(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            <ChargingStepHeading step={3} detail="Nhấn để chọn cổng">
              Danh sách cổng sạc khả dụng
            </ChargingStepHeading>
            <div className="charging-select-grid">
              {['Cổng AC-01', 'Cổng AC-02', 'Cổng AC-03', 'Cổng AC-04'].map((item) => (
                <button
                  key={item}
                  onClick={() => setPort(item)}
                  className={cx('charging-select', port === item && 'chosen')}
                >
                  <strong>{item}</strong>
                  <small>⚡ 7kW Tiêu chuẩn · {port === item ? 'Đang chọn' : 'Trống'}</small>
                </button>
              ))}
            </div>
          </Card>
        </div>
        <Card className="charging-form">
          <ChargingStepHeading step={4}>Chọn ngày & khung giờ sạc</ChargingStepHeading>
          <Field label="Ngày sạc" value="2026-05-10" type="date" />
          <Field label="Thời gian bắt đầu sạc" value="09:00" type="time" />
          <small className="charging-time-hint">Giữ chỗ tự động 15 phút từ giờ bắt đầu</small>
          <ChargingStepHeading step={5}>Mức pin & Nhu cầu sạc</ChargingStepHeading>
          <div className="battery-targets">
            <div><span>Mức pin hiện tại</span><strong>30%</strong><Meter value={30} /></div>
            <div><span>Mục tiêu nạp đến</span><strong>90%</strong><Meter value={90} /></div>
          </div>
          <p className="teal-text">⚡ Dự kiến thời gian sạc: ~2 giờ</p>
          <div className="button-row charging-booking-actions">
            <Button variant="secondary" className="grow">Hủy bỏ</Button>
            <Button className="grow" onClick={() => onNavigate('STU_UC10_ChargingSuccess')} icon={<CheckCircle2 size={16} />}>
              Xác nhận đặt lịch sạc
            </Button>
          </div>
        </Card>
      </div>
    </main>
  );
}

export function ChargingQr({ onNavigate }: NavProps) {
  return (
    <main className="page-content"><PageTitle>Đơn đặt lịch sạc cá nhân</PageTitle><div className="qr-layout"><Card className="qr-main"><div className="booking-code tint-panel"><small>MÃ ĐẶT GIỮ CHỖ</small><strong>#CHG-2025-S02</strong><Pill tone="green">Vé điện tử hợp lệ</Pill></div><div className="qr-large"><QrMark seed="charging" /></div><p className="caption centered">Quét mã QR tại đầu đọc barie vào để mở khóa cổng sạc</p><div className="otp-bar"><span><small>Mã số PIN / OTP dự phòng</small><small>Dùng khi camera nhận diện lỗi</small></span><strong>739 104</strong><button aria-label="Sao chép"><Copy size={17} /></button></div></Card><aside className="stack"><Card><SectionHeading>Thông tin phiên sạc</SectionHeading><div className="tint-panel"><InfoLine label="Vị trí & Cổng cắm" value="Trụ S02 - Cổng AC-02" /><InfoLine label="Phương tiện đăng ký" value="Xe máy điện VinFast Feliz" /><InfoLine label="Bắt đầu sạc" value="09:00 · 15/05/2026" /><InfoLine label="Nhiệt độ đầu sạc" value="34°C - An toàn" /></div></Card><Button variant="danger" onClick={() => onNavigate('STU_UC10_ChargingBooking')}>Hủy đơn</Button></aside></div></main>
  );
}

export function ChargingMonitor() {
  return (
    <main className="page-content"><PageTitle>Theo dõi tiến trình sạc</PageTitle><div className="charging-monitor-layout"><div className="stack"><Card><SectionHeading>Trạng thái dung lượng <Pill>Sạc nhanh AC</Pill></SectionHeading><div className="charge-gauge-row"><div className="charge-gauge"><div><small>MỨC PIN HIỆN TẠI</small><strong>68<span>%</span></strong><Pill tone="green">Mục tiêu 90%</Pill></div></div><div className="charge-info"><div><Clock3 size={18} /><span>Thời gian đã sạc<strong>48 phút</strong></span></div><div><Timer size={18} /><span>Dự kiến đầy lúc<strong>10:30 <small>(còn 42 phút)</small></strong></span></div></div></div><div className="charge-progress-label"><span>Bắt đầu (30%)</span><span>Hiện tại (68%)</span><span>Mục tiêu (90%)</span></div><Meter value={68} /></Card><div className="three-stats"><Stat label="Công suất tức thời" value="6.8 kW" icon={<Zap size={16} />} /><Stat label="Điện áp & Cường độ" value="220V - 31A" icon={<Plug size={16} />} /><Stat label="Điện năng nạp" value="3.4 / 5.4 kWh" icon={<BatteryCharging size={16} />} /></div></div><div className="stack"><Card><SectionHeading>Thông tin phiên sạc</SectionHeading><div className="tint-stack"><InfoLine label="Vị trí & Cổng cắm" value="Trụ S02 - Cổng AC-02 · Hub KTX Khu B" /><InfoLine label="Phương tiện đăng ký" value="Xe máy điện VinFast Feliz · 59-P1 832.94" /><InfoLine label="Bắt đầu sạc" value="09:00 · 15/05/2025" /><InfoLine label="Nhiệt độ đầu sạc" value="34°C - An toàn" /></div></Card><Card><SectionHeading>Tác vụ điều khiển</SectionHeading><Button className="full-width" variant="danger" icon={<Power size={16} />}>Dừng sạc từ xa</Button><Notice>Vui lòng di chuyển xe khỏi trụ sạc trong vòng 15 phút sau khi pin đầy.</Notice></Card></div></div></main>
  );
}
