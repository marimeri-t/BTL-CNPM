import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiEnvelope } from '../../shared/types';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';

type ManagedAccount = { userId: string; fullName: string; email: string; phoneNumber: string; role: 'STUDENT' | 'OPERATOR'; status: 'ACTIVE' | 'BLOCKED' | 'INACTIVE' };
type StatusFilter = 'ALL' | 'ACTIVE' | 'BLOCKED';

export const UserManagementView: React.FC = () => {
  const { token } = useAuth();
  const [accounts, setAccounts] = useState<ManagedAccount[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAccounts = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const response = await apiRequest<ApiEnvelope<ManagedAccount[]>>('/auth/users', {}, token);
      setAccounts(response.data ?? []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void loadAccounts(); }, [loadAccounts]);

  const filteredAccounts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return accounts.filter((account) => {
      const matchesQuery = !normalizedQuery || [account.fullName, account.email, account.phoneNumber].some((value) => value.toLowerCase().includes(normalizedQuery));
      const matchesStatus = statusFilter === 'ALL' || account.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [accounts, query, statusFilter]);

  const updateStatus = async (account: ManagedAccount) => {
    const shouldBlock = account.status !== 'BLOCKED';
    const nextStatus = shouldBlock ? 'BLOCKED' : 'ACTIVE';
    setPendingId(account.userId);
    setError('');
    setNotice('');
    try {
      const response = await apiRequest<ApiEnvelope<ManagedAccount>>(`/auth/users/${encodeURIComponent(account.userId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      }, token);
      if (response.data) setAccounts((current) => current.map((item) => item.userId === account.userId ? response.data! : item));
      setNotice(response.message ?? '');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPendingId(null);
    }
  };

  const blockedCount = accounts.filter((account) => account.status === 'BLOCKED').length;
  const activeCount = accounts.filter((account) => account.status === 'ACTIVE').length;

  return <section className="account-management">
    <header className="account-management-heading">
      <div><h1>{'Qu\u1ea3n l\u00fd t\u00e0i kho\u1ea3n'}</h1><p>{'Xem tr\u1ea1ng th\u00e1i v\u00e0 kh\u00f3a ho\u1eb7c m\u1edf kh\u00f3a t\u00e0i kho\u1ea3n sinh vi\u00ean.'}</p></div>
      <button className="outline-button" onClick={() => void loadAccounts()} disabled={loading}>{loading ? '\u0110ang t\u1ea3i\u2026' : 'L\u00e0m m\u1edbi'}</button>
    </header>

    <div className="account-summary">
      <article><span>{'T\u1ed5ng t\u00e0i kho\u1ea3n'}</span><strong>{accounts.length}</strong></article>
      <article><span>{'\u0110ang ho\u1ea1t \u0111\u1ed9ng'}</span><strong>{activeCount}</strong></article>
      <article><span>{'\u0110ang b\u1ecb kh\u00f3a'}</span><strong>{blockedCount}</strong></article>
    </div>

    <div className="account-list-card">
      <div className="account-toolbar">
        <input aria-label={'T\u00ecm theo t\u00ean, email ho\u1eb7c s\u1ed1 đi\u1ec7n tho\u1ea1i'} placeholder={'T\u00ecm t\u00ean, email, s\u1ed1 đi\u1ec7n tho\u1ea1i'} value={query} onChange={(event) => setQuery(event.target.value)} />
        <select aria-label={'L\u1ecdc tr\u1ea1ng th\u00e1i'} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}>
          <option value="ALL">{'T\u1ea5t c\u1ea3 tr\u1ea1ng th\u00e1i'}</option><option value="ACTIVE">{'\u0110ang ho\u1ea1t \u0111\u1ed9ng'}</option><option value="BLOCKED">{'\u0110ang b\u1ecb kh\u00f3a'}</option>
        </select>
      </div>
      {error && <p className="account-message account-error" role="alert">{error}</p>}
      {notice && <p className="account-message account-success" role="status">{notice}</p>}
      {loading ? <p className="account-empty">{'\u0110ang t\u1ea3i danh s\u00e1ch t\u00e0i kho\u1ea3n\u2026'}</p> : filteredAccounts.length === 0 ? <p className="account-empty">{'Kh\u00f4ng t\u00ecm th\u1ea5y t\u00e0i kho\u1ea3n ph\u00f9 h\u1ee3p.'}</p> : <div className="account-table-scroll"><table className="account-table">
        <thead><tr><th>{'Ng\u01b0\u1eddi d\u00f9ng'}</th><th>Email</th><th>{'S\u1ed1 \u0111i\u1ec7n tho\u1ea1i'}</th><th>{'Vai tr\u00f2'}</th><th>{'Tr\u1ea1ng th\u00e1i'}</th><th>{'Thao t\u00e1c'}</th></tr></thead>
        <tbody>{filteredAccounts.map((account) => <tr key={account.userId}>
          <td><strong>{account.fullName}</strong><small>{account.userId}</small></td><td>{account.email}</td><td>{account.phoneNumber}</td>
          <td>{account.role === 'OPERATOR' ? 'Ng\u01b0\u1eddi v\u1eadn h\u00e0nh' : 'Sinh vi\u00ean'}</td>
          <td><span className={`account-status ${account.status.toLowerCase()}`}>{account.status === 'BLOCKED' ? 'B\u1ecb kh\u00f3a' : account.status === 'ACTIVE' ? 'Ho\u1ea1t đ\u1ed9ng' : 'Ng\u1eebng ho\u1ea1t đ\u1ed9ng'}</span></td>
          <td>{account.role === 'STUDENT' ? <button className={`account-action ${account.status === 'BLOCKED' ? 'unblock' : 'block'}`} disabled={pendingId === account.userId} onClick={() => void updateStatus(account)}>{pendingId === account.userId ? '\u0110ang c\u1eadp nh\u1eadt\u2026' : account.status === 'BLOCKED' ? 'M\u1edf kh\u00f3a' : 'Kh\u00f3a t\u00e0i kho\u1ea3n'}</button> : <span className="account-protected">{'T\u00e0i kho\u1ea3n qu\u1ea3n tr\u1ecb'}</span>}</td>
        </tr>)}</tbody>
      </table></div>}
    </div>
  </section>;
};
