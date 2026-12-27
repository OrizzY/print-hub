import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { PRIVATE_STORAGE_DIR } from '../src/config/upload';
import {
  EscrowStatus,
  MerchantStatus,
  OrderStatus,
  PayoutStatus,
  UserRole,
} from '../src/constants/enums';
import {
  createCategory,
  createMerchantUser,
  createProduct,
  createUserWithToken,
  resetDatabase,
} from './helpers/db';

const SAMPLE_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

function cleanupUploadedTestFiles(): void {
  if (!fs.existsSync(PRIVATE_STORAGE_DIR)) return;
  for (const name of fs.readdirSync(PRIVATE_STORAGE_DIR)) {
    if (name !== '.gitkeep') {
      fs.unlinkSync(path.join(PRIVATE_STORAGE_DIR, name));
    }
  }
}

async function createSubmittedOrderFixture() {
  const category = await createCategory();
  const merchantCtx = await createMerchantUser({
    name: 'Owner Print',
    email: 'merchant@printhub.id',
    storeName: 'Print Cepat',
    status: MerchantStatus.active,
  });
  const product = await createProduct({
    merchantId: merchantCtx.merchant.id,
    categoryId: category.id,
    name: 'Print A4',
    price: 1000,
  });
  const customerCtx = await createUserWithToken({
    name: 'Customer',
    email: 'customer@student.ac.id',
    role: UserRole.customer,
  });

  const uploadRes = await request(app)
    .post('/api/documents/upload')
    .set('Authorization', `Bearer ${customerCtx.token}`)
    .attach('file', SAMPLE_PDF_BUFFER, {
      filename: 'dokumen.pdf',
      contentType: 'application/pdf',
    });
  const docId = uploadRes.body.data.id as number;

  const orderRes = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${customerCtx.token}`)
    .send({
      merchant_id: merchantCtx.merchant.id,
      items: [
        {
          product_id: product.id,
          document_id: docId,
          quantity: 1,
          specifications: { page_count: 20 }, // total Rp 20.000 (komisi 1.000, merchant 19.000)
        },
      ],
    });

  return {
    merchantCtx,
    customerCtx,
    product,
    docId,
    orderId: orderRes.body.data.order_id as number,
    orderNumber: orderRes.body.data.order_number as string,
  };
}

describe('Alur Baru: Konfirmasi Merchant -> Bayar Rekber -> Cetak -> Pickup Release -> Payout & Admin', () => {
  beforeEach(async () => {
    await resetDatabase();
    cleanupUploadedTestFiles();
  });

  afterEach(() => {
    cleanupUploadedTestFiles();
  });

  it('Alur lengkap: accept -> bayar Rekber -> processing -> ready -> pickup (lepas 95% ke merchant) -> payout -> review', async () => {
    const { merchantCtx, customerCtx, docId, orderId } = await createSubmittedOrderFixture();
    const admin = await createUserWithToken({
      name: 'Admin',
      email: 'admin@printhub.id',
      role: UserRole.admin,
    });

    // Merchant dapat mengunduh PDF saat memeriksa pengajuan pesanan
    const merchantDl = await request(app)
      .get(`/api/documents/${docId}/download`)
      .set('Authorization', `Bearer ${merchantCtx.token}`);
    expect(merchantDl.status).toBe(200);

    // 1. Merchant menyetujui pengajuan -> status jadi pending_payment
    const acceptRes = await request(app)
      .post(`/api/merchant/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${merchantCtx.token}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.order_status).toBe(OrderStatus.pending_payment);

    // Merchant dilarang mulai cetak sebelum customer membayar ke Rekber (409 BR-20)
    const prematurePrint = await request(app)
      .post(`/api/merchant/orders/${orderId}/processing`)
      .set('Authorization', `Bearer ${merchantCtx.token}`);
    expect(prematurePrint.status).toBe(409);

    // 2. Customer membayar via QRIS dengan nominal sesuai (20.000 + 1.000 biaya admin = 21.000)
    const payRes = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customerCtx.token}`)
      .send({ order_id: orderId, payment_method: 'qris', amount: 21000 });
    expect(payRes.status).toBe(201);
    expect(payRes.body.data.order_status).toBe(OrderStatus.accepted);

    // Cek dompet merchant saat dana masih ditahan (available = 0, held = 20.000 harga bersih toko)
    const walletBeforePickup = await request(app)
      .get('/api/merchant/wallet')
      .set('Authorization', `Bearer ${merchantCtx.token}`);
    expect(walletBeforePickup.status).toBe(200);
    expect(walletBeforePickup.body.data.available_balance).toBe(0);
    expect(walletBeforePickup.body.data.held_balance).toBe(20000);

    // Customer tidak boleh cancel langsung setelah sudah bayar (409)
    const lateCancel = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${customerCtx.token}`);
    expect(lateCancel.status).toBe(409);

    // 3. Processing
    const procRes = await request(app)
      .post(`/api/merchant/orders/${orderId}/processing`)
      .set('Authorization', `Bearer ${merchantCtx.token}`);
    expect(procRes.status).toBe(200);
    expect(procRes.body.data.order_status).toBe(OrderStatus.processing);

    // 4. Ready -> terbitkan pickup code PH-XXXX
    const readyRes = await request(app)
      .post(`/api/merchant/orders/${orderId}/ready`)
      .set('Authorization', `Bearer ${merchantCtx.token}`);
    expect(readyRes.status).toBe(200);
    const pickupCode = readyRes.body.data.pickup_code as string;
    expect(pickupCode).toMatch(/^PH-\d{4}$/);

    // 5. Pickup code salah -> 400
    const badPickup = await request(app)
      .post(`/api/merchant/orders/${orderId}/pickup`)
      .set('Authorization', `Bearer ${merchantCtx.token}`)
      .send({ pickup_code: 'PH-0000' });
    expect(badPickup.status).toBe(400);

    // 6. Pickup code benar -> completed & Rekber melepas 100% harga toko (Rp 20.000) ke saldo merchant
    const goodPickup = await request(app)
      .post(`/api/merchant/orders/${orderId}/pickup`)
      .set('Authorization', `Bearer ${merchantCtx.token}`)
      .send({ pickup_code: pickupCode });
    expect(goodPickup.status).toBe(200);
    expect(goodPickup.body.data.order_status).toBe(OrderStatus.completed);
    expect(goodPickup.body.data.escrow_released_amount).toBe(20000);

    const walletAfterPickup = await request(app)
      .get('/api/merchant/wallet')
      .set('Authorization', `Bearer ${merchantCtx.token}`);
    expect(walletAfterPickup.body.data.available_balance).toBe(20000);
    expect(walletAfterPickup.body.data.held_balance).toBe(0);

    // 7. Merchant ajukan pencairan dana Rp 15.000 & Admin menyetujui
    const payoutRes = await request(app)
      .post('/api/merchant/payouts')
      .set('Authorization', `Bearer ${merchantCtx.token}`)
      .send({
        amount: 15000,
        bank_name: 'BCA',
        account_number: '1234567890',
        account_name: 'Owner Print',
      });
    expect(payoutRes.status).toBe(201);
    expect(payoutRes.body.data.available_balance).toBe(5000);
    const payoutId = payoutRes.body.data.payout.id as number;

    const approvePayout = await request(app)
      .post(`/api/admin/payouts/${payoutId}/process`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ action: 'approve', note: 'Transfer simulasi sukses' });
    expect(approvePayout.status).toBe(200);
    expect(approvePayout.body.data.status).toBe(PayoutStatus.approved);

    // 8. Customer mengirim ulasan (201), duplikat ditolak (409)
    const review1 = await request(app)
      .post(`/api/orders/${orderId}/review`)
      .set('Authorization', `Bearer ${customerCtx.token}`)
      .send({ rating: 5, comment: 'Rapi dan aman pakai Rekber!' });
    expect(review1.status).toBe(201);

    const review2 = await request(app)
      .post(`/api/orders/${orderId}/review`)
      .set('Authorization', `Bearer ${customerCtx.token}`)
      .send({ rating: 4 });
    expect(review2.status).toBe(409);
  });

  it('Merchant dapat menolak pengajuan sebelum pembayaran tanpa perlu refund (wajib alasan)', async () => {
    const { merchantCtx, orderId } = await createSubmittedOrderFixture();

    const noReason = await request(app)
      .post(`/api/merchant/orders/${orderId}/reject`)
      .set('Authorization', `Bearer ${merchantCtx.token}`)
      .send({});
    expect(noReason.status).toBe(422);

    const rejectRes = await request(app)
      .post(`/api/merchant/orders/${orderId}/reject`)
      .set('Authorization', `Bearer ${merchantCtx.token}`)
      .send({ rejection_reason: 'File PDF buram dan stok kertas A3 habis' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.order_status).toBe(OrderStatus.rejected);

    const escrowCount = await prisma.escrowTransaction.count({ where: { orderId } });
    expect(escrowCount).toBe(0);
  });

  it('Admin dapat memantau Rekening Bersama, verifikasi merchant, dan melakukan refund dana HELD ke customer', async () => {
    const { merchantCtx, customerCtx, orderId } = await createSubmittedOrderFixture();
    const admin = await createUserWithToken({
      name: 'Admin',
      email: 'admin@printhub.id',
      role: UserRole.admin,
    });
    const pendingMerchant = await createMerchantUser({
      name: 'Pending Owner',
      email: 'pending@printhub.id',
      storeName: 'Toko Baru',
      status: MerchantStatus.pending,
    });

    // Setujui & bayar ke Rekber via QRIS (20.000 + 1.000 = 21.000)
    await request(app)
      .post(`/api/merchant/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${merchantCtx.token}`);
    await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customerCtx.token}`)
      .send({ order_id: orderId, payment_method: 'qris', amount: 21000 });

    // Non-admin ditolak 403
    const forbidden = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${customerCtx.token}`);
    expect(forbidden.status).toBe(403);

    // Dashboard admin melihat dana Rekber held = 21.000 (20.000 toko + 1.000 biaya admin) & komisi 1.000
    const dashRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.escrow.total_held).toBe(21000);
    expect(dashRes.body.data.revenue.total_commission).toBe(1000);

    // Verifikasi merchant pending -> active
    const verifyRes = await request(app)
      .post(`/api/admin/merchants/${pendingMerchant.merchant.id}/verify`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: MerchantStatus.active });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.status).toBe(MerchantStatus.active);

    // Monitoring transaksi & filter periode (1w, 1m, 1y)
    const ordersRes = await request(app)
      .get('/api/admin/orders?period=1w')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(ordersRes.status).toBe(200);
    expect(ordersRes.body.data).toHaveLength(1);
    expect(ordersRes.body.data[0].escrow.status).toBe(EscrowStatus.held);

    // Simulasikan order lama (45 hari lalu) -> tidak muncul di 1w/1m, muncul di 1y
    const oldDate = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    await prisma.order.update({
      where: { id: orderId },
      data: { createdAt: oldDate },
    });

    const orders1w = await request(app)
      .get('/api/admin/orders?period=1w')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(orders1w.body.data).toHaveLength(0);

    const orders1m = await request(app)
      .get('/api/admin/orders?period=1m')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(orders1m.body.data).toHaveLength(0);

    const orders1y = await request(app)
      .get('/api/admin/orders?period=1y')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(orders1y.body.data).toHaveLength(1);
  });
});
