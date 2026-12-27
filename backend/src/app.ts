import cors from 'cors';
import express from 'express';
import { env } from './config/env';
import { errorHandler } from './middlewares/errorHandler';
import { adminRouter } from './routes/admin.routes';
import { authRouter } from './routes/auth.routes';
import { documentRouter } from './routes/document.routes';
import { eventsRouter } from './routes/events.routes';
import { merchantRouter } from './routes/merchant.routes';
import { merchantOrderRouter } from './routes/merchantOrder.routes';
import { orderRouter } from './routes/order.routes';
import { paymentRouter } from './routes/payment.routes';
import { productRouter } from './routes/product.routes';
import { reviewRouter } from './routes/review.routes';
import { walletRouter } from './routes/wallet.routes';

export const app = express();

const allowedOrigins = env.corsOrigin
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: env.corsOrigin === '*' ? true : allowedOrigins,
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'PrintHub API berjalan normal.',
    data: {
      service: 'printhub-backend',
      timestamp: new Date().toISOString(),
    },
  });
});

app.use('/api', authRouter);
app.use('/api', eventsRouter);
app.use('/api', merchantRouter);
app.use('/api', productRouter);
app.use('/api', documentRouter);
app.use('/api', orderRouter);
app.use('/api', paymentRouter);
app.use('/api', merchantOrderRouter);
app.use('/api', reviewRouter);
app.use('/api', walletRouter);
app.use('/api', adminRouter);

app.use((_req, res) => {
  res.status(404).json({
    status: 'error',
    message: 'Endpoint tidak ditemukan.',
  });
});

app.use(errorHandler);
