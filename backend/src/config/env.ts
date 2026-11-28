import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

if (!process.env.VERCEL) {
  const baseDir =
    typeof import.meta !== 'undefined' && import.meta.url
      ? path.dirname(fileURLToPath(import.meta.url))
      : process.cwd();
  dotenv.config({ path: path.resolve(baseDir, '../../../.env') });
  dotenv.config({ path: path.resolve(baseDir, '../../.env') });
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'grand-horizon-dev-jwt-secret-change-in-production',
  encryptionKey:
    process.env.ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  demoLoginEnabled:
    process.env.DEMO_LOGIN_ENABLED === 'true' ||
    (process.env.NODE_ENV !== 'production' && process.env.DEMO_LOGIN_ENABLED !== 'false'),
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  databaseUrl: process.env.DATABASE_URL || '',
  useEmbeddedPg:
    process.env.NODE_ENV === 'test' ||
    process.env.USE_EMBEDDED_PG === 'true' ||
    (!process.env.DATABASE_URL && process.env.NODE_ENV !== 'production'),
  emailProvider: process.env.EMAIL_PROVIDER || 'console',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  emailFrom: process.env.EMAIL_FROM || 'Grand Horizon Hotel <concierge@grandhorizonhotel.com>',
  paymentProvider: process.env.PAYMENT_PROVIDER || 'mock_sandbox',
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  smsEnabled: process.env.SMS_ENABLED === 'true',
  whatsappEnabled: process.env.WHATSAPP_ENABLED === 'true',
};
