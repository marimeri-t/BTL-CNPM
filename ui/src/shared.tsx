import type { ButtonHTMLAttributes, ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bolt,
  Bus,
  Check,
  ChevronDown,
  CircleAlert,
  Clock3,
  GraduationCap,
  LayoutGrid,
  MapPin,
  ParkingCircle,
  Plug,
  UserRound,
} from 'lucide-react';
import type { ScreenDefinition, ScreenRole } from './screenCatalog';
import { screens } from './screenCatalog';

export function cx(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function Button({
  children,
  variant = 'primary',
  icon,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'success' | 'link';
  icon?: ReactNode;
}) {
  return (
    <button className={cx('button', `button-${variant}`, className)} {...props}>
      {icon}
      <span>{children}</span>
    </button>
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={cx('card', className)}>{children}</section>;
}

export function PageTitle({
  children,
  eyebrow,
  action,
}: {
  children: ReactNode;
  eyebrow?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-title-row">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="page-title">{children}</h1>
      </div>
      {action}
    </div>
  );
}

export function Pill({
  children,
  tone = 'blue',
}: {
  children: ReactNode;
  tone?: 'blue' | 'green' | 'amber' | 'red' | 'gray' | 'teal';
}) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function Meter({
  value,
  tone = 'blue',
}: {
  value: number;
  tone?: 'blue' | 'green' | 'amber' | 'gray' | 'red' | 'teal';
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="meter">
      <span className={`meter-fill meter-${tone}`} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function Stat({
  label,
  value,
  detail,
  tone = 'blue',
  icon,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: 'blue' | 'green' | 'amber' | 'red' | 'teal';
  icon?: ReactNode;
}) {
  return (
    <Card className={`stat stat-${tone}`}>
      <div className="stat-top">
        <span className="eyebrow">{label}</span>
        {icon && <span className="icon-tile">{icon}</span>}
      </div>
      <div className="stat-value">{value}</div>
      {detail && <div className="stat-detail">{detail}</div>}
    </Card>
  );
}

export function InfoLine({
  label,
  value,
  icon,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="info-line">
      <span className="info-label">
        {icon}
        {label}
      </span>
      <strong>{value}</strong>
    </div>
  );
}

export function SectionHeading({
  children,
  icon,
  trailing,
}: {
  children: ReactNode;
  icon?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <h2>
        {icon}
        {children}
      </h2>
      {trailing}
    </div>
  );
}

export function Notice({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: 'info' | 'warning' | 'danger' | 'success';
}) {
  const Icon = tone === 'warning' || tone === 'danger' ? CircleAlert : tone === 'success' ? Check : Bolt;
  return (
    <div className={`notice notice-${tone}`}>
      <Icon size={17} />
      <div>{children}</div>
    </div>
  );
}

export function Modal({
  title,
  children,
  footer,
  onClose,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Đóng" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </section>
    </div>
  );
}

export function QrMark({ seed = 'mobility' }: { seed?: string }) {
  const cells = Array.from({ length: 441 }, (_, index) => {
    const x = index % 21;
    const y = Math.floor(index / 21);
    const finder =
      (x < 7 && y < 7) ||
      (x > 13 && y < 7) ||
      (x < 7 && y > 13);
    if (finder) {
      const localX = x > 13 ? x - 14 : x;
      const localY = y > 13 ? y - 14 : y;
      return localX === 0 || localX === 6 || localY === 0 || localY === 6 ||
        (localX >= 2 && localX <= 4 && localY >= 2 && localY <= 4);
    }
    return ((x * 7 + y * 11 + seed.length * (x + 3)) % 5) < 2;
  });
  return (
    <svg className="qr-mark" viewBox="0 0 21 21" role="img" aria-label="Mã QR minh họa">
      <rect width="21" height="21" rx="0.8" fill="white" />
      {cells.map((active, index) =>
        active ? <rect key={index} x={index % 21} y={Math.floor(index / 21)} width="1" height="1" rx=".08" fill="#121a2d" /> : null,
      )}
      <rect x="9" y="9" width="3" height="3" rx=".5" fill="#0752d0" />
      <path d="M9.8 9.6h1.4l-.7 1.2h.8l-1.6 1.7.4-1.3h-.8z" fill="white" />
    </svg>
  );
}

export function MapSketch({ variant = 'hub' }: { variant?: 'hub' | 'route' | 'dispatch' | 'trip' }) {
  const image = variant === 'hub' ? '/assets/hub-map.png'
    : variant === 'dispatch' ? '/assets/dispatch-map.png'
      : variant === 'trip' ? '/assets/trip-map.png'
      : '/assets/route-map.png';
  return (
    <div className={`map-sketch map-${variant}`}>
      <img className="map-base-image" src={image} alt="" />
      {variant === 'route' && <>
        <svg viewBox="0 0 600 340" preserveAspectRatio="none" aria-hidden="true">
          <path className="map-route" d="M55 280 C160 220 230 230 310 160 S430 100 550 50" />
        </svg>
        <span className="map-pin pin-one"><Bus size={14} /></span>
        <span className="map-pin pin-two"><GraduationCap size={14} /></span>
        <span className="map-label label-one">Hub KTX Khu B</span>
        <span className="map-label label-two">Hub trả xe</span>
      </>}
    </div>
  );
}

function Navigation({
  role,
  active,
  onNavigate,
}: {
  role: ScreenRole;
  active: ScreenDefinition;
  onNavigate: (id: string) => void;
}) {
  if (role === 'guest') {
    return (
      <nav className="nav-links nav-guest">
        <button className={active.id === 'AUTH_UC02_Login' ? 'nav-active' : ''} onClick={() => onNavigate('AUTH_UC02_Login')}>Đăng nhập</button>
        <button className={active.id === 'AUTH_UC01_Register' ? 'nav-active' : ''} onClick={() => onNavigate('AUTH_UC01_Register')}>Đăng ký</button>
      </nav>
    );
  }
  const studentLinks = [
    { title: 'Tra cứu Hub', target: 'STU_UC04_HubSearch' },
    { title: 'Đặt xe', target: 'STU_UC06_VehicleBooking' },
    { title: 'Đặt chỗ đỗ', target: 'STU_UC09_ParkingBooking' },
    { title: 'Đặt lịch sạc', target: 'STU_UC10_ChargingBooking' },
  ];
  const operatorLinks = [
    { title: 'Tổng quan', target: 'OPS_UC12_HubOverview' },
    { title: 'Điều phối', target: 'OPS_UC15_DispatchCreate' },
    { title: 'Quản lí sự cố', target: 'OPS_UC16_IncidentList' },
    { title: 'Lịch sạc thông minh', target: 'OPS_UC17_ChargingSchedule' },
    { title: 'Mô phỏng', target: 'OPS_UC18_SimulationSetup' },
  ];
  const links = role === 'operator' ? operatorLinks : studentLinks;
  const activeGroup = active.group;
  const activeTarget = active.id.startsWith('OPS_UC12') ? 'OPS_UC12_HubOverview'
    : active.id.startsWith('OPS_UC13') || active.id.startsWith('OPS_UC14') ? 'OPS_UC12_HubOverview'
      : active.id.startsWith('OPS_UC15') ? 'OPS_UC15_DispatchCreate'
        : active.id.startsWith('OPS_UC16') ? 'OPS_UC16_IncidentList'
          : active.id.startsWith('OPS_UC17') ? 'OPS_UC17_ChargingSchedule'
            : active.id.startsWith('OPS_UC18') ? 'OPS_UC18_SimulationSetup'
              : active.id.startsWith('STU_UC04') || active.id.startsWith('STU_UC05') ? 'STU_UC04_HubSearch'
                : active.id.startsWith('STU_UC06') || active.id.startsWith('STU_UC07') || active.id.startsWith('STU_UC08') ? 'STU_UC06_VehicleBooking'
                  : active.id.startsWith('STU_UC09') ? 'STU_UC09_ParkingBooking'
                    : 'STU_UC10_ChargingBooking';
  void activeGroup;
  return (
    <nav className="nav-links">
      {links.map((link) => (
        <button
          key={link.target}
          className={activeTarget === link.target ? 'nav-active' : ''}
          onClick={() => onNavigate(link.target)}
        >
          {link.title}
        </button>
      ))}
    </nav>
  );
}

export function AppHeader({
  active,
  onNavigate,
}: {
  active: ScreenDefinition;
  onNavigate: (id: string) => void;
}) {
  const role = active.role;
  return (
    <header className="app-header">
      <div className="brand">
        <span className="brand-mark"><Bolt size={20} fill="currentColor" /></span>
        <strong>Smart E-Mobility Hub</strong>
        <span className="brand-divider" />
        <strong className="brand-university">ĐHQG-HCM</strong>
      </div>
      <Navigation role={role} active={active} onNavigate={onNavigate} />
      <div className="header-account">
        {role !== 'guest' && (
          <div className="account-name">
            <strong>Nguyễn Văn A</strong>
            <small>{role === 'operator' ? 'Điều phối viên' : 'Sinh viên'}</small>
          </div>
        )}
        {role === 'operator' && <button className="header-icon" aria-label="Thông báo"><Bell size={18} /><i /></button>}
        <details className="screen-picker">
          <summary aria-label="Chọn màn hình prototype"><LayoutGrid size={17} /><ChevronDown size={13} /></summary>
          <div className="picker-popover">
            <div className="picker-heading">Prototype · {screens.length} màn hình</div>
            <select
              aria-label="Chọn màn hình"
              value={active.id}
              onChange={(event) => onNavigate(event.target.value)}
              size={12}
            >
              {screens.map((screen) => (
                <option key={screen.id} value={screen.id}>{screen.role === 'operator' ? 'OPS' : screen.role === 'student' ? 'STU' : 'AUTH'} · {screen.title}</option>
              ))}
            </select>
          </div>
        </details>
        <button className="account-avatar" aria-label="Tài khoản"><UserRound size={18} /></button>
      </div>
    </header>
  );
}

export function AppFooter() {
  return <footer className="app-footer">© 2026 Smart E-Mobility Hub — Đại học Quốc gia TP.HCM.</footer>;
}

export function Breadcrumb({
  children,
  onBack,
}: {
  children: ReactNode;
  onBack: () => void;
}) {
  return <button className="breadcrumb" onClick={onBack}><ArrowLeft size={15} />{children}</button>;
}

export function ActionLink({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick?: () => void;
}) {
  return <button className="action-link" onClick={onClick}>{children}<ArrowRight size={15} /></button>;
}

export const commonIcons = { ArrowRight, Clock3, MapPin, ParkingCircle, Plug, UserRound };
