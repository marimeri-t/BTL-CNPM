import { useEffect, useRef, useState } from 'react';

export interface WsMessage {
  type: string;
  payload: unknown;
  timestamp: string;
}

export function useWebSocket(
  url = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`,
) {
  const [events, setEvents] = useState<WsMessage[]>([]);
  const [connected, setConnected] = useState(false);
  const reconnectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;

    const connect = () => {
      if (!active) return;
      try {
        ws = new WebSocket(url);
      } catch {
        setConnected(false);
        reconnectTimerRef.current = window.setTimeout(connect, 2000);
        return;
      }

      ws.onopen = () => {
        if (!active) return;
        setConnected(true);
      };

      ws.onmessage = (evt) => {
        if (!active) return;
        try {
          const parsed = JSON.parse(evt.data) as WsMessage;
          setEvents((prev) => [parsed, ...prev].slice(0, 50));
        } catch {
          // Ignore malformed messages
        }
      };

      ws.onerror = () => {
        if (!active) return;
        setConnected(false);
      };

      ws.onclose = () => {
        if (!active) return;
        setConnected(false);
        reconnectTimerRef.current = window.setTimeout(connect, 2000);
      };
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [url]);

  return { events, connected };
}
