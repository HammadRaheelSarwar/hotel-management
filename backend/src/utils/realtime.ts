import { type Response } from 'express';

export type RealtimeChannel =
  | 'kitchen_orders'
  | 'orders'
  | 'reservations'
  | 'rooms'
  | 'housekeeping_tasks'
  | 'room_service_requests'
  | 'notifications';

export interface RealtimeEvent {
  channel: RealtimeChannel;
  event: 'INSERT' | 'UPDATE' | 'DELETE';
  payload: unknown;
  timestamp: string;
}

const sseClients = new Set<Response>();

export function registerRealtimeClient(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`data: ${JSON.stringify({ channel: 'system', event: 'CONNECTED', timestamp: new Date().toISOString() })}\n\n`);
  sseClients.add(res);

  res.on('close', () => {
    sseClients.delete(res);
  });
}

export function broadcastRealtimeEvent(
  channel: RealtimeChannel,
  event: 'INSERT' | 'UPDATE' | 'DELETE',
  payload: unknown
): void {
  const data: RealtimeEvent = {
    channel,
    event,
    payload,
    timestamp: new Date().toISOString(),
  };
  const serialized = `data: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(serialized);
    } catch {
      sseClients.delete(client);
    }
  }
}
