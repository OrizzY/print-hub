import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { resetDatabase } from './helpers/db';

describe('Auth & RBAC API', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('dapat mendaftarkan akun customer baru dan login', async () => {
    const registerRes = await request(app).post('/api/register').send({
      name: 'Andi Wijaya',
      email: 'andi@student.ac.id',
      password: 'password123',
      phone: '081234567890',
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.data.token).toBeTruthy();
    expect(registerRes.body.data.user.role).toBe('customer');

    const loginRes = await request(app).post('/api/login').send({
      email: 'andi@student.ac.id',
      password: 'password123',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.token).toBeTruthy();
  });

  it('menolak registrasi dengan email duplikat (409)', async () => {
    await request(app).post('/api/register').send({
      name: 'User 1',
      email: 'sama@student.ac.id',
      password: 'password123',
    });

    const dupRes = await request(app).post('/api/register').send({
      name: 'User 2',
      email: 'sama@student.ac.id',
      password: 'password123',
    });

    expect(dupRes.status).toBe(409);
  });

  it('mewajibkan rekening saat registrasi merchant dan menyimpannya dengan status awal pending', async () => {
    const missingBankRes = await request(app).post('/api/register').send({
      name: 'Pemilik Toko',
      email: 'owner-nobank@toko.id',
      password: 'password123',
      phone: '081355551111',
      role: 'merchant',
      store_name: 'Print Tanpa Rekening',
      address: 'Jl. Raya Pendidikan No. 7',
    });
    expect(missingBankRes.status).toBe(422);

    const res = await request(app).post('/api/register').send({
      name: 'Pemilik Toko',
      email: 'owner@toko.id',
      password: 'password123',
      phone: '081355551111',
      role: 'merchant',
      store_name: 'Print Mantap',
      address: 'Jl. Raya Pendidikan No. 7',
      operating_hours: '08.00-20.00',
      bank_name: 'BCA',
      bank_account_number: '1122334455',
      bank_account_name: 'Pemilik Print Mantap',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('merchant');
    expect(res.body.data.merchant.status).toBe('pending');
    expect(res.body.data.merchant.bankName).toBe('BCA');
    expect(res.body.data.merchant.bankAccountNumber).toBe('1122334455');
  });

  it('mencabut token setelah logout sehingga GET /api/me ditolak (401)', async () => {
    const reg = await request(app).post('/api/register').send({
      name: 'Siti',
      email: 'siti@student.ac.id',
      password: 'password123',
    });
    const token = reg.body.data.token as string;

    const meBefore = await request(app)
      .get('/api/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meBefore.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const meAfter = await request(app)
      .get('/api/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meAfter.status).toBe(401);
  });

  it('menolak akses endpoint merchant oleh customer (403 RBAC)', async () => {
    const reg = await request(app).post('/api/register').send({
      name: 'Budi',
      email: 'budi@student.ac.id',
      password: 'password123',
    });
    const customerToken = reg.body.data.token as string;

    const res = await request(app)
      .post('/api/merchant/products')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        category_id: 1,
        name: 'Print Ilegal',
        price: 500,
      });

    expect(res.status).toBe(403);
  });
});
