import { useEffect, useState } from 'react';

export interface WsMessage {
  type: string;
  payload: unknown;
  timestamp: string;
}

export function useWebSocket(url = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`) {
  const [events, setEvents] = useState<WsMessage[]>([]);

  useEffect(() => {
    const ws = new WebSocket(url);
    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as WsMessage;
        setEvents((prev) => [parsed, ...prev].slice(0, 50));
      } catch {
        // Ignore malformed messages
      }
    };
    return () => ws.close();
  }, [url]);

  return { events };
}
