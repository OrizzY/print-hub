import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    fileParallelism: false,
    globalSetup: ['./tests/helpers/globalSetup.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'file:./test.db',
      JWT_SECRET: 'printhub-test-secret-key-minimal-32-karakter',
      PAYMENT_WEBHOOK_SECRET: 'printhub-test-webhook-secret',
    },
    include: ['tests/**/*.test.ts'],
  },
});
