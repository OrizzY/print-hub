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
  PaymentStatus,
  UserRole,
} from '../src/constants/enums';
import { computeWebhookSignature } from '../src/controllers/payment.controller';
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

describe('Documents, Pengajuan Order & Pembayaran Rekening Bersama (Escrow) API', () => {
  beforeEach(async () => {
    await resetDatabase();
    cleanupUploadedTestFiles();
  });

  afterEach(() => {
    cleanupUploadedTestFiles();
  });

  it('Upload PDF valid tersimpan privat, hanya pemilik bisa unduh, file non-PDF ditolak (422)', async () => {
    const customer1 = await createUserWithToken({
      name: 'Customer 1',
      email: 'c1@student.ac.id',
      role: UserRole.customer,
    });
    const customer2 = await createUserWithToken({
      name: 'Customer 2',
      email: 'c2@student.ac.id',
      role: UserRole.customer,
    });

    const invalidRes = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${customer1.token}`)
      .attach('file', Buffer.from('plain text bukan pdf'), {
        filename: 'catatan.txt',
        contentType: 'text/plain',
      });
    expect(invalidRes.status).toBe(422);

    const fakePdfRes = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${customer1.token}`)
      .attach('file', Buffer.from('FAKE_CONTENT'), {
        filename: 'palsu.pdf',
        contentType: 'application/pdf',
      });
    expect(fakePdfRes.status).toBe(422);

    const uploadRes = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${customer1.token}`)
      .field('page_count', '12')
      .attach('file', SAMPLE_PDF_BUFFER, {
        filename: 'skripsi.pdf',
        contentType: 'application/pdf',
      });
    expect(uploadRes.status).toBe(201);
    const docId = uploadRes.body.data.id as number;

    const ownerDl = await request(app)
      .get(`/api/documents/${docId}/download`)
      .set('Authorization', `Bearer ${customer1.token}`);
    expect(ownerDl.status).toBe(200);

    const otherDl = await request(app)
      .get(`/api/documents/${docId}/download`)
      .set('Authorization', `Bearer ${customer2.token}`);
    expect(otherDl.status).toBe(403);
  });

  it('Pengajuan order berstatus awaiting_merchant, menyimpan snapshot harga, dan menolak bayar sebelum disetujui merchant (409)', async () => {
    const category = await createCategory();
    const m1 = await createMerchantUser({
      name: 'M1',
      email: 'm1@printhub.id',
      storeName: 'Toko 1',
      status: MerchantStatus.active,
    });
    const m2 = await createMerchantUser({
      name: 'M2',
      email: 'm2@printhub.id',
      storeName: 'Toko 2',
      status: MerchantStatus.active,
    });
    const p1 = await createProduct({
      merchantId: m1.merchant.id,
      categoryId: category.id,
      name: 'Print BW A4',
      price: 500,
    });
    const p2 = await createProduct({
      merchantId: m2.merchant.id,
      categoryId: category.id,
      name: 'Print Warna',
      price: 1500,
    });
    const customer = await createUserWithToken({
      name: 'Budi',
      email: 'budi@student.ac.id',
      role: UserRole.customer,
    });

    const uploadRes = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${customer.token}`)
      .field('page_count', '20')
      .attach('file', SAMPLE_PDF_BUFFER, {
        filename: 'laporan.pdf',
        contentType: 'application/pdf',
      });
    const docId = uploadRes.body.data.id as number;

    // Lintas merchant ditolak 422
    const crossMerchantRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        merchant_id: m1.merchant.id,
        items: [{ product_id: p2.id, document_id: docId, quantity: 1 }],
      });
    expect(crossMerchantRes.status).toBe(422);

    // Ajukan pesanan valid: (500 * 20 + 10000) * 2 = 40000, komisi 5% = 2000
    const checkoutRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        merchant_id: m1.merchant.id,
        items: [
          {
            product_id: p1.id,
            document_id: docId,
            quantity: 2,
            specifications: {
              paper_size: 'A4',
              print_side: 'single_sided',
              page_count: 20,
              finishing: 'jilid_spiral',
            },
          },
        ],
      });

    expect(checkoutRes.status).toBe(201);
    expect(checkoutRes.body.data.subtotal).toBe(40000);
    expect(checkoutRes.body.data.commission).toBe(2000);
    expect(checkoutRes.body.data.admin_fee).toBe(2000);
    expect(checkoutRes.body.data.total).toBe(42000);
    expect(checkoutRes.body.data.order_status).toBe(OrderStatus.awaiting_merchant);

    // Mencoba bayar sebelum merchant menyetujui -> ditolak 409
    const earlyPay = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        order_id: checkoutRes.body.data.order_id,
        payment_method: 'qris',
        amount: 42000,
      });
    expect(earlyPay.status).toBe(409);

    // Ubah harga produk -> snapshot pada order tetap 500
    await prisma.product.update({
      where: { id: p1.id },
      data: { price: 9999 },
    });
    const detailRes = await request(app)
      .get(`/api/orders/${checkoutRes.body.data.order_id}`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(detailRes.body.data.items[0].priceSnapshot).toBe(500);
  });

  it('Pembayaran dengan metode pilihan customer (QRIS/ATM) memvalidasi nominal & menahan dana di Rekening Bersama (HELD)', async () => {
    const category = await createCategory();
    const m1 = await createMerchantUser({
      name: 'M1',
      email: 'm1@printhub.id',
      storeName: 'Toko 1',
      status: MerchantStatus.active,
    });
    const p1 = await createProduct({
      merchantId: m1.merchant.id,
      categoryId: category.id,
      name: 'Print A4',
      price: 1000,
    });
    const customer = await createUserWithToken({
      name: 'Budi',
      email: 'budi@student.ac.id',
      role: UserRole.customer,
    });

    const uploadRes = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${customer.token}`)
      .attach('file', SAMPLE_PDF_BUFFER, {
        filename: 'rekber.pdf',
        contentType: 'application/pdf',
      });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        merchant_id: m1.merchant.id,
        items: [
          {
            product_id: p1.id,
            document_id: uploadRes.body.data.id,
            quantity: 1,
            specifications: { page_count: 40 }, // subtotal 40.000 + biaya admin 2.000 = 42.000
          },
        ],
      });
    const orderId = orderRes.body.data.order_id as number;

    // Merchant menyetujui -> status menjadi pending_payment
    const acceptRes = await request(app)
      .post(`/api/merchant/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${m1.token}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.order_status).toBe(OrderStatus.pending_payment);

    // Nominal tidak sesuai tagihan ditolak 422
    const wrongAmountRes = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ order_id: orderId, payment_method: 'va_bca', amount: 30000 });
    expect(wrongAmountRes.status).toBe(422);

    // Customer bayar via metode pilihan (ATM/VA BCA) dengan nominal sesuai 42.000
    const payRes = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ order_id: orderId, payment_method: 'va_bca', amount: 42000 });
    expect(payRes.status).toBe(201);
    expect(payRes.body.data.payment_method).toBe('va_bca');
    expect(payRes.body.data.order_status).toBe(OrderStatus.accepted);
    expect(payRes.body.data.escrow_status).toBe(EscrowStatus.held);

    const escrow = await prisma.escrowTransaction.findUnique({ where: { orderId } });
    expect(escrow?.status).toBe(EscrowStatus.held);
    expect(escrow?.grossAmount).toBe(42000);
    expect(escrow?.commissionAmount).toBe(2000);
    expect(escrow?.merchantAmount).toBe(40000);
  });

  it('Payment webhook sandbox memvalidasi signature, menahan dana di Escrow (HELD), dan idempotent terhadap callback ganda', async () => {
    const category = await createCategory();
    const m1 = await createMerchantUser({
      name: 'M1',
      email: 'm1@printhub.id',
      storeName: 'Toko 1',
      status: MerchantStatus.active,
    });
    const p1 = await createProduct({
      merchantId: m1.merchant.id,
      categoryId: category.id,
      name: 'Print BW A4',
      price: 500,
    });
    const customer = await createUserWithToken({
      name: 'Budi',
      email: 'budi@student.ac.id',
      role: UserRole.customer,
    });

    const uploadRes = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${customer.token}`)
      .attach('file', SAMPLE_PDF_BUFFER, {
        filename: 'tugas.pdf',
        contentType: 'application/pdf',
      });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        merchant_id: m1.merchant.id,
        items: [
          {
            product_id: p1.id,
            document_id: uploadRes.body.data.id,
            quantity: 1,
            specifications: { page_count: 10 },
          },
        ],
      });
    const orderId = orderRes.body.data.order_id as number;
    const orderNumber = orderRes.body.data.order_number as string;

    // Merchant setujui dulu
    await request(app)
      .post(`/api/merchant/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${m1.token}`);

    const payRes = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ order_id: orderId, payment_method: 'qris' });
    expect(payRes.status).toBe(201);
    const paymentRef = payRes.body.data.payment_reference as string;
    const amount = payRes.body.data.amount as number;

    // Signature salah ditolak 401
    const badSigRes = await request(app).post('/api/payments/webhook').send({
      payment_reference: paymentRef,
      order_number: orderNumber,
      transaction_status: 'settlement',
      gross_amount: amount,
      signature_key: 'invalid-signature',
    });
    expect(badSigRes.status).toBe(401);

    // Webhook valid pertama -> status jadi accepted + escrow held
    const validSignature = computeWebhookSignature({
      paymentReference: paymentRef,
      orderNumber,
      transactionStatus: 'settlement',
      grossAmount: amount,
    });
    const webhook1 = await request(app).post('/api/payments/webhook').send({
      payment_reference: paymentRef,
      order_number: orderNumber,
      transaction_status: 'settlement',
      gross_amount: amount,
      signature_key: validSignature,
    });
    expect(webhook1.status).toBe(200);
    expect(webhook1.body.data.payment_status).toBe(PaymentStatus.paid);
    expect(webhook1.body.data.order_status).toBe(OrderStatus.accepted);
    expect(webhook1.body.data.escrow_status).toBe(EscrowStatus.held);

    // Callback ganda idempotent
    const historyBefore = await prisma.orderStatusHistory.count({ where: { orderId } });
    const webhook2 = await request(app).post('/api/payments/webhook').send({
      payment_reference: paymentRef,
      order_number: orderNumber,
      transaction_status: 'settlement',
      gross_amount: amount,
      signature_key: validSignature,
    });
    expect(webhook2.status).toBe(200);
    const historyAfter = await prisma.orderStatusHistory.count({ where: { orderId } });
    expect(historyAfter).toBe(historyBefore);
  });

  it('Customer dapat membatalkan pesanan saat awaiting_merchant sebelum membayar', async () => {
    const category = await createCategory();
    const m1 = await createMerchantUser({
      name: 'M1',
      email: 'm1@printhub.id',
      storeName: 'Toko 1',
      status: MerchantStatus.active,
    });
    const p1 = await createProduct({
      merchantId: m1.merchant.id,
      categoryId: category.id,
      name: 'Print BW A4',
      price: 500,
    });
    const customer = await createUserWithToken({
      name: 'Budi',
      email: 'budi@student.ac.id',
      role: UserRole.customer,
    });

    const uploadRes = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${customer.token}`)
      .attach('file', SAMPLE_PDF_BUFFER, {
        filename: 'cancel.pdf',
        contentType: 'application/pdf',
      });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        merchant_id: m1.merchant.id,
        items: [{ product_id: p1.id, document_id: uploadRes.body.data.id, quantity: 1 }],
      });

    const cancelRes = await request(app)
      .post(`/api/orders/${orderRes.body.data.order_id}/cancel`)
      .set('Authorization', `Bearer ${customer.token}`);

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.order_status).toBe(OrderStatus.cancelled);
  });
});
