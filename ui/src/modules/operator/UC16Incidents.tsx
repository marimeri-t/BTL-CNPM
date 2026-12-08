import { useState } from 'react';
import { Bike, Clock3, Plus } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, InfoLine, Modal, PageTitle, Pill, SectionHeading, Stat } from '../../shared';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

const incidentRows = [
  { id: '#SC-2025-084', device: 'Xe máy điện VNUE-MB-1092', hub: 'Hub KTX Khu B', status: 'Đang bảo trì', text: 'Hỏng phanh đĩa trước, đèn tín hiệu rẽ trái không sáng. Cần kiểm tra hệ thống dây cáp điều khiển tay lái.' },
  { id: '#SC-2025-083', device: 'Cổng sạc AC-04', hub: 'Hub KTX Khu B', status: 'Chờ kiểm tra', text: 'Lỗi rò-le ngắt quá tải nhiệt (>65°C). Hệ thống bảo vệ đã tự động ngắt nguồn khẩn cấp.' },
  { id: '#SC-2025-082', device: 'e-Scooter VNUE-SC-8845', hub: 'Hub Ga Metro', status: 'Đang bảo trì', text: 'Mất kết nối mô-đun 4G/GPS. Cơ chế chốt neo điện tử không nhận lệnh nhả.' },
  { id: '#SC-2025-080', device: 'Cổng sạc DC-02', hub: 'Hub ĐH Bách Khoa', status: 'Đã giải quyết', text: 'Cáp sạc bị kẹt chốt an toàn cơ học với thân xe.' },
];

export function IncidentList({ onNavigate }: Props) {
  const [filter, setFilter] = useState('Tất cả sự cố (6)');
  return (
    <main className="page-content"><div className="incident-toolbar"><div className="segmented">{['Tất cả sự cố (6)', 'Đang bảo trì (3)', 'Chờ kiểm tra (2)', 'Đã giải quyết (1)'].map((item) => <button key={item} className={filter === item ? 'selected' : ''} onClick={() => setFilter(item)}>{item}</button>)}</div><Button onClick={() => onNavigate('OPS_UC16_IncidentCreate')} icon={<Plus size={16} />}>Tạo báo cáo sự cố mới</Button></div><div className="stack incident-list">{incidentRows.map((incident) => <Card className="incident-row" key={incident.id}><span className="icon-tile"><Bike size={19} /></span><div><h2><strong>{incident.id}</strong> · {incident.device} <Pill tone="gray">{incident.hub}</Pill></h2><p>{incident.text}</p><small><Clock3 size={13} /> Cập nhật cuối: 08:40 hôm nay</small></div><div><Pill tone={incident.status === 'Đã giải quyết' ? 'gray' : incident.status === 'Chờ kiểm tra' ? 'blue' : 'red'}>{incident.status}</Pill><button className="action-link" onClick={() => onNavigate('OPS_UC16_IncidentDetail')}>Xem chi tiết phiếu →</button></div></Card>)}</div></main>
  );
}

export function IncidentDetail() {
  return (
    <main className="page-content"><button className="breadcrumb">← Quay lại danh sách sự cố</button><PageTitle>Phiếu sự cố #SC-2025-084</PageTitle><div className="incident-detail-grid"><Card><SectionHeading icon={<Bike size={17} />}>Thông tin thiết bị gặp sự cố</SectionHeading><div className="detail-grid"><InfoLine label="Loại thiết bị" value="VinFast Feliz S • 59-P1 832.94" /><InfoLine label="Mã thiết bị" value="VNUE-MB-1092" /><InfoLine label="Hub trực thuộc" value="Hub KTX Khu B" /><InfoLine label="Vị trí hiện tại" value="Ô đỗ B-01" /></div><div className="two-stats"><Stat label="Mức pin hiện tại" value="35%" tone="amber" /><Stat label="Trạng thái khóa từ xa" value="ĐÃ KHÓA HỆ THỐNG" tone="red" /></div><SectionHeading>Mô tả sự cố</SectionHeading><div className="tint-panel">Xe báo lỗi phanh đĩa trước bó cứng, không nhả sau khi trả xe vào cổng. Đèn tín hiệu xi-nhan trái không sáng khi gạt công tắc.</div></Card><aside className="stack"><Card><SectionHeading>Tiến độ xử lí</SectionHeading><div className="tint-panel"><strong>KTV Nguyễn Văn B</strong><small>Nhân sự trực tiếp · Đội Kỹ thuật & Bảo dưỡng</small></div><div className="timeline"><p><small>08:15</small><strong>Tiếp nhận sự cố & tự động khóa thiết bị</strong><span>Đã vô hiệu hóa nút mở khóa từ ứng dụng.</span></p><p><small>08:30</small><strong>KTV kiểm tra thực địa & thay linh kiện</strong><span>Đang xử lý tại Hub.</span></p></div><Button className="full-width" variant="success">Cập nhật Sẵn sàng hoạt động & Đóng phiếu</Button></Card></aside></div></main>
  );
}

export function IncidentCreate({ onNavigate }: Props) {
  const [deviceType, setDeviceType] = useState('Xe điện');
  return (
    <main className="page-content"><div className="incident-toolbar"><div className="segmented"><button className="selected">Tất cả sự cố (6)</button><button>Đang bảo trì (3)</button><button>Chờ kiểm tra (2)</button></div><Button icon={<Plus size={16} />}>Tạo báo cáo sự cố mới</Button></div><div className="stack incident-list">{incidentRows.map((incident) => <Card className="incident-row" key={incident.id}><span className="icon-tile"><Bike size={19} /></span><div><h2>{incident.id} · {incident.device}</h2><p>{incident.text}</p></div><Pill tone="blue">{incident.status}</Pill></Card>)}</div><Modal title="Tạo báo cáo sự cố thiết bị mới" onClose={() => onNavigate('OPS_UC16_IncidentList')} footer={<><Button variant="secondary" onClick={() => onNavigate('OPS_UC16_IncidentList')}>Hủy bỏ</Button><Button onClick={() => onNavigate('OPS_UC16_IncidentDetail')}>Xác nhận tạo báo cáo</Button></>}><label className="field-label">Phân loại *</label><div className="type-toggle">{['Xe điện', 'Cổng sạc'].map((item) => <button className={deviceType === item ? 'selected' : ''} key={item} onClick={() => setDeviceType(item)}>{item}</button>)}</div><label className="form-field"><span>Mã thiết bị *</span><input defaultValue="VNUE-MB-1092" /></label><label className="form-field"><span>Loại sự cố kỹ thuật *</span><select defaultValue="Lỗi cơ khí / Phanh & Đèn tín hiệu"><option>Lỗi cơ khí / Phanh & Đèn tín hiệu</option><option>Lỗi kết nối</option><option>Lỗi nhiệt độ</option></select></label><label className="form-field"><span>Mô tả sự cố *</span><textarea defaultValue="Phanh đĩa trước bị bó cứng khi đưa xe vào cột neo, đèn xi-nhan trái không sáng khi gạt công tắc." /></label></Modal></main>
  );
}
