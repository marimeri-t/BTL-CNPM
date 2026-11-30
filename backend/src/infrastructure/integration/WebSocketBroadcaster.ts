import { WebSocket, WebSocketServer } from 'ws';

export interface WsEvent {
  type: string;
  payload: unknown;
  timestamp: string;
}

export class WebSocketBroadcaster {
  private static wss: WebSocketServer | null = null;

  static attach(wss: WebSocketServer): void {
    this.wss = wss;
  }

  static broadcast(type: string, payload: unknown): void {
    if (!this.wss) return;
    const message: WsEvent = {
      type,
      payload,
      timestamp: new Date().toISOString(),
    };
    const serialized = JSON.stringify(message);
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  }
}
