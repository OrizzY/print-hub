import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { MerchantStatus, ProductStatus } from '../src/constants/enums';
import {
  createCategory,
  createMerchantUser,
  createProduct,
  resetDatabase,
} from './helpers/db';

describe('Public Merchant Catalog & Merchant Product CRUD API', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('GET /api/merchants hanya menampilkan merchant active dan mendukung filter search', async () => {
    await createMerchantUser({
      name: 'Owner 1',
      email: 'm1@printhub.id',
      storeName: 'Print Cepat Kampus',
      address: 'Jl. Pendidikan No. 1',
      status: MerchantStatus.active,
    });
    await createMerchantUser({
      name: 'Owner 2',
      email: 'm2@printhub.id',
      storeName: 'Toko Pending',
      status: MerchantStatus.pending,
    });

    const allRes = await request(app).get('/api/merchants');
    expect(allRes.status).toBe(200);
    expect(allRes.body.data).toHaveLength(1);
    expect(allRes.body.data[0].storeName).toBe('Print Cepat Kampus');

    const searchRes = await request(app).get('/api/merchants?search=kampus');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data).toHaveLength(1);

    const noMatchRes = await request(app).get('/api/merchants?search=tidakada');
    expect(noMatchRes.status).toBe(200);
    expect(noMatchRes.body.data).toHaveLength(0);
  });

  it('GET /api/merchants/:id/products dan GET /api/products hanya menampilkan layanan active dari merchant active', async () => {
    const category = await createCategory('Print Dokumen', 'print-dokumen');
    const activeMerchant = await createMerchantUser({
      name: 'Owner Aktif',
      email: 'aktif@printhub.id',
      storeName: 'Print Aktif',
      status: MerchantStatus.active,
    });
    const pendingMerchant = await createMerchantUser({
      name: 'Owner Pending',
      email: 'pending@printhub.id',
      storeName: 'Print Pending',
      status: MerchantStatus.pending,
    });

    await createProduct({
      merchantId: activeMerchant.merchant.id,
      categoryId: category.id,
      name: 'Print BW A4',
      price: 500,
      status: ProductStatus.active,
    });
    await createProduct({
      merchantId: activeMerchant.merchant.id,
      categoryId: category.id,
      name: 'Layanan Nonaktif',
      price: 900,
      status: ProductStatus.inactive,
    });
    await createProduct({
      merchantId: pendingMerchant.merchant.id,
      categoryId: category.id,
      name: 'Produk Merchant Pending',
      price: 700,
      status: ProductStatus.active,
    });

    const merchantProducts = await request(app).get(
      `/api/merchants/${activeMerchant.merchant.id}/products`
    );
    expect(merchantProducts.status).toBe(200);
    expect(merchantProducts.body.data).toHaveLength(1);
    expect(merchantProducts.body.data[0].name).toBe('Print BW A4');

    const allProducts = await request(app).get('/api/products');
    expect(allProducts.status).toBe(200);
    expect(allProducts.body.data).toHaveLength(1);
    expect(allProducts.body.data[0].name).toBe('Print BW A4');
  });

  it('Merchant aktif dapat menambah, mengubah, dan menghapus produknya sendiri', async () => {
    const category = await createCategory('Jilid', 'jilid');
    const { token } = await createMerchantUser({
      name: 'Owner 1',
      email: 'm1@printhub.id',
      storeName: 'Toko Satu',
      status: MerchantStatus.active,
    });

    const createRes = await request(app)
      .post('/api/merchant/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        category_id: category.id,
        name: 'Jilid Spiral',
        description: 'Jilid spiral kawat rapi',
        price: 12000,
        est_duration: '30 menit',
      });

    expect(createRes.status).toBe(201);
    const productId = createRes.body.data.id as number;

    const updateRes = await request(app)
      .put(`/api/merchant/products/${productId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Jilid Spiral Premium',
        price: 15000,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Jilid Spiral Premium');
    expect(updateRes.body.data.price).toBe(15000);

    const deleteRes = await request(app)
      .delete(`/api/merchant/products/${productId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(deleteRes.status).toBe(200);
  });

  it('Merchant dilarang mengubah/menghapus produk milik merchant lain (403 BR-03)', async () => {
    const category = await createCategory('Print', 'print');
    const merchant1 = await createMerchantUser({
      name: 'Owner 1',
      email: 'm1@printhub.id',
      storeName: 'Toko 1',
      status: MerchantStatus.active,
    });
    const merchant2 = await createMerchantUser({
      name: 'Owner 2',
      email: 'm2@printhub.id',
      storeName: 'Toko 2',
      status: MerchantStatus.active,
    });

    const prod1 = await createProduct({
      merchantId: merchant1.merchant.id,
      categoryId: category.id,
      name: 'Produk Toko 1',
      price: 1000,
    });

    const putRes = await request(app)
      .put(`/api/merchant/products/${prod1.id}`)
      .set('Authorization', `Bearer ${merchant2.token}`)
      .send({ price: 99999 });
    expect(putRes.status).toBe(403);

    const delRes = await request(app)
      .delete(`/api/merchant/products/${prod1.id}`)
      .set('Authorization', `Bearer ${merchant2.token}`);
    expect(delRes.status).toBe(403);
  });

  it('Merchant pending ditolak saat mencoba membuat layanan baru (403)', async () => {
    const category = await createCategory('Print', 'print');
    const pendingMerchant = await createMerchantUser({
      name: 'Owner Pending',
      email: 'pending@printhub.id',
      storeName: 'Toko Pending',
      status: MerchantStatus.pending,
    });

    const res = await request(app)
      .post('/api/merchant/products')
      .set('Authorization', `Bearer ${pendingMerchant.token}`)
      .send({
        category_id: category.id,
        name: 'Print A4',
        price: 500,
      });

    expect(res.status).toBe(403);
  });
});
