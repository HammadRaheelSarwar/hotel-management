import { type Request } from 'express';
import { query, type DbExecutor } from '../db/pool.js';

export interface AuditPayload {
  hotelId?: string | null;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
  req?: Request;
  tx?: DbExecutor;
}

export async function recordAuditLog(payload: AuditPayload): Promise<void> {
  const executor = payload.tx ?? { query };
  const ip = payload.req?.ip || payload.req?.socket?.remoteAddress || null;
  const ua = payload.req?.headers['user-agent'] || null;

  await executor.query(
    `INSERT INTO audit_logs (
      hotel_id, user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      payload.hotelId || null,
      payload.userId || null,
      payload.action,
      payload.entityType,
      payload.entityId || null,
      payload.oldValues ? JSON.stringify(payload.oldValues) : null,
      payload.newValues ? JSON.stringify(payload.newValues) : null,
      ip,
      ua,
    ]
  );
}
