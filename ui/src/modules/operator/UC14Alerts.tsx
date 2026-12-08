import { Clock3, ShieldAlert, Truck } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, Meter, PageTitle, Pill, Stat } from '../../shared';
import { hubData } from './hubData';
import { HubOverview } from './UC12HubOverview';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

export function AlertList({ onNavigate }: Props) {
  return (
    <main className="page-content"><button className="breadcrumb" onClick={() => onNavigate('OPS_UC12_HubOverview')}>← Quay lại Tổng quan mạng lưới</button><PageTitle>Danh sách cảnh báo Hub</PageTitle><div className="two-stats"><Stat label="CẢNH BÁO QUÁ TẢI (≥90%)" value="01 Trạm" tone="red" icon={<ShieldAlert size={20} />} /><Stat label="CẦN CHÚ Ý (≥70%)" value="01 Trạm" tone="amber" icon={<ShieldAlert size={20} />} /></div><div className="stack alert-list">{hubData.slice(0, 2).map((hub) => <Card className={`alert-list-row alert-${hub.tone}`} key={hub.name}><div><h2>{hub.name}</h2><Pill tone={hub.tone === 'red' ? 'red' : 'amber'}>{hub.tone === 'red' ? `✱ Quá tải (${hub.rate}%)` : `Cần chú ý (${hub.rate}%)`}</Pill><small><Clock3 size={13} /> {hub.tone === 'red' ? '5' : '14'} phút trước</small></div><div className="alert-rate"><strong>Xe khả dụng: {hub.vehicles}</strong><Meter value={hub.rate} tone={hub.tone === 'red' ? 'red' : 'amber'} /><small>{hub.rate}% công suất</small></div><div className="stack"><Button variant={hub.tone === 'red' ? 'danger' : 'primary'} icon={<Truck size={15} />} onClick={() => onNavigate('OPS_UC15_DispatchCreate')}>Điều phối xe</Button><Button variant="secondary">Bỏ qua</Button></div></Card>)}</div></main>
  );
}

export function UC14Alerts({ screen, onNavigate }: Props) {
  return screen.id === 'OPS_UC14_AlertPopup'
    ? <HubOverview screen={screen} onNavigate={onNavigate} />
    : <AlertList screen={screen} onNavigate={onNavigate} />;
}
