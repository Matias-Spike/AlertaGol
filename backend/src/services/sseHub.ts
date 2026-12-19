import type { Response } from 'express';
import crypto from 'node:crypto';

interface SseClient {
  id: string;
  userId: string | null;
  res: Response;
}

class SseHub {
  private clients = new Map<string, SseClient>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  startHeartbeat(): void {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      const payload = `: ping ${Date.now()}\n\n`;
      for (const client of this.clients.values()) {
        try {
          client.res.write(payload);
        } catch {
          this.clients.delete(client.id);
        }
      }
    }, 25000);
    this.heartbeatTimer.unref?.();
  }

  stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  register(res: Response, userId: string | null): string {
    const id = crypto.randomUUID();
    this.clients.set(id, { id, userId, res });
    res.write(`event: connected\ndata: ${JSON.stringify({ clientId: id, authenticated: Boolean(userId) })}\n\n`);
    this.startHeartbeat();
    return id;
  }

  remove(id: string): void {
    this.clients.delete(id);
  }

  broadcast(event: string, data: unknown): void {
    const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const [id, client] of this.clients.entries()) {
      try {
        client.res.write(message);
      } catch {
        this.clients.delete(id);
      }
    }
  }

  sendToUser(userId: string, event: string, data: unknown): void {
    const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const [id, client] of this.clients.entries()) {
      if (client.userId !== userId) continue;
      try {
        client.res.write(message);
      } catch {
        this.clients.delete(id);
      }
    }
  }

  getStats(): { total: number; authenticated: number } {
    let authenticated = 0;
    for (const client of this.clients.values()) {
      if (client.userId) authenticated++;
    }
    return { total: this.clients.size, authenticated };
  }
}

export const sseHub = new SseHub();
