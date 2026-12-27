import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { MerchantStatus, ProductStatus } from '../constants/enums';
import { AppError } from '../middlewares/errorHandler';
import { broadcastRealtimeEvent } from '../utils/realtime';

const createProductSchema = z.object({
  category_id: z.coerce.number().int().positive('Kategori layanan wajib dipilih'),
  name: z.string().trim().min(2, 'Nama layanan minimal 2 karakter').max(150),
  description: z.string().trim().max(1000).optional(),
  price: z.coerce.number().min(0, 'Harga tidak boleh negatif'),
  est_duration: z.string().trim().max(50).optional(),
  requires_document: z.boolean().optional().default(true),
  status: z.enum([ProductStatus.active, ProductStatus.inactive]).optional().default(ProductStatus.active),
});

const updateProductSchema = z.object({
  category_id: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  price: z.coerce.number().min(0, 'Harga tidak boleh negatif').optional(),
  est_duration: z.string().trim().max(50).nullable().optional(),
  requires_document: z.boolean().optional(),
  status: z.enum([ProductStatus.active, ProductStatus.inactive]).optional(),
});

function parsePositiveInt(raw: string, label: string): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, `${label} tidak valid.`);
  }
  return num;
}

async function getActiveMerchantProfile(userId: number) {
  const merchant = await prisma.merchant.findUnique({
    where: { userId },
  });

  if (!merchant) {
    throw new AppError(404, 'Profil toko merchant tidak ditemukan.');
  }

  if (merchant.status !== MerchantStatus.active) {
    throw new AppError(
      403,
      `Toko Anda berstatus '${merchant.status}'. Hanya merchant aktif yang dapat mengelola layanan.`
    );
  }

  return merchant;
}

export async function listCategories(_req: Request, res: Response): Promise<void> {
  const categories = await prisma.category.findMany({
    orderBy: { name: 'asc' },
  });

  res.status(200).json({
    status: 'success',
    message: 'Daftar kategori layanan berhasil dimuat.',
    data: categories,
  });
}

export async function listPublicProducts(req: Request, res: Response): Promise<void> {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const categoryId = req.query.category_id
    ? parsePositiveInt(String(req.query.category_id), 'ID kategori')
    : undefined;
  const merchantId = req.query.merchant_id
    ? parsePositiveInt(String(req.query.merchant_id), 'ID merchant')
    : undefined;

  const products = await prisma.product.findMany({
    where: {
      status: ProductStatus.active,
      merchant: { status: MerchantStatus.active },
      ...(categoryId ? { categoryId } : {}),
      ...(merchantId ? { merchantId } : {}),
    },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      merchant: {
        select: {
          id: true,
          storeName: true,
          address: true,
          isOpen: true,
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  const filtered = search
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          (p.description ?? '').toLowerCase().includes(search) ||
          p.merchant.storeName.toLowerCase().includes(search)
      )
    : products;

  res.status(200).json({
    status: 'success',
    message: 'Daftar layanan aktif berhasil dimuat.',
    data: filtered,
  });
}

export async function listOwnMerchantProducts(req: Request, res: Response): Promise<void> {
  const merchant = await prisma.merchant.findUnique({
    where: { userId: req.user!.id },
  });

  if (!merchant) {
    throw new AppError(404, 'Profil toko merchant tidak ditemukan.');
  }

  const products = await prisma.product.findMany({
    where: { merchantId: merchant.id },
    include: {
      category: { select: { id: true, name: true, slug: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.status(200).json({
    status: 'success',
    message: 'Daftar layanan toko berhasil dimuat.',
    data: products,
  });
}

export async function createMerchantProduct(req: Request, res: Response): Promise<void> {
  const merchant = await getActiveMerchantProfile(req.user!.id);
  const input = createProductSchema.parse(req.body);

  const category = await prisma.category.findUnique({
    where: { id: input.category_id },
  });
  if (!category) {
    throw new AppError(404, 'Kategori layanan tidak ditemukan.');
  }

  const product = await prisma.product.create({
    data: {
      merchantId: merchant.id,
      categoryId: input.category_id,
      name: input.name,
      description: input.description ?? null,
      price: input.price,
      estDuration: input.est_duration ?? null,
      requiresDocument: input.requires_document,
      status: input.status,
    },
    include: {
      category: { select: { id: true, name: true, slug: true } },
    },
  });

  broadcastRealtimeEvent('product_updated', { merchantId: merchant.id, productId: product.id });

  res.status(201).json({
    status: 'success',
    message: 'Layanan cetak berhasil ditambahkan.',
    data: product,
  });
}

export async function updateMerchantProduct(req: Request, res: Response): Promise<void> {
  const merchant = await getActiveMerchantProfile(req.user!.id);
  const productId = parsePositiveInt(req.params.id, 'ID layanan');
  const input = updateProductSchema.parse(req.body);

  const existing = await prisma.product.findUnique({
    where: { id: productId },
  });
  if (!existing) {
    throw new AppError(404, 'Layanan cetak tidak ditemukan.');
  }
  if (existing.merchantId !== merchant.id) {
    throw new AppError(403, 'Anda tidak diizinkan mengubah layanan milik merchant lain.');
  }

  if (input.category_id !== undefined) {
    const category = await prisma.category.findUnique({
      where: { id: input.category_id },
    });
    if (!category) {
      throw new AppError(404, 'Kategori layanan tidak ditemukan.');
    }
  }

  const updated = await prisma.product.update({
    where: { id: productId },
    data: {
      ...(input.category_id !== undefined ? { categoryId: input.category_id } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.price !== undefined ? { price: input.price } : {}),
      ...(input.est_duration !== undefined ? { estDuration: input.est_duration } : {}),
      ...(input.requires_document !== undefined
        ? { requiresDocument: input.requires_document }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    },
    include: {
      category: { select: { id: true, name: true, slug: true } },
    },
  });

  broadcastRealtimeEvent('product_updated', { merchantId: merchant.id, productId: updated.id });

  res.status(200).json({
    status: 'success',
    message: 'Layanan cetak berhasil diperbarui.',
    data: updated,
  });
}

export async function deleteMerchantProduct(req: Request, res: Response): Promise<void> {
  const merchant = await getActiveMerchantProfile(req.user!.id);
  const productId = parsePositiveInt(req.params.id, 'ID layanan');

  const existing = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      _count: { select: { orderItems: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, 'Layanan cetak tidak ditemukan.');
  }
  if (existing.merchantId !== merchant.id) {
    throw new AppError(403, 'Anda tidak diizinkan menghapus layanan milik merchant lain.');
  }

  if (existing._count.orderItems > 0) {
    const deactivated = await prisma.product.update({
      where: { id: productId },
      data: { status: ProductStatus.inactive },
    });

    broadcastRealtimeEvent('product_updated', { merchantId: merchant.id, productId });

    res.status(200).json({
      status: 'success',
      message: 'Layanan sudah memiliki riwayat pesanan, sehingga dinonaktifkan.',
      data: deactivated,
    });
    return;
  }

  await prisma.product.delete({
    where: { id: productId },
  });

  broadcastRealtimeEvent('product_updated', { merchantId: merchant.id, productId });

  res.status(200).json({
    status: 'success',
    message: 'Layanan cetak berhasil dihapus.',
  });
}
