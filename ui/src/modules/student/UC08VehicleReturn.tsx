import { BatteryCharging, Bike, CheckCircle2, Clock3, MapPin, Navigation, ParkingCircle, RotateCcw, ShieldCheck, Timer } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, InfoLine, MapSketch, Notice, PageTitle, Pill, SectionHeading } from '../../shared';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

type NavProps = {
  onNavigate: (id: string) => void;
};

export function TripTracking({ onNavigate }: Props) {
  return (
    <main className="page-content trip-tracking-page">
      <PageTitle>Hành trình đang diễn ra</PageTitle>
      <div className="trip-layout">
        <div className="stack">
          <Card className="trip-vehicle-card">
            <div className="vehicle-card-title">
              <span className="icon-tile"><Bike size={22} /></span>
              <div>
                <small>MÃ PHƯƠNG TIỆN</small>
                <h2>e-Scooter X-Pro</h2>
                <strong className="blue-text">VNUE-SC-8821</strong>
              </div>
            </div>
            <div className="trip-stats">
              <div className="trip-stat">
                <div className="trip-stat-label"><Clock3 size={14} />Thời gian</div>
                <strong>18:45</strong>
              </div>
              <div className="trip-stat">
                <div className="trip-stat-label"><BatteryCharging size={14} />Mức pin</div>
                <strong>86%</strong>
              </div>
              <div className="trip-stat">
                <div className="trip-stat-label"><Navigation size={14} />Quãng đường</div>
                <strong>3.2 <small>km</small></strong>
              </div>
            </div>
          </Card>
          <Card className="trip-map">
            <SectionHeading
              icon={<MapPin size={17} />}
              trailing={<span className="trip-distance">1.2 km • ~4 phút</span>}
            >
              Vị trí Hub trả xe
            </SectionHeading>
            <MapSketch variant="trip" />
          </Card>
        </div>
        <div className="stack trip-return-stack">
          <Card className="trip-info-card">
            <div className="trip-info-heading">
              <span><ParkingCircle size={18} /></span>
              <h2>Thông tin trả xe đã đăng ký</h2>
            </div>
            <Notice>
              Thông tin trả xe đã được hệ thống xác nhận và khóa vị trí nhằm đảm bảo có đỗ. Thời gian giữ ô đỗ trả xe tối đa <strong>30 phút</strong>. Vui lòng di chuyển đến điểm hẹn đúng thời gian đã trả xe.
            </Notice>
            <div className="trip-info-grid">
              <div className="trip-info-cell">
                <small>Hub trả xe</small>
                <strong>Hub ĐH Khoa học Tự nhiên</strong>
              </div>
              <div className="trip-info-cell">
                <small>Vị trí ô đỗ trả xe</small>
                <strong className="blue-text">Ô đỗ B-08</strong>
              </div>
              <div className="trip-time-cell">
                <div className="trip-time-main">
                  <small>Thời gian trả xe</small>
                  <strong>11:30 • Hôm nay</strong>
                </div>
                <div className="trip-time-remaining">
                  <span className="trip-timer-icon"><Timer size={17} /></span>
                  <span><small>Thời gian còn lại</small><strong>Còn 35 phút</strong></span>
                </div>
              </div>
            </div>
            <div className="instruction-box trip-instruction">
              <div className="trip-instruction-heading"><ShieldCheck size={17} /><strong>Hướng dẫn trả xe tại trụ</strong></div>
              <ol>
                <li>Di chuyển xe vào đúng khu vực <strong>Hub ĐH Khoa học Tự nhiên</strong>.</li>
                <li>Đưa đầu xe vào đúng <strong>ô đỗ B-08</strong>, đảm bảo xe đã vào chốt khóa an toàn.</li>
                <li>Chờ đèn LED trên trụ chuyển sang <strong>xanh lục</strong>, sau đó nhấn nút <strong>“Trả xe / Kết thúc chuyến đi”</strong> phía dưới.</li>
              </ol>
            </div>
          </Card>
          <Button className="full-width large-button" onClick={() => onNavigate('STU_UC08_ReturnSuccess')} icon={<RotateCcw size={17} />}>Trả xe / Kết thúc chuyến đi</Button>
        </div>
      </div>
    </main>
  );
}

export function ReturnSuccess({ onNavigate }: NavProps) {
  return (
    <main className="centered-page return-page"><div className="success-icon"><CheckCircle2 size={30} /></div><h1>Trả phương tiện thành công!</h1><Card className="return-card"><div className="tint-panel vehicle-banner"><Bike size={27} /><div><small>PHƯƠNG TIỆN BÀN GIAO</small><h2>VNUE-SC-8821</h2><span>e-Scooter X-Pro 2024</span></div><Pill tone="teal">✓ AVAILABLE</Pill></div><div className="return-columns"><div><SectionHeading>Hành trình di chuyển</SectionHeading><div className="timeline"><p><small>Hub bắt đầu</small><strong>Hub Ký túc xá Khu B</strong><span>Nhận xe lúc 08:15</span></p><p><small>Hub kết thúc</small><strong>Hub ĐH Khoa học Tự nhiên</strong><span>Trả xe lúc 08:37</span></p></div><div className="tint-panel"><InfoLine label="Tổng thời gian" value="22 phút" /></div></div><div><SectionHeading>Thông số chốt sạc Hub</SectionHeading><div className="tint-panel"><InfoLine label="Mức pin khi trả" value="84%" /><InfoLine label="Cổng đỗ P-08" value="Đã khóa chốt an toàn" /></div></div></div></Card><Button onClick={() => onNavigate('STU_UC04_HubSearch')}>Quay lại trang chủ →</Button></main>
  );
}
