import { useState } from 'react';
import { Check, CheckCircle2, Clock3, Settings2, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, Meter, Modal, PageTitle, SectionHeading, Stat } from '../../shared';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

export function ChargingSchedule({ screen, onNavigate }: Props) {
  const [auto, setAuto] = useState(true);
  const modal = screen.id === 'OPS_UC17_PriorityWeights';
  const scheduleRows = [
    { score: '98.5', plate: '59-B1 992.14', model: 'VinFast Feliz S • Fleet', connector: 'DC 22kW', battery: 12, booking: '08:30', port: 'Cổng DC-01', time: '08:05 - 08:35' },
    { score: '86.0', plate: '59-AA 023.88', model: 'e-Scooter X1 • Fleet', connector: 'DC 22kW', battery: 18, booking: '09:15', port: 'Cổng DC-02', time: '08:05 - 08:50' },
    { score: '74.2', plate: '59-P2 411.02', model: 'e-Scooter X1 • Fleet', connector: 'AC 7kW', battery: 24, booking: '09:30', port: 'Cổng AC-01', time: '08:05 - 09:35' },
    { score: '62.0', plate: '59-AA 019.45', model: 'e-Scooter X1 • Fleet', connector: 'AC 7kW', battery: 22, booking: '10:00', port: 'Cổng AC-01', time: '08:05 - 09:25' },
    { score: '45.0', plate: '59-B1 884.21', model: 'VinFast Feliz S • Fleet', connector: 'DC 22kW', battery: 35, booking: null, port: 'Cổng DC-01', time: '08:40 - 09:40' },
  ];

  return (
    <main className="page-content charging-schedule-page">
      <PageTitle action={<div className="schedule-title-actions"><button className="auto-toggle" onClick={() => setAuto(!auto)}><Settings2 size={16} /><span>Tự động định kỳ<small>Chu kỳ 15 phút</small></span><i className={auto ? 'on' : ''} /></button><Button variant="secondary" icon={<SlidersHorizontal size={16} />} onClick={() => onNavigate('OPS_UC17_PriorityWeights')}>Tùy chỉnh tiêu chí ưu tiên</Button></div>}>Lập lịch sạc thông minh</PageTitle>
      <Card className="schedule-overview">
        <label>Chọn Hub cần lập lịch<select><option>Hub KTX Khu B - Cụm B3-B4</option></select></label>
        <Stat label="Xe cần sạc" value="5 xe" detail="Mức pin < 35%" tone="red" />
        <Stat label="Cổng sạc trống" value="4 cổng" detail="2 cổng DC / 2 AC" tone="teal" />
        <Stat label="Lịch sắp tới" value="3 chuyến" />
        <Stat label="Xe cá nhân đặt" value="1 lịch" />
      </Card>
      <Card className="schedule-table-card">
        <SectionHeading trailing={<span className="schedule-explanation">Hệ thống tự động tính điểm ưu tiên dựa trên: Mức pin thấp &amp; Có lịch sử dụng gần nhất</span>}>
          Bảng đề xuất phân bổ lịch sạc tối ưu (theo điểm ưu tiên)
        </SectionHeading>
        <div className="table-scroll">
          <table className="schedule-table">
            <colgroup>
              <col style={{ width: '13%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '17%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '4%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>ĐIỂM ƯU TIÊN</th>
                <th>PHƯƠNG TIỆN</th>
                <th>LOẠI CỔNG SẠC</th>
                <th>MỨC PIN HIỆN TẠI</th>
                <th>LỊCH ĐẶT GẦN NHẤT</th>
                <th>CỔNG SẠC ĐỀ XUẤT</th>
                <th>KHUNG GIỜ SẠC</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {scheduleRows.map((row, index) => (
                <tr key={row.plate}>
                  <td><div className="schedule-score"><span>#{index + 1}</span><strong>{row.score} đ</strong></div></td>
                  <td><strong>{row.plate}</strong><small>{row.model}</small></td>
                  <td>{row.connector}</td>
                  <td>
                    <div className="schedule-battery">
                      <strong className={row.battery < 20 ? 'red-text' : ''}>{row.battery}%</strong>
                      <Meter value={row.battery} tone={row.battery >= 35 ? 'gray' : row.battery < 20 ? 'red' : 'blue'} />
                    </div>
                  </td>
                  <td>
                    <span className="schedule-booking-badge">
                      <Clock3 size={13} />
                      {row.booking ? `Có lịch đặt lúc ${row.booking}` : 'Không có lịch đặt'}
                    </span>
                  </td>
                  <td className="blue-text">{row.port}</td>
                  <td>{row.time}</td>
                  <td><span className="schedule-delete-icon" aria-hidden="true"><Trash2 size={16} /></span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card className="schedule-confirm"><strong><span className="icon-tile"><CheckCircle2 size={18} /></span> 5 phương tiện đã được lập lịch sạc tối ưu</strong><Button icon={<Check size={16} />}>Xác nhận áp dụng lịch sạc</Button></Card>
      {modal && <Modal title="Tùy chỉnh tiêu chí ưu tiên" onClose={() => onNavigate('OPS_UC17_ChargingSchedule')} footer={<><Button variant="secondary" onClick={() => onNavigate('OPS_UC17_ChargingSchedule')}>Hủy</Button><Button onClick={() => onNavigate('OPS_UC17_ChargingSchedule')}>Cập nhật</Button></>}><label className="form-field"><span>Trọng số mức pin thấp (%)</span><input type="number" defaultValue={60} /></label><label className="form-field"><span>Trọng số lịch đặt gần (%)</span><input type="number" defaultValue={40} /></label></Modal>}
    </main>
  );
}
