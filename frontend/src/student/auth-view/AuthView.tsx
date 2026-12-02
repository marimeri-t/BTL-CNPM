import React, { useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope, Role } from '../../shared/types';
import { MobilityLoginIcon, OperatorIcon, StudentIcon } from '../../shared/UiIcons';

type AuthPayload = { token: string; userId: string; role: Role; fullName?: string; email?: string };
type AuthViewProps = { initialMode?: 'login' | 'register'; initialNotice?: string };

export const AuthView: React.FC<AuthViewProps> = ({ initialMode = 'login', initialNotice = '' }) => {
  const { setAuth } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [selectedRole, setSelectedRole] = useState<Role>('STUDENT');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [status, setStatus] = useState(initialNotice);
  const [statusKind, setStatusKind] = useState<'error' | 'success'>(initialNotice ? 'success' : 'error');
  const [busy, setBusy] = useState(false);

  const finishLogin = (data?: AuthPayload) => {
    if (!data) throw new Error('Không nhận được thông tin phiên đăng nhập.');
    if (data.role !== selectedRole) {
      throw new Error(`Tài khoản này thuộc vai trò ${data.role === 'STUDENT' ? 'Sinh viên' : 'Người vận hành'}. Hãy chọn đúng vai trò để tiếp tục.`);
    }
    setAuth(data.token, data.userId, data.role, data.fullName, data.email);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setStatus('');
    try {
      if (mode === 'register') {
        if (!name.trim()) throw new Error('Vui lòng nhập họ và tên.');
        if (!email.trim()) throw new Error('Vui lòng nhập email.');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error('Email không đúng định dạng.');
        if (!phone.trim()) throw new Error('Vui lòng nhập số điện thoại.');
        if (password.length < 6) throw new Error('Mật khẩu phải có ít nhất 6 ký tự.');
        if (password !== confirmPassword) throw new Error('Mật khẩu xác nhận không khớp.');
        await apiRequest<ApiEnvelope>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ fullName: name.trim(), email: email.trim(), phoneNumber: phone.trim(), password, confirmPassword, role: selectedRole }),
        });
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        setStatusKind('success');
        setStatus('Đăng ký tài khoản thành công');
        return;
      }
      if (!email.trim()) throw new Error('Vui lòng nhập email.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error('Email không đúng định dạng.');
      if (!password) throw new Error('Vui lòng nhập mật khẩu.');
      const response = await apiRequest<ApiEnvelope<AuthPayload>>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      finishLogin(response.data);
    } catch (error) {
      setStatusKind('error');
      setStatus(authErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleSSO = async () => {
    setBusy(true);
    setStatus('');
    try {
      const response = await apiRequest<ApiEnvelope<AuthPayload>>('/auth/sso', {
        method: 'POST', body: JSON.stringify({ ssoToken: 'vnu-demo-sso-token' }),
      });
      finishLogin(response.data);
    } catch (error) {
      setStatusKind('error');
      setStatus(authErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const changeMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setStatus('');
    setStatusKind('error');
  };

  return (
    <main className={`auth-page ${mode === 'register' ? 'register-page' : 'login-page'}`}>
      <div className="auth-layout">
      {mode === 'register' && <h1 className="auth-page-heading" id="auth-title">Tạo tài khoản mới</h1>}
      <section className="auth-card" aria-labelledby="auth-title">
        {mode === 'login' && <div className="login-mark"><MobilityLoginIcon /></div>}
        {mode === 'login' && <h1 id="auth-title">Đăng nhập tài khoản</h1>}

        <div className="role-segment" aria-label="Chọn vai trò">
          <button type="button" className={selectedRole === 'STUDENT' ? 'selected' : ''} onClick={() => setSelectedRole('STUDENT')}><StudentIcon className="role-icon"/>Sinh viên</button>
          <button type="button" className={selectedRole === 'OPERATOR' ? 'selected' : ''} onClick={() => setSelectedRole('OPERATOR')}><OperatorIcon className="role-icon"/>Người vận hành</button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {mode === 'register' && <label>Họ và tên<input required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Nguyễn Văn A" /></label>}
          <label>Email<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={mode === 'login' ? 'user@gmail.com' : 'nguyenvana@gmail.com'} /></label>
          {mode === 'register' && <label>Số điện thoại<input required autoComplete="tel" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Nhập số điện thoại của bạn" /></label>}
          <label className="password-label">Mật khẩu{mode === 'login' && <button type="button" className="text-link forgot-link" onClick={() => setStatus('Vui lòng liên hệ bộ phận hỗ trợ để đặt lại mật khẩu.')}>Quên mật khẩu?</button>}
            <span className="password-wrap"><input required minLength={6} type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === 'login' ? 'Nhập mật khẩu bảo mật' : 'Tối thiểu 6 ký tự'} /><button type="button" aria-label="Hiện hoặc ẩn mật khẩu" onClick={() => setShowPassword((show) => !show)}>◉</button></span>
          </label>
          {mode === 'register' && <label className="password-label">Xác nhận mật khẩu<span className="password-wrap"><input required minLength={6} type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Nhập lại mật khẩu" /><button type="button" aria-label="Hiện hoặc ẩn xác nhận mật khẩu" onClick={() => setShowConfirmPassword((show) => !show)}>◉</button></span></label>}
          <button className="auth-submit" disabled={busy}>{busy ? 'Đang xử lý…' : mode === 'login' ? 'Đăng nhập →' : 'Đăng ký tài khoản →'}</button>
        </form>

        <button type="button" className="sso-submit" onClick={() => void handleSSO()} disabled={busy}><StudentIcon className="sso-icon"/>{mode === 'login' ? 'Đăng nhập' : 'Đăng ký'} bằng Email ĐHQG-HCM</button>
        <p className="auth-toggle">{mode === 'login' ? 'Chưa có tài khoản?' : 'Đã có tài khoản?'} <button type="button" onClick={() => changeMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Đăng ký ngay' : 'Đăng nhập'}</button></p>
        {status && <p className={`auth-status ${statusKind === 'success' ? 'success-status' : ''}`} role={statusKind === 'error' ? 'alert' : 'status'}>{status}</p>}
      </section>
      </div>
    </main>
  );
};

function authErrorMessage(error: unknown): string {
  const message = (error as Error)?.message ?? '';
  return message === 'Failed to fetch' || message === 'NetworkError when attempting to fetch resource.' || message === 'API request failed' ? '' : message;
}
