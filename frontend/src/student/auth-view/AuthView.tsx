import React, { useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope, Role } from '../../shared/types';

export const AuthView: React.FC = () => {
  const { setAuth } = useAuth();
  const [email, setEmail] = useState('student@hcmut.edu.vn');
  const [password, setPassword] = useState('123456');
  const [status, setStatus] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<ApiEnvelope<{ token: string; userId: string; role: Role }>>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (res.data) {
        setAuth(res.data.token, res.data.userId, res.data.role);
        setStatus(`Signed in as ${res.data.role}`);
      }
    } catch (err) {
      setStatus((err as Error).message);
    }
  };

  const handleSSO = async () => {
    try {
      const res = await apiRequest<ApiEnvelope<{ token: string; userId: string; role: Role }>>('/auth/sso', {
        method: 'POST',
        body: JSON.stringify({ ssoToken: 'vnu-demo-sso-token' }),
      });
      if (res.data) {
        setAuth(res.data.token, res.data.userId, res.data.role);
        setStatus('Signed in via VNU-HCM SSO');
      }
    } catch (err) {
      setStatus((err as Error).message);
    }
  };

  return (
    <section className="p-4 border rounded-lg bg-white shadow-sm">
      <h2 className="text-lg font-semibold mb-3">Account & VNU-HCM SSO</h2>
      <form onSubmit={handleLogin} className="space-y-2 max-w-sm">
        <input
          className="w-full border px-3 py-1.5 rounded"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
        />
        <input
          className="w-full border px-3 py-1.5 rounded"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
        />
        <div className="flex gap-2">
          <button type="submit" className="px-3 py-1.5 bg-blue-600 text-white rounded">
            Login
          </button>
          <button type="button" onClick={handleSSO} className="px-3 py-1.5 bg-emerald-600 text-white rounded">
            VNU-HCM SSO
          </button>
        </div>
      </form>
      {status && <p className="mt-2 text-sm text-gray-600">{status}</p>}
    </section>
  );
};
