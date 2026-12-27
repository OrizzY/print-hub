import dotenv from 'dotenv';

dotenv.config();

export const env = {
  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'printhub-dev-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || 'printhub-webhook-secret-sandbox',
  corsOrigin: process.env.CORS_ORIGIN || '*',
};
