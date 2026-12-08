import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';

interface IncidentTicketItem {
  ticketId: string;
  deviceId: string;
  deviceType: 'VEHICLE' | 'CHARGING_PORT' | 'PARKING_SLOT';
  details: string;
  status: 'NEW' | 'IN_PROGRESS' | 'RESOLVED';
  assignedStaffId?: string | null;
  createdAt: string;
}

interface OperatorVehicleItem {
  vehicleId: string;
  name: string;
  licensePlate: string;
  batteryLevel: number;
  status: string;
  hubId: string | null;
  hubName: string;
  slotId: string | null;
}

interface DispatchOrderItem {
  orderId: string;
  sourceHubId: string;
  targetHubId: string;
  vehicleIds: string[];
  status: string;
  createdAt: string;
}

const HUB_OPTIONS = [
  { id: 'HUB_KTX_A', label: 'Hub KTX Khu A' },
  { id: 'HUB_KTX_B', label: 'Hub KTX Khu B' },
  { id: 'HUB_BK', label: 'Hub ĐH Bách Khoa' },
  { id: 'HUB_METRO', label: 'Hub Ga Metro' },
];

export const DispatchIncidentView: React.FC<{ mode?: 'dispatch' | 'incidents' }> = ({
  mode = 'incidents',
}) => {
  const { token } = useAuth();

  // Dispatch / Vehicle Relocation State (Module 6)
  const [vehicles, setVehicles] = useState<OperatorVehicleItem[]>([]);
  const [orders, setOrders] = useState<DispatchOrderItem[]>([]);
  const [moveVehicleId, setMoveVehicleId] = useState('VEH_001');
  const [targetHubId, setTargetHubId] = useState('HUB_KTX_B');
  const [dispatchMessage, setDispatchMessage] = useState('');
  const [dispatchError, setDispatchError] = useState('');

  // Incident Management State (Module 6)
  const [incidents, setIncidents] = useState<IncidentTicketItem[]>([]);
  const [deviceId, setDeviceId] = useState('VEH_001');
  const [deviceType, setDeviceType] = useState<'VEHICLE' | 'CHARGING_PORT'>('VEHICLE');
  const [details, setDetails] = useState('');
  const [staffInputs, setStaffInputs] = useState<Record<string, string>>({});
  const [incidentMsg, setIncidentMsg] = useState('');
  const [incidentError, setIncidentError] = useState('');

  const loadDispatchData = async () => {
    if (!token) return;
    try {
      const [vRes, oRes] = await Promise.all([
        apiRequest<ApiEnvelope<OperatorVehicleItem[]>>('/dispatch/vehicles', {}, token),
        apiRequest<ApiEnvelope<DispatchOrderItem[]>>('/dispatch/orders', {}, token),
      ]);
      const vList = vRes.data ?? [];
      setVehicles(vList);
      if (vList.length > 0 && !vList.some((v) => v.vehicleId === moveVehicleId)) {
        setMoveVehicleId(vList[0].vehicleId);
      }
      setOrders(oRes.data ?? []);
    } catch (err) {
      setDispatchError((err as Error).message);
    }
  };

  const loadIncidents = async () => {
    if (!token) return;
    setIncidentError('');
    try {
      const res = await apiRequest<ApiEnvelope<IncidentTicketItem[]>>('/incidents', {}, token);
      setIncidents(res.data ?? []);
    } catch (err) {
      setIncidentError((err as Error).message);
    }
  };

  useEffect(() => {
    if (mode === 'dispatch') {
      void loadDispatchData();
    } else {
      void loadIncidents();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, mode]);

  const handleMoveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setDispatchError('');
    setDispatchMessage('');
    try {
      const res = await apiRequest<ApiEnvelope>(
        '/dispatch/move',
        {
          method: 'POST',
          body: JSON.stringify({ vehicleId: moveVehicleId, targetHubId }),
        },
        token,
      );
      setDispatchMessage(res.message || 'Đã điều chuyển xe thành công.');
      await loadDispatchData();
    } catch (err) {
      setDispatchError((err as Error).message);
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setIncidentError('');
    setIncidentMsg('');
    try {
      const res = await apiRequest<ApiEnvelope<IncidentTicketItem>>(
        '/incidents',
        {
          method: 'POST',
          body: JSON.stringify({
            deviceId: deviceId.trim(),
            deviceType,
            details: details.trim() || 'Thiết bị gặp sự cố kỹ thuật',
          }),
        },
        token,
      );
      if (res.data) {
        setIncidentMsg(
          `Đã tạo phiếu sự cố ${res.data.ticketId} cho ${res.data.deviceId} (chuyển sang MAINTENANCE).`,
        );
        setDetails('');
        await loadIncidents();
      }
    } catch (err) {
      setIncidentError((err as Error).message);
    }
  };

  const handleAssignIncident = async (ticketId: string) => {
    const staffId = (staffInputs[ticketId] || 'TECH-01').trim();
    setIncidentError('');
    try {
      await apiRequest<ApiEnvelope>(
        `/incidents/${encodeURIComponent(ticketId)}/assign`,
        {
          method: 'POST',
          body: JSON.stringify({ staffId }),
        },
        token,
      );
      setIncidentMsg(`Đã phân công phiếu ${ticketId} cho kỹ thuật viên ${staffId}.`);
      await loadIncidents();
    } catch (err) {
      setIncidentError((err as Error).message);
    }
  };

  if (mode === 'dispatch') {
    return (
      <div className="space-y-4">
        <section className="p-5 border rounded-xl bg-white shadow-sm space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h2 className="text-lg font-semibold">Điều chuyển phương tiện giữa các Hub (Operator)</h2>
              <p className="text-xs text-slate-500">
                Di chuyển xe thực tế trên hệ thống; cập nhật đồng bộ ngay sang Giám sát và Sinh viên.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadDispatchData()}
              className="px-3 py-1.5 border rounded hover:bg-slate-50 text-sm"
            >
              Làm mới danh sách xe
            </button>
          </div>

          <form onSubmit={handleMoveVehicle} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <label className="flex flex-col gap-1">
              Chọn xe cần điều chuyển
              <select
                className="border px-3 py-1.5 rounded"
                value={moveVehicleId}
                onChange={(e) => setMoveVehicleId(e.target.value)}
              >
                {vehicles.map((v) => (
                  <option key={v.vehicleId} value={v.vehicleId}>
                    {v.vehicleId} — {v.name} ({v.hubName}, Pin {v.batteryLevel}%, {v.status})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              Hub đích
              <select
                className="border px-3 py-1.5 rounded"
                value={targetHubId}
                onChange={(e) => setTargetHubId(e.target.value)}
              >
                {HUB_OPTIONS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-end">
              <button
                type="submit"
                className="w-full px-4 py-1.5 bg-slate-800 text-white rounded hover:bg-slate-700"
              >
                Điều chuyển xe ngay
              </button>
            </div>
          </form>

          {dispatchMessage && <p className="text-sm text-emerald-700 font-medium">{dispatchMessage}</p>}
          {dispatchError && <p className="text-sm text-red-600">{dispatchError}</p>}

          <div className="overflow-x-auto pt-2">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b text-left text-slate-600">
                  <th className="py-2 pr-3">Mã xe</th>
                  <th className="py-2 pr-3">Tên xe / Biển số</th>
                  <th className="py-2 pr-3">Hub hiện tại</th>
                  <th className="py-2 pr-3">Chỗ đỗ</th>
                  <th className="py-2 pr-3">Pin</th>
                  <th className="py-2">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.vehicleId} className="border-b">
                    <td className="py-2 pr-3 font-medium">{v.vehicleId}</td>
                    <td className="py-2 pr-3">
                      {v.name} ({v.licensePlate})
                    </td>
                    <td className="py-2 pr-3">{v.hubName}</td>
                    <td className="py-2 pr-3">{v.slotId ?? '—'}</td>
                    <td className="py-2 pr-3">{v.batteryLevel}%</td>
                    <td className="py-2">{v.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {orders.length > 0 && (
            <div className="pt-2">
              <h3 className="text-sm font-semibold mb-2">Lịch sử điều chuyển gần đây</h3>
              <ul className="space-y-1 text-xs text-slate-600">
                {orders.slice(0, 5).map((o) => (
                  <li key={o.orderId} className="p-2 bg-slate-50 border rounded">
                    [{o.status}] Xe {o.vehicleIds.join(', ')}: {o.sourceHubId} &rarr; {o.targetHubId}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <section className="p-5 border rounded-xl bg-white shadow-sm space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="text-lg font-semibold">Quản lý sự cố thiết bị (Incident Management)</h2>
        <button
          type="button"
          onClick={() => void loadIncidents()}
          className="px-3 py-1.5 border rounded hover:bg-slate-50 text-sm"
        >
          Làm mới danh sách
        </button>
      </div>

      <form onSubmit={handleCreateIncident} className="grid grid-cols-1 md:grid-cols-4 gap-2 text-sm">
        <input
          className="border px-3 py-1.5 rounded"
          placeholder="Mã thiết bị (vd VEH_001, PORT_A1)"
          value={deviceId}
          onChange={(e) => setDeviceId(e.target.value)}
          required
        />
        <select
          className="border px-3 py-1.5 rounded"
          value={deviceType}
          onChange={(e) => setDeviceType(e.target.value as 'VEHICLE' | 'CHARGING_PORT')}
        >
          <option value="VEHICLE">VEHICLE (Phương tiện)</option>
          <option value="CHARGING_PORT">CHARGING_PORT (Cổng sạc)</option>
        </select>
        <input
          className="border px-3 py-1.5 rounded"
          placeholder="Mô tả chi tiết lỗi..."
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
        <button type="submit" className="px-3 py-1.5 bg-red-600 text-white rounded">
          Báo cáo sự cố (MAINTENANCE)
        </button>
      </form>

      {incidentMsg && <p className="text-sm text-emerald-700">{incidentMsg}</p>}
      {incidentError && <p className="text-sm text-red-600">{incidentError}</p>}

      {incidents.length === 0 ? (
        <p className="text-sm text-slate-500">Chưa có phiếu sự cố nào được ghi nhận.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b text-left text-slate-600">
                <th className="py-2 pr-3">Thiết bị</th>
                <th className="py-2 pr-3">Loại</th>
                <th className="py-2 pr-3">Mô tả</th>
                <th className="py-2 pr-3">Trạng thái</th>
                <th className="py-2 pr-3">Kỹ thuật viên</th>
                <th className="py-2">Phân công</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((t) => (
                <tr key={t.ticketId} className="border-b">
                  <td className="py-2 pr-3 font-medium">{t.deviceId}</td>
                  <td className="py-2 pr-3">{t.deviceType}</td>
                  <td className="py-2 pr-3">{t.details}</td>
                  <td className="py-2 pr-3">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-medium">
                      {t.status}
                    </span>
                  </td>
                  <td className="py-2 pr-3">{t.assignedStaffId || 'Chưa gán'}</td>
                  <td className="py-2 flex items-center gap-2">
                    <input
                      className="border px-2 py-1 rounded w-28"
                      placeholder="TECH-01"
                      value={staffInputs[t.ticketId] ?? ''}
                      onChange={(e) =>
                        setStaffInputs((prev) => ({ ...prev, [t.ticketId]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => void handleAssignIncident(t.ticketId)}
                      className="px-2.5 py-1 bg-slate-800 text-white rounded text-xs"
                    >
                      Phân công
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
