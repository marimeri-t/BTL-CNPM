import { useState } from 'react';
import { ArrowUpRight, Bike, KeyRound, Power, ShieldCheck, UserRound } from 'lucide-react';
import type { ScreenDefinition } from '../../screenCatalog';
import { Button, Card, Pill, cx } from '../../shared';
import { Field } from '../shared/Field';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

type NavProps = {
  onNavigate: (id: string) => void;
};

export function AuthScreen({ register, onNavigate }: { register: boolean; onNavigate: Props['onNavigate'] }) {
  const [role, setRole] = useState('Sinh viên');
  return (
    <main className={cx('auth-page', register && 'auth-register')}>
      {register && <h1 className="auth-page-title">Tạo tài khoản mới</h1>}
      <Card className="auth-card">
        {!register && <div className="auth-symbol"><Bike size={23} /></div>}
        {!register && <h1 className="auth-card-title">Đăng nhập tài khoản</h1>}
        <div className="segmented auth-role">
          {['Sinh viên', 'Người vận hành'].map((item) => (
            <button key={item} className={role === item ? 'selected' : ''} onClick={() => setRole(item)}>
              {item === 'Sinh viên' ? <Bike size={15} /> : <UserRound size={15} />}{item}
            </button>
          ))}
        </div>
        {register && <Field label="Họ và tên" placeholder="Nguyễn Văn A" />}
        <Field label="Email" placeholder={register ? 'nguyenvana@gmail.com' : 'user@gmail.com'} icon={<UserRound size={16} />} />
        {register && <Field label="Số điện thoại" placeholder="Nhập số điện thoại của bạn" />}
        <Field label="Mật khẩu" type="password" placeholder={register ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu bảo mật'} icon={<KeyRound size={16} />} />
        {register && <Field label="Xác nhận mật khẩu" type="password" placeholder="Nhập lại mật khẩu" icon={<KeyRound size={16} />} />}
        {!register && <div className="forgot-link">Quên mật khẩu?</div>}
        <Button className="full-width auth-submit" icon={<ArrowRightIcon />}>
          {register ? 'Đăng ký tài khoản' : 'Đăng nhập'}
        </Button>
        <Button variant="outline" className="full-width" icon={<GraduationIcon />}>
          {register ? 'Đăng ký bằng Email ĐHQG-HCM' : 'Đăng nhập bằng Email ĐHQG-HCM'}
        </Button>
        <div className="auth-switch">
          {register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}
          <button onClick={() => onNavigate(register ? 'AUTH_UC02_Login' : 'AUTH_UC01_Register')}>
            {register ? 'Đăng nhập' : 'Đăng ký ngay'}
          </button>
        </div>
      </Card>
    </main>
  );
}

function ArrowRightIcon() {
  return <ArrowUpRight size={17} />;
}

function GraduationIcon() {
  return <ShieldCheck size={17} />;
}

export function LogoutScreen({ onNavigate }: NavProps) {
  return (
    <main className="centered-page">
      <Card className="confirmation-card">
        <div className="success-icon"><Power size={28} /></div>
        <h1>Đăng xuất khỏi hệ thống</h1>
        <p>Bạn có chắc chắn muốn đăng xuất khỏi tài khoản trên hệ thống Smart E-Mobility Hub không?</p>
        <div className="account-summary">
          <span className="icon-tile"><UserRound size={20} /></span>
          <div><strong>Nguyễn Văn A</strong><small>21127088@student.vnuhcm.edu.vn</small></div>
          <Pill>Sinh viên</Pill>
        </div>
        <div className="button-row">
          <Button variant="secondary" onClick={() => onNavigate('STU_UC04_HubSearch')}>Hủy bỏ</Button>
          <Button icon={<Power size={16} />} onClick={() => onNavigate('AUTH_UC02_Login')}>Đăng xuất</Button>
        </div>
      </Card>
    </main>
  );
}
