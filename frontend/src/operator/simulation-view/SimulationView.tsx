import React, { useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { ApiEnvelope } from '../../shared/types';
import { DownloadIcon } from '../../shared/UiIcons';

type ScenarioType = 'DEMAND_SURGE' | 'HUB_FULL_PARKING' | 'CHARGING_SURGE' | 'PORT_FAILURE';
type ScenarioParameters = { hubId: string; scenarioType: ScenarioType; demandMultiplier: number; durationHours: number; failedPortCount: number; scenarioName: string };
type SimulationResult = {
  simulationId: string;
  scenarioType: ScenarioType;
  metrics: { hubId: string; peakUtilization: number; unmetDemandCount: number; unmetDemandRate: number; parkingCongestionRate: number; chargingUtilization: number; averageChargingWaitMinutes: number; estimatedWaitMinutes: number; overloadRisk: boolean; overloadedHubCount: number };
  recommendations: Array<{ recommendationId: string; actionType: string; targetHubId: string; description: string; estimatedImpact: string }>;
  heatmapSeries: Array<{ hour: number; utilization: number }>;
};
type HubOverview = { hubId: string; name: string; usageRate: number; alertLevel: string };
type HubResources = { vehicles: Array<{ status: string }>; slots: Array<{ status: string }>; ports: Array<{ status: string }> };
type HubCard = HubOverview & { vehicles: number; slots: number; ports: number };
type SavedScenario = { scenarioId: string; parameters: ScenarioParameters; result: SimulationResult };
type Stage = 'configure' | 'running' | 'results' | 'compare';
type ResultTab = 'impact' | 'recommendations';
type Comparison = { scenarioIds: string[]; bestScenarioId: string; summary: string };

const hubs = [
  ['HUB_METRO', 'Hub ga Metro', 'M'], ['HUB_KTX_A', 'KTX khu A', 'A'],
  ['HUB_BK', 'ĐH Bách Khoa', 'BK'], ['HUB_KTX_B', 'Thư viện trung tâm', 'TV'],
] as const;
const scenarioLabels: Record<ScenarioType, string> = {
  DEMAND_SURGE: 'Tăng đột biến', HUB_FULL_PARKING: 'Hub đầy chỗ đỗ', CHARGING_SURGE: 'Nhu cầu sạc tăng', PORT_FAILURE: 'Cổng sạc hỏng',
};
const scenarioTypes: ScenarioType[] = ['PORT_FAILURE', 'DEMAND_SURGE', 'HUB_FULL_PARKING', 'CHARGING_SURGE'];
const alertText: Record<string, string> = { NORMAL: 'Bình thường', ATTENTION: 'Cần chú ý', OVERLOAD: 'Quá tải' };

const formatScenario = (scenario: SavedScenario) => `${scenario.parameters.scenarioName || scenarioLabels[scenario.parameters.scenarioType]} - ${hubs.find(([id]) => id === scenario.parameters.hubId)?.[1] ?? scenario.parameters.hubId}`;

export const SimulationView: React.FC = () => {
  const { token } = useAuth();
  const [stage, setStage] = useState<Stage>('configure');
  const [resultTab, setResultTab] = useState<ResultTab>('impact');
  const [params, setParams] = useState<ScenarioParameters>({ hubId: 'HUB_METRO', scenarioType: 'PORT_FAILURE', demandMultiplier: 2.5, durationHours: 1, failedPortCount: 2, scenarioName: 'Kịch bản 1: Cổng sạc hỏng - Hub ga Metro' });
  const [hubsLive, setHubsLive] = useState<HubCard[]>([]);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>([]);
  const [selectedScenarioIds, setSelectedScenarioIds] = useState<string[]>([]);
  const [selectedRecommendations, setSelectedRecommendations] = useState<string[]>([]);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const cancelRun = useRef(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const loadNetwork = async () => {
      try {
        const overviewResponse = await apiRequest<ApiEnvelope<HubOverview[]>>('/monitoring/overview', {}, token);
        const overview = overviewResponse.data ?? [];
        const cards = await Promise.all(overview.map(async (hub) => {
          const detail = await apiRequest<ApiEnvelope<HubResources>>(`/monitoring/hubs/${hub.hubId}`, {}, token);
          const resources = detail.data;
          return { ...hub, vehicles: resources?.vehicles.length ?? 0, slots: resources?.slots.filter((slot) => slot.status === 'AVAILABLE').length ?? 0, ports: resources?.ports.filter((port) => port.status === 'AVAILABLE').length ?? 0 };
        }));
        if (!cancelled) setHubsLive(cards);
      } catch {
        if (!cancelled) setHubsLive(hubs.map(([hubId, name]) => ({ hubId, name, usageRate: 0, alertLevel: 'NORMAL', vehicles: 0, slots: 0, ports: 0 })));
      }
    };
    void loadNetwork();
    return () => { cancelled = true; };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiRequest<ApiEnvelope<SavedScenario[]>>('/simulation/saved', {}, token)
      .then((response) => { if (!cancelled) setSavedScenarios(response.data ?? []); })
      .catch((err) => { if (!cancelled) setError((err as Error).message); });
    return () => { cancelled = true; };
  }, [token]);

  const selectedHubName = hubs.find(([hubId]) => hubId === params.hubId)?.[1] ?? params.hubId;
  const resultName = params.scenarioName.trim() || `Kịch bản: ${scenarioLabels[params.scenarioType]} - ${selectedHubName}`;
  const selectedSaved = useMemo(() => savedScenarios.filter((scenario) => selectedScenarioIds.includes(scenario.scenarioId)), [savedScenarios, selectedScenarioIds]);

  const updateScenario = (scenarioType: ScenarioType) => {
    const label = scenarioLabels[scenarioType];
    setParams((current) => ({ ...current, scenarioType, scenarioName: `Kịch bản ${savedScenarios.length + 1}: ${label} - ${hubs.find(([id]) => id === current.hubId)?.[1] ?? current.hubId}` }));
  };
  const updateHub = (hubId: string) => setParams((current) => ({ ...current, hubId, scenarioName: `Kịch bản ${savedScenarios.length + 1}: ${scenarioLabels[current.scenarioType]} - ${hubs.find(([id]) => id === hubId)?.[1] ?? hubId}` }));

  const runSimulation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) { setError('Hãy đăng nhập bằng tài khoản người vận hành để mô phỏng.'); return; }
    if ((params.scenarioType === 'DEMAND_SURGE' || params.scenarioType === 'CHARGING_SURGE') && (params.demandMultiplier < 0.5 || params.demandMultiplier > 5 || !Number.isFinite(params.demandMultiplier))) { setError('Mức tác động phải từ 0,5 đến 5.'); return; }
    if (params.scenarioType === 'PORT_FAILURE' && (!Number.isInteger(params.failedPortCount) || params.failedPortCount < 1 || params.failedPortCount > 10)) { setError('Số cổng sạc hỏng phải từ 1 đến 10.'); return; }
    if (params.durationHours < 1 || params.durationHours > 24 || !Number.isInteger(params.durationHours)) { setError('Thời lượng mô phỏng phải từ 1 đến 24 giờ.'); return; }
    setError(''); setNotice(''); setComparison(null); setProgress(0); setStage('running'); setBusy(true); cancelRun.current = false;
    const startedAt = Date.now();
    const timer = window.setInterval(() => setProgress(Math.min(94, Math.round(((Date.now() - startedAt) / 2200) * 100))), 70);
    await new Promise((resolve) => window.setTimeout(resolve, 2200));
    window.clearInterval(timer);
    if (cancelRun.current) { setStage('configure'); setBusy(false); return; }
    try {
      const response = await apiRequest<ApiEnvelope<SimulationResult>>('/simulation/run', { method: 'POST', body: JSON.stringify({ ...params, scenarioName: resultName }) }, token);
      if (!response.data) throw new Error('Không nhận được kết quả mô phỏng.');
      setResult(response.data);
      setSelectedRecommendations(response.data.recommendations.map((recommendation) => recommendation.recommendationId));
      setProgress(100);
    } catch (err) {
      setError((err as Error).message);
      setStage('configure');
    } finally { setBusy(false); }
  };

  const stopSimulation = () => { cancelRun.current = true; setBusy(false); setProgress(0); setStage('configure'); };

  const exportReport = () => {
    if (!result) return;
    const percent = (value: number) => `${(value * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;
    const rows: unknown[][] = [
      ['B\u00c1O C\u00c1O K\u1ebeT QU\u1ea2 M\u00d4 PH\u1eceNG'],
      ['T\u00ean k\u1ecbch b\u1ea3n', resultName],
      ['Lo\u1ea1i k\u1ecbch b\u1ea3n', scenarioLabels[params.scenarioType]],
      ['Hub', selectedHubName],
      ['Th\u1eddi l\u01b0\u1ee3ng m\u00f4 ph\u1ecfng (gi\u1edd)', params.durationHours],
      ...(params.scenarioType === 'PORT_FAILURE'
        ? [['S\u1ed1 c\u1ed5ng s\u1ea1c h\u1ecfng', params.failedPortCount]]
        : [['H\u1ec7 s\u1ed1 nhu c\u1ea7u', params.demandMultiplier]]),
      ['M\u00e3 m\u00f4 ph\u1ecfng', result.simulationId],
      ['Th\u1eddi \u0111i\u1ec3m xu\u1ea5t', new Date().toLocaleString('vi-VN')],
      [],
      ['CH\u1ec8 S\u1ed0', 'K\u1ebeT QU\u1ea2'],
      ['S\u1ed1 Hub qu\u00e1 t\u1ea3i', result.metrics.overloadedHubCount],
      ['M\u1ee9c s\u1eed d\u1ee5ng \u0111\u1ec9nh', percent(result.metrics.peakUtilization)],
      ['Y\u00eau c\u1ea7u kh\u00f4ng \u0111\u01b0\u1ee3c ph\u1ee5c v\u1ee5', result.metrics.unmetDemandCount],
      ['T\u1ec9 l\u1ec7 y\u00eau c\u1ea7u kh\u00f4ng \u0111\u01b0\u1ee3c ph\u1ee5c v\u1ee5', percent(result.metrics.unmetDemandRate)],
      ['M\u1ee9c s\u1eed d\u1ee5ng ch\u1ed7 \u0111\u1ed7 \u0111\u1ec9nh', percent(result.metrics.parkingCongestionRate)],
      ['M\u1ee9c s\u1eed d\u1ee5ng c\u1ed5ng s\u1ea1c \u0111\u1ec9nh', percent(result.metrics.chargingUtilization)],
      ['Th\u1eddi gian ch\u1edd s\u1ea1c trung b\u00ecnh (ph\u00fat)', result.metrics.averageChargingWaitMinutes],
      ['Th\u1eddi gian ch\u1edd s\u1ea1c d\u1ef1 ki\u1ebfn (ph\u00fat)', result.metrics.estimatedWaitMinutes],
      ['Nguy c\u01a1 qu\u00e1 t\u1ea3i', result.metrics.overloadRisk ? 'C\u00f3' : 'Kh\u00f4ng'],
      [],
      ['DI\u1ec4N BI\u1ebeN THEO TH\u1edcI GIAN', 'M\u1ee9c s\u1eed d\u1ee5ng'],
      ...result.heatmapSeries.map((point) => [`${String(point.hour).padStart(2, '0')}:00`, percent(point.utilization)]),
      [],
      ['\u0110\u1ec0 XU\u1ea4T \u0110I\u1ec0U PH\u1ed0I', 'M\u00f4 t\u1ea3', 'Hub \u0111\u00edch', 'T\u00e1c \u0111\u1ed9ng d\u1ef1 ki\u1ebfn'],
      ...(result.recommendations.length
        ? result.recommendations.map((recommendation) => {
          const copy = recommendationCopy(recommendation, result.metrics);
          return [translateRecommendation(recommendation.actionType), copy.description, hubs.find(([id]) => id === recommendation.targetHubId)?.[1] ?? recommendation.targetHubId, copy.impact];
        })
        : [['Kh\u00f4ng c\u00f3 \u0111\u1ec1 xu\u1ea5t']]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvField).join(',')).join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = resultName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'mo-phong';
    link.href = url;
    link.download = `bao-cao-${safeName}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const saveScenario = async () => {
    if (!result || !token) return;
    setBusy(true); setError(''); setNotice('');
    const scenario: SavedScenario = { scenarioId: result.simulationId, parameters: { ...params, scenarioName: resultName }, result };
    try {
      await apiRequest<ApiEnvelope>('/simulation/save', { method: 'POST', body: JSON.stringify({ scenarioId: scenario.scenarioId, parameters: scenario.parameters, result }) }, token);
      setSavedScenarios((current) => current.some((item) => item.scenarioId === scenario.scenarioId) ? current : [...current, scenario]);
      setNotice('Đã lưu kịch bản mô phỏng.');
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const compareScenarios = async () => {
    if (!token || selectedScenarioIds.length < 2) return;
    setBusy(true); setError('');
    try {
      const response = await apiRequest<ApiEnvelope<Comparison>>('/simulation/compare', { method: 'POST', body: JSON.stringify({ scenarioIds: selectedScenarioIds }) }, token);
      setComparison(response.data ?? null);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const applySelectedRecommendations = async () => {
    if (!token || !result) return;
    const selected = result.recommendations.filter((recommendation) => selectedRecommendations.includes(recommendation.recommendationId));
    if (!selected.length) { setNotice('Chọn ít nhất một phương án điều phối trước khi áp dụng.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      await Promise.all(selected.map((recommendation) => apiRequest<ApiEnvelope>('/simulation/apply', { method: 'POST', body: JSON.stringify({ recommendationId: recommendation.recommendationId, actionType: recommendation.actionType }) }, token)));
      setNotice(`Đã gửi ${selected.length} phương án đã chọn đến hàng đợi điều phối.`);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const toggleCompareId = (scenarioId: string) => setSelectedScenarioIds((current) => current.includes(scenarioId) ? current.filter((id) => id !== scenarioId) : [...current, scenarioId]);
  const visibleHubs = hubsLive.length ? hubsLive : hubs.map(([hubId, name]) => ({ hubId, name, usageRate: 0, alertLevel: 'NORMAL', vehicles: 0, slots: 0, ports: 0 }));

  if (stage === 'compare') return <section className="whatif-app">
    <button className="back-to-simulation" onClick={() => { setStage('results'); setComparison(null); }}>‹　Quay lại màn hình mô phỏng</button>
    <h1>So sánh kịch bản mô phỏng</h1>
    <div className="compare-layout"><aside className="compare-picker"><div className="compare-picker-title"><strong>Kịch bản đã lưu</strong><small>Chọn tối đa 3 kịch bản</small></div>{savedScenarios.map((scenario) => <label key={scenario.scenarioId} className={`compare-choice ${selectedScenarioIds.includes(scenario.scenarioId) ? 'chosen' : ''}`}><input type="checkbox" checked={selectedScenarioIds.includes(scenario.scenarioId)} disabled={!selectedScenarioIds.includes(scenario.scenarioId) && selectedScenarioIds.length >= 3} onChange={() => toggleCompareId(scenario.scenarioId)}/><span>{formatScenario(scenario)}</span></label>)}<button className="primary-button compare-run" onClick={() => void compareScenarios()} disabled={busy || selectedScenarioIds.length < 2}>{busy ? 'Đang so sánh…' : 'So sánh'}</button></aside>
      <div className="comparison-table-wrap"><h2>So sánh kịch bản</h2>{comparison && <p className="compare-summary">{comparison.summary} Kịch bản phù hợp hơn: <b>{savedScenarios.find((scenario) => scenario.scenarioId === comparison.bestScenarioId)?.parameters.scenarioName ?? comparison.bestScenarioId}</b></p>}<table className="comparison-table"><thead><tr><th>Chỉ số</th>{selectedSaved.map((scenario, index) => <th key={scenario.scenarioId}>KỊCH BẢN {index + 1}</th>)}</tr></thead><tbody>{[
        ['Số Hub quá tải', (scenario: SavedScenario) => `${scenario.result.metrics.overloadedHubCount} Hub`],
        ['Mức sử dụng chỗ đỗ đỉnh', (scenario: SavedScenario) => `${Math.round(scenario.result.metrics.parkingCongestionRate * 100)}%`],
        ['Mức sử dụng cổng sạc đỉnh', (scenario: SavedScenario) => `${Math.round(scenario.result.metrics.chargingUtilization * 100)}%`],
        ['Mức thiếu xe dự kiến', (scenario: SavedScenario) => `${Math.round(scenario.result.metrics.unmetDemandRate * 100)}%`],
        ['Thời gian chờ sạc TB', (scenario: SavedScenario) => `${scenario.result.metrics.averageChargingWaitMinutes} phút`],
        ['Yêu cầu không được phục vụ', (scenario: SavedScenario) => `${scenario.result.metrics.unmetDemandCount} yêu cầu`],
      ].map(([label, value]) => <tr key={label as string}><td>{label as string}</td>{selectedSaved.map((scenario) => <td key={scenario.scenarioId}>{(value as (scenario: SavedScenario) => string)(scenario)}</td>)}</tr>)}</tbody></table>{selectedSaved.length < 2 && <p className="compare-empty">Chọn ít nhất hai kịch bản đã lưu để đối chiếu.</p>}</div>
    </div>{error && <p className="whatif-error">{error}</p>}
  </section>;

  if (stage === 'running') return <section className="whatif-app">
    <div className="whatif-page-title"><h1>Mô phỏng vận hành What-if</h1>{savedScenarios.length > 1 && <button className="outline-button" onClick={() => { setSelectedScenarioIds(savedScenarios.slice(0, 2).map((scenario) => scenario.scenarioId)); setStage('compare'); }}>▤　So sánh kịch bản</button>}</div>
    <div className="simulation-workspace"><aside className="scenario-config config-disabled"><ScenarioForm params={params} updateScenario={updateScenario} updateHub={updateHub} updateParams={(next) => setParams((current) => ({ ...current, ...next }))} onSubmit={runSimulation} disabled/><button className="stop-button" onClick={stopSimulation}>▢　Dừng mô phỏng</button></aside><section className="simulation-running-card"><div className="running-content"><div className="running-icon">◌</div><h2>Đang chạy mô phỏng...</h2><div className="progress-track"><i style={{ width: `${progress}%` }}/></div><div className="progress-meta"><span>{progress}%</span><small>✕　Thời gian còn lại ~ {Math.max(1, Math.ceil((100-progress)/20))} giây</small></div><div className="running-actions"><button className="stop-button" onClick={stopSimulation}>▢　Dừng mô phỏng</button><button className="primary-button" disabled={!result} onClick={() => { setStage('results'); setResultTab('impact'); }}>Xem kết quả</button></div></div></section></div>
    {error && <p className="whatif-error">{error}</p>}
  </section>;

  if (stage === 'results' && result) return <section className="whatif-app">
    <div className="results-topline"><button className="back-to-simulation" onClick={() => setStage('configure')}>‹　Quay lại màn hình mô phỏng</button><div className="result-actions"><button className="outline-button export-result" onClick={exportReport}><DownloadIcon /> Xuất báo cáo</button><button className="primary-button save-result" onClick={() => void saveScenario()} disabled={busy || savedScenarios.some((scenario) => scenario.scenarioId === result.simulationId)}>{savedScenarios.some((scenario) => scenario.scenarioId === result.simulationId) ? '✓ Đã lưu kịch bản' : '▣　Lưu kịch bản'}</button></div></div>
    <h1>{resultName}</h1><div className="result-tabs"><button className={resultTab === 'impact' ? 'active' : ''} onClick={() => setResultTab('impact')}>Tác động</button><button className={resultTab === 'recommendations' ? 'active' : ''} onClick={() => setResultTab('recommendations')}>Đề xuất điều phối</button></div>
    {resultTab === 'impact' ? <>
      <div className="impact-metrics"><MetricCard icon="⌂" label="Số Hub quá tải" value={`${result.metrics.overloadedHubCount} Hub`} tone="blue"/><MetricCard icon="◷" label="Thời gian chờ sạc TB" value={`${result.metrics.averageChargingWaitMinutes} phút`} change="+18 phút" tone="violet"/><MetricCard icon="◉" label="Yêu cầu không được phục vụ" value={`${result.metrics.unmetDemandCount}`} suffix="Yêu cầu" tone="orange"/><MetricCard icon="⌁" label="Mức thiếu xe dự kiến" value={`${Math.round(result.metrics.unmetDemandRate*100)}%`} suffix="Dự báo" tone="purple"/></div>
      <div className="impact-layout"><section className="utilization-chart"><div className="chart-title"><div><strong>Diễn biến mức sử dụng</strong><small>Hub ga Metro</small></div><div className="chart-legend"><span><i className="legend-actual"/>Mức thực tế</span><span><i className="legend-limit"/>Ngưỡng 90% (Quá tải)</span><span><i className="legend-warning"/>Ngưỡng 70% (Chú ý)</span></div></div><UtilizationChart series={result.heatmapSeries}/></section><section className="hub-overload-list"><div className="hub-list-title"><strong>Bản đồ nhiệt quá tải</strong><small>{visibleHubs.length} Trạm Hub</small></div>{visibleHubs.map((hub) => <div className={`hub-alert-row ${hub.alertLevel.toLowerCase()}`} key={hub.hubId}><i/><strong>{hub.name}</strong><span>{alertText[hub.alertLevel] ?? 'Bình thường'}</span></div>)}</section></div>
    </> : <div className="recommendation-list">{result.recommendations.length ? result.recommendations.map((recommendation) => { const copy = recommendationCopy(recommendation, result.metrics); return <label className="recommendation-row" key={recommendation.recommendationId}><input type="checkbox" checked={selectedRecommendations.includes(recommendation.recommendationId)} onChange={() => setSelectedRecommendations((current) => current.includes(recommendation.recommendationId) ? current.filter((id) => id !== recommendation.recommendationId) : [...current, recommendation.recommendationId])}/><span className="recommendation-copy"><span className={`recommendation-type ${recommendation.actionType.toLowerCase()}`}>{translateRecommendation(recommendation.actionType)}</span><strong>{copy.description}</strong><small>{copy.impact}</small></span></label>; }) : <p className="compare-empty">Không có đề xuất điều phối cho kịch bản này.</p>}<button className="primary-button apply-button" onClick={() => void applySelectedRecommendations()} disabled={busy || !result.recommendations.length}>✓　Áp dụng các phương án đã chọn</button></div>}
    {error && <p className="whatif-error">{error}</p>}{notice && <p className="whatif-notice">{notice}</p>}
  </section>;

  return <section className="whatif-app">
    <div className="whatif-page-title"><h1>Mô phỏng vận hành What-if</h1><button className="outline-button" onClick={() => { setSelectedScenarioIds(savedScenarios.slice(0, 2).map((scenario) => scenario.scenarioId)); setComparison(null); setStage('compare'); }}>▤　So sánh kịch bản</button></div>
    <div className="simulation-workspace"><aside className="scenario-config"><ScenarioForm params={params} updateScenario={updateScenario} updateHub={updateHub} updateParams={(next) => setParams((current) => ({ ...current, ...next }))} onSubmit={runSimulation} disabled={busy}/></aside><section className="network-status"><div className="network-title"><span/><strong>Trạng thái mạng lưới hiện tại</strong></div><div className="network-grid">{visibleHubs.map((hub, index) => <article className="network-card" key={hub.hubId}><div className="hub-card-heading"><span className={`hub-monogram hub-${index}`}>{hubs.find(([id]) => id === hub.hubId)?.[2] ?? 'H'}</span><strong>{hub.name}</strong></div><div className="hub-resource-line"><span>Xe khả dụng: <b>{hub.vehicles}</b></span><span>Chỗ đỗ trống: <b>{hub.slots}</b></span></div><div className="hub-resource-line"><span>Cổng sạc trống: <b>{hub.ports.toString().padStart(2,'0')}</b></span></div><div className="hub-usage"><i style={{ width: `${Math.max(12, Math.round(hub.usageRate*100))}%` }}/><i/><i/></div></article>)}</div></section></div>
    {error && <p className="whatif-error">{error}</p>}
  </section>;
};

type ScenarioFormProps = { params: ScenarioParameters; updateScenario: (type: ScenarioType) => void; updateHub: (hubId: string) => void; updateParams: (next: Partial<ScenarioParameters>) => void; onSubmit: (event: React.FormEvent) => void; disabled?: boolean };
const ScenarioForm: React.FC<ScenarioFormProps> = ({ params, updateScenario, updateHub, updateParams, onSubmit, disabled = false }) => <form className="scenario-form" onSubmit={onSubmit}>
  <div className="scenario-form-title"><span>▣</span><strong>Cấu hình kịch bản</strong></div>
  <label>Loại kịch bản<select disabled={disabled} value={params.scenarioType} onChange={(event) => updateScenario(event.target.value as ScenarioType)}>{scenarioTypes.map((type) => <option value={type} key={type}>{scenarioLabels[type]}</option>)}</select></label>
  <label>Hub<select disabled={disabled} value={params.hubId} onChange={(event) => updateHub(event.target.value)}>{hubs.map(([id, label]) => <option value={id} key={id}>{label}</option>)}</select></label>
  {params.scenarioType === 'PORT_FAILURE' ? <label>Số cổng hỏng<input disabled={disabled} type="number" min="1" max="6" value={params.failedPortCount} onChange={(event) => updateParams({ failedPortCount: Number(event.target.value) })}/><small>Từ 1 đến 6</small></label> : <label>Mức tác động<input disabled={disabled} type="number" min="0.5" max="5" step="0.1" value={params.demandMultiplier} onChange={(event) => updateParams({ demandMultiplier: Number(event.target.value) })}/><small>Hệ số nhu cầu (0,5–5)</small></label>}
  <label>Tên kịch bản<input disabled={disabled} value={params.scenarioName} onChange={(event) => updateParams({ scenarioName: event.target.value })}/></label>
  <label>Thời lượng mô phỏng<select disabled={disabled} value={params.durationHours} onChange={(event) => updateParams({ durationHours: Number(event.target.value) })}><option value={1}>1 giờ</option><option value={6}>6 giờ</option><option value={12}>12 giờ</option><option value={24}>24 giờ</option></select></label>
  <button className="primary-button simulate-button" disabled={disabled}>{disabled ? '⏳　Đang chạy mô phỏng…' : '▶　Chạy mô phỏng'}</button>
</form>;

const MetricCard: React.FC<{ icon: string; label: string; value: string; change?: string; suffix?: string; tone: string }> = ({ icon, label, value, change, suffix, tone }) => <article className="impact-metric"><div className="metric-caption"><span className={`metric-icon ${tone}`}>{icon}</span><span>{label}</span></div><strong>{value}</strong>{change ? <small className="metric-change">{change}</small> : <small className="metric-suffix">{suffix}</small>}</article>;

const UtilizationChart: React.FC<{ series: SimulationResult['heatmapSeries'] }> = ({ series }) => {
  const points = series.length ? series : [{ hour: 0, utilization: 0.45 }, { hour: 1, utilization: 0.65 }, { hour: 2, utilization: 0.82 }, { hour: 3, utilization: 0.9 }];
  const coords = points.map((point, index) => `${30 + (index / Math.max(1, points.length - 1)) * 850},${190 - point.utilization * 165}`).join(' ');
  const area = `30,190 ${coords} ${30 + (points.length > 1 ? 850 : 0)},190`;
  return <svg className="utilization-svg" viewBox="0 0 900 240" role="img" aria-label="Biểu đồ mức sử dụng tài nguyên theo thời gian">
    {[0, 0.25, 0.5, 0.7, 0.9].map((value) => <g key={value}><line x1="30" x2="880" y1={190-value*165} y2={190-value*165} stroke={value === .7 ? '#f3a34c' : value === .9 ? '#f16b6b' : '#edf0f6'} strokeDasharray={value >= .7 ? '5 5' : '0'}/><text x="0" y={194-value*165} className="axis-label">{Math.round(value*100)}%</text></g>)}
    <polygon points={area} fill="url(#load-fill)"/><defs><linearGradient id="load-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#4982ff" stopOpacity=".25"/><stop offset="100%" stopColor="#4982ff" stopOpacity=".02"/></linearGradient></defs><polyline points={coords} fill="none" stroke="#245bee" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
    {points.map((point,index)=><text key={index} x={30+(index/Math.max(1,points.length-1))*850} y="220" className="axis-label" textAnchor="middle">{`${String(point.hour).padStart(2,'0')}:00`}</text>)}
  </svg>;
};

function translateRecommendation(actionType: string): string {
  if (actionType === 'DISPATCH_VEHICLES') return 'Điều chuyển phương tiện';
  if (actionType === 'ADJUST_CHARGING_SCHEDULE') return 'Điều chỉnh lịch sạc';
  return 'Điều hướng người dùng';
}

function recommendationCopy(
  recommendation: SimulationResult['recommendations'][number],
  metrics: SimulationResult['metrics'],
): { description: string; impact: string } {
  const hubName = hubs.find(([hubId]) => hubId === recommendation.targetHubId)?.[1] ?? recommendation.targetHubId;
  const rateBefore = Math.round(metrics.unmetDemandRate * 100);
  const rateAfter = Math.round(rateBefore * 0.25);
  if (recommendation.actionType === 'DISPATCH_VEHICLES') {
    const count = recommendation.description.match(/Dispatch (\d+)/i)?.[1] ?? '2';
    return { description: `Chuyển ${count} xe từ KTX khu A sang ${hubName}`, impact: `Mức thiếu xe ${rateBefore}% → ${rateAfter}% (Giảm ${rateBefore - rateAfter}%)` };
  }
  if (recommendation.actionType === 'ADJUST_CHARGING_SCHEDULE') {
    const after = Math.round(metrics.averageChargingWaitMinutes * 0.5);
    return { description: `Ưu tiên xe pin thấp vào cổng sạc còn hoạt động tại ${hubName}`, impact: `Thời gian chờ sạc TB: ${metrics.averageChargingWaitMinutes} → ${after} phút` };
  }
  return { description: `Gợi ý Hub ĐH Bách Khoa thay cho ${hubName}`, impact: `Yêu cầu không được phục vụ: ${rateBefore}% → ${rateAfter}% (Khắc phục ${rateBefore - rateAfter}%)` };
}

function csvField(value: unknown): string {
  const text = String(value ?? '');
  const safeText = /^[\s\u0000-\u001f]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}
