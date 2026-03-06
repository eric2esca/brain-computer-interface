import { WebSocketServer, WebSocket } from 'ws';
import type { ServerMessage } from './types.js';

export class RealtimeServer {
  private wss: WebSocketServer;

  constructor(port: number) {
    this.wss = new WebSocketServer({ port });

    this.wss.on('connection', (socket) => {
      console.log('[ws] client connected');
      socket.send(
        JSON.stringify({
          type: 'status',
          status: 'connected',
          message: 'WebSocket connected',
        } satisfies ServerMessage),
      );

      socket.on('close', () => {
        console.log('[ws] client disconnected');
      });
    });

    console.log(`[ws] listening on ws://localhost:${port}`);
  }

  broadcast(message: ServerMessage) {
    const payload = JSON.stringify(message);

    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }
}
