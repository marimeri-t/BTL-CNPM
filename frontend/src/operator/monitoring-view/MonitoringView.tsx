import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../shared/apiClient';
import { useAuth } from '../../shared/AuthContext';
import { useWebSocket } from '../../shared/useWebSocket';
import type { ApiEnvelope } from '../../shared/types';
import { AlertNotificationView } from './AlertNotificationView';
import { HubDetailView } from './HubDetailView';
import { NetworkOverviewView } from './NetworkOverviewView';
import './monitoring-view.css';
import type {
  HubDetails,
  HubOverviewItem,
  MonitoringAlert,
  MonitoringTab,
} from './types';

type MonitoringRoute =
  | { page: 'overview' }
  | { page: 'detail'; hubId: string }
  | { page: 'alerts' };

function readMonitoringRoute(): MonitoringRoute {
  const segments = window.location.hash.slice(1).split('/');
  if (segments[0] !== 'monitoring') return { page: 'overview' };
  if (segments[1] === 'alerts') return { page: 'alerts' };
  if (segments[1] === 'hubs' && segments[2]) {
    try {
      const hubId = decodeURIComponent(segments[2]);
      if (hubId) return { page: 'detail', hubId };
    } catch {
      return { page: 'overview' };
    }
  }
  return { page: 'overview' };
}

function isMonitoringAlert(value: unknown): value is MonitoringAlert {
  if (!value || typeof value !== 'object') return false;
  const alert = value as Partial<MonitoringAlert>;
  return typeof alert.alertId === 'string'
    && typeof alert.hubId === 'string'
    && typeof alert.usageRate === 'number'
    && (alert.level === 'OVERLOAD' || alert.level === 'ATTENTION' || alert.level === 'NORMAL')
    && typeof alert.createdAt === 'string';
}

export const MonitoringView: React.FC = () => {
  const { token } = useAuth();
  const { events } = useWebSocket();
  const [route, setRoute] = useState<MonitoringRoute>(readMonitoringRoute);
  const [overview, setOverview] = useState<HubOverviewItem[]>([]);
  const [sortByLevel, setSortByLevel] = useState(true);
  const sortByLevelRef = useRef(true);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState('');
  const [details, setDetails] = useState<HubDetails | null>(null);
  const [activeTab, setActiveTab] = useState<MonitoringTab>('vehicles');
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState('');
  const [alerts, setAlerts] = useState<MonitoringAlert[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState('');
  const [popupAlert, setPopupAlert] = useState<MonitoringAlert | null>(null);
  const lastEventTimestamp = useRef('');

  useEffect(() => {
    const handleHashChange = () => setRoute(readMonitoringRoute());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleRefreshOverview = useCallback(async (sort: boolean) => {
    sortByLevelRef.current = sort;
    setOverviewLoading(true);
    setOverviewError('');
    try {
      const result = await apiRequest<ApiEnvelope<HubOverviewItem[]>>(
        `/monitoring/overview?sortByLevel=${sort}`,
        {},
        token,
      );
      setOverview(result.data ?? []);
      setSortByLevel(sort);
    } catch (error) {
      setOverviewError(error instanceof Error ? error.message : 'Không thể tải tổng quan Hub.');
    } finally {
      setOverviewLoading(false);
    }
  }, [token]);

  const handleFetchAlerts = useCallback(async () => {
    setAlertsLoading(true);
    setAlertsError('');
    try {
      const result = await apiRequest<ApiEnvelope<MonitoringAlert[]>>('/monitoring/alerts', {}, token);
      setAlerts(result.data ?? []);
    } catch (error) {
      setAlertsError(error instanceof Error ? error.message : 'Không thể tải danh sách cảnh báo.');
    } finally {
      setAlertsLoading(false);
    }
  }, [token]);

  const handleSelectHub = useCallback((hubId: string) => {
    window.location.hash = `#monitoring/hubs/${encodeURIComponent(hubId)}`;
  }, []);

  const handleLoadHubDetails = useCallback(async (hubId: string, tabType: MonitoringTab) => {
    setActiveTab(tabType);
    setDetailsLoading(true);
    setDetailsError('');
    try {
      const result = await apiRequest<ApiEnvelope<HubDetails>>(`/monitoring/hubs/${encodeURIComponent(hubId)}`, {}, token);
      setDetails(result.data ?? null);
    } catch (error) {
      setDetailsError(error instanceof Error ? error.message : 'Không thể tải dữ liệu chi tiết Hub.');
    } finally {
      setDetailsLoading(false);
    }
  }, [token]);

  const handleAcknowledgeAlert = useCallback(async (alert: MonitoringAlert) => {
    setAlertsError('');
    try {
      await apiRequest<ApiEnvelope>(
        `/monitoring/alerts/${encodeURIComponent(alert.alertId)}/ack`,
        { method: 'POST' },
        token,
      );
      if (popupAlert?.alertId === alert.alertId) setPopupAlert(null);
      await handleFetchAlerts();
    } catch (error) {
      setAlertsError(error instanceof Error ? error.message : 'Không thể cập nhật cảnh báo.');
    }
  }, [handleFetchAlerts, popupAlert, token]);

  useEffect(() => {
    void handleRefreshOverview(sortByLevelRef.current);
    if (route.page === 'overview' || route.page === 'alerts') void handleFetchAlerts();

    if (route.page !== 'detail') {
      setDetails(null);
      return;
    }

    setActiveTab('vehicles');
    setDetails(null);
    setDetailsError('');
    setDetailsLoading(true);
    let active = true;
    void apiRequest<ApiEnvelope<HubDetails>>(
      `/monitoring/hubs/${encodeURIComponent(route.hubId)}`,
      {},
      token,
    )
      .then((result) => {
        if (active) setDetails(result.data ?? null);
      })
      .catch((error: unknown) => {
        if (active) setDetailsError(error instanceof Error ? error.message : 'Không thể tải chi tiết Hub.');
      })
      .finally(() => {
        if (active) setDetailsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [handleFetchAlerts, handleRefreshOverview, route, token]);

  useEffect(() => {
    const event = events[0];
    if (!event || event.timestamp === lastEventTimestamp.current) return;
    lastEventTimestamp.current = event.timestamp;

    if (event.type === 'RESOURCE_UPDATED' || event.type === 'TELEMETRY_UPDATED') {
      void handleRefreshOverview(sortByLevelRef.current);
      if (route.page === 'detail') {
        void handleLoadHubDetails(route.hubId, activeTab);
      }
      return;
    }

    if (event.type !== 'OPERATOR_OVERLOAD_POPUP' && event.type !== 'OPERATOR_ALERT') return;
    void handleFetchAlerts();
    if (event.type === 'OPERATOR_OVERLOAD_POPUP' && isMonitoringAlert(event.payload)) {
      setPopupAlert(event.payload);
    }
  }, [activeTab, events, handleFetchAlerts, handleLoadHubDetails, handleRefreshOverview, route]);

  const hubNames = Object.fromEntries(overview.map((hub) => [hub.hubId, hub.name]));
  const selectedHubId = route.page === 'detail' ? route.hubId : '';
  const selectedHubName = hubNames[selectedHubId] ?? selectedHubId;

  return (
    <div className={`monitoring-root${route.page === 'overview' ? ' monitoring-root-overview' : ''}`}>
      {route.page === 'overview' && (
        <NetworkOverviewView
          hubs={overview}
          alertCount={alerts.length}
          loading={overviewLoading}
          sortByLevel={sortByLevel}
          error={overviewError}
          onRefresh={() => void handleRefreshOverview(sortByLevel)}
          onSortToggle={(sort) => void handleRefreshOverview(sort)}
          onHubSelected={handleSelectHub}
          onOpenAlertListClicked={() => {
            window.location.hash = '#monitoring/alerts';
          }}
        />
      )}
      {route.page === 'detail' && (
        <HubDetailView
          hubId={selectedHubId}
          hubName={selectedHubName}
          details={details}
          activeTab={activeTab}
          loading={detailsLoading}
          error={detailsError}
          onBack={() => {
            window.location.hash = '#monitoring/overview';
          }}
          onTabChanged={(hubId, tab) => void handleLoadHubDetails(hubId, tab)}
        />
      )}
      <AlertNotificationView
        alerts={alerts}
        hubs={overview}
        hubNames={hubNames}
        isOpen={route.page === 'alerts'}
        popupAlert={popupAlert}
        loading={alertsLoading}
        error={alertsError}
        onAcknowledgeClicked={(alert) => void handleAcknowledgeAlert(alert)}
        onDispatchClicked={() => {
          // TODO: Replace with the dedicated dispatch route when it is available.
          window.location.hash = '';
        }}
        onCloseClicked={() => setPopupAlert(null)}
        onBack={() => {
          window.location.hash = '#monitoring/overview';
        }}
      />
    </div>
  );
};
