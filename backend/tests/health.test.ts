import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app';

describe('Health Check & Fallback API', () => {
  it('GET /api/health mengembalikan status 200', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.service).toBe('printhub-backend');
  });

  it('Endpoint tidak dikenal mengembalikan status 404', async () => {
    const res = await request(app).get('/api/tidak-ada');

    expect(res.status).toBe(404);
    expect(res.body.status).toBe('error');
  });
});
