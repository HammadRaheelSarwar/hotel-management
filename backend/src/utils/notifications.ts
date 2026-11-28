import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { query, type DbExecutor } from '../db/pool.js';
import { broadcastRealtimeEvent } from './realtime.js';

export interface NotificationCreateInput {
  hotelId: string;
  userId?: string | null;
  targetRole?: string | null;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  metadata?: Record<string, unknown>;
  emailTo?: string | null;
  tx?: DbExecutor;
}

export async function sendEmailNotification(to: string, subject: string, html: string): Promise<void> {
  if (!to) return;
  if (env.emailProvider === 'smtp' && env.smtpHost && env.smtpUser) {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: { user: env.smtpUser, pass: env.smtpPass },
    });
    await transporter.sendMail({
      from: env.emailFrom,
      to,
      subject,
      html,
    });
    return;
  }

  if (env.nodeEnv !== 'test') {
    console.info(`[Email Notification -> ${to}] ${subject}`);
  }
}

export async function createNotification(input: NotificationCreateInput): Promise<void> {
  const executor = input.tx ?? { query };
  const res = await executor.query(
    `INSERT INTO notifications (hotel_id, user_id, target_role, type, title, message, link, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [
      input.hotelId,
      input.userId || null,
      input.targetRole || null,
      input.type,
      input.title,
      input.message,
      input.link || null,
      JSON.stringify(input.metadata || {}),
    ]
  );

  broadcastRealtimeEvent('notifications', 'INSERT', res.rows[0]);

  if (input.emailTo) {
    await sendEmailNotification(
      input.emailTo,
      `Grand Horizon Luxury Hotel — ${input.title}`,
      `<div style="font-family:Georgia,serif;color:#292522;padding:24px;background:#F6F2EB;border:1px solid #C4A16A">
        <h2 style="margin:0 0 12px">${input.title}</h2>
        <p style="font-family:sans-serif;line-height:1.6">${input.message}</p>
        <p style="font-size:12px;color:#8D8983;margin-top:24px">Grand Horizon Luxury Hotel • Geneva</p>
      </div>`
    );
  }
}
