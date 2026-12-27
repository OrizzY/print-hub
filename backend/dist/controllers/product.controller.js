"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listCategories = listCategories;
exports.listPublicProducts = listPublicProducts;
exports.listOwnMerchantProducts = listOwnMerchantProducts;
exports.createMerchantProduct = createMerchantProduct;
exports.updateMerchantProduct = updateMerchantProduct;
exports.deleteMerchantProduct = deleteMerchantProduct;
const zod_1 = require("zod");
const prisma_1 = require("../config/prisma");
const enums_1 = require("../constants/enums");
const errorHandler_1 = require("../middlewares/errorHandler");
const realtime_1 = require("../utils/realtime");
const createProductSchema = zod_1.z.object({
    category_id: zod_1.z.coerce.number().int().positive('Kategori layanan wajib dipilih'),
    name: zod_1.z.string().trim().min(2, 'Nama layanan minimal 2 karakter').max(150),
    description: zod_1.z.string().trim().max(1000).optional(),
    price: zod_1.z.coerce.number().min(0, 'Harga tidak boleh negatif'),
    est_duration: zod_1.z.string().trim().max(50).optional(),
    requires_document: zod_1.z.boolean().optional().default(true),
    status: zod_1.z.enum([enums_1.ProductStatus.active, enums_1.ProductStatus.inactive]).optional().default(enums_1.ProductStatus.active),
});
const updateProductSchema = zod_1.z.object({
    category_id: zod_1.z.coerce.number().int().positive().optional(),
    name: zod_1.z.string().trim().min(2).max(150).optional(),
    description: zod_1.z.string().trim().max(1000).nullable().optional(),
    price: zod_1.z.coerce.number().min(0, 'Harga tidak boleh negatif').optional(),
    est_duration: zod_1.z.string().trim().max(50).nullable().optional(),
    requires_document: zod_1.z.boolean().optional(),
    status: zod_1.z.enum([enums_1.ProductStatus.active, enums_1.ProductStatus.inactive]).optional(),
});
function parsePositiveInt(raw, label) {
    const num = Number(raw);
    if (!Number.isInteger(num) || num <= 0) {
        throw new errorHandler_1.AppError(400, `${label} tidak valid.`);
    }
    return num;
}
async function getActiveMerchantProfile(userId) {
    const merchant = await prisma_1.prisma.merchant.findUnique({
        where: { userId },
    });
    if (!merchant) {
        throw new errorHandler_1.AppError(404, 'Profil toko merchant tidak ditemukan.');
    }
    if (merchant.status !== enums_1.MerchantStatus.active) {
        throw new errorHandler_1.AppError(403, `Toko Anda berstatus '${merchant.status}'. Hanya merchant aktif yang dapat mengelola layanan.`);
    }
    return merchant;
}
async function listCategories(_req, res) {
    const categories = await prisma_1.prisma.category.findMany({
        orderBy: { name: 'asc' },
    });
    res.status(200).json({
        status: 'success',
        message: 'Daftar kategori layanan berhasil dimuat.',
        data: categories,
    });
}
async function listPublicProducts(req, res) {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const categoryId = req.query.category_id
        ? parsePositiveInt(String(req.query.category_id), 'ID kategori')
        : undefined;
    const merchantId = req.query.merchant_id
        ? parsePositiveInt(String(req.query.merchant_id), 'ID merchant')
        : undefined;
    const products = await prisma_1.prisma.product.findMany({
        where: {
            status: enums_1.ProductStatus.active,
            merchant: { status: enums_1.MerchantStatus.active },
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
        ? products.filter((p) => p.name.toLowerCase().includes(search) ||
            (p.description ?? '').toLowerCase().includes(search) ||
            p.merchant.storeName.toLowerCase().includes(search))
        : products;
    res.status(200).json({
        status: 'success',
        message: 'Daftar layanan aktif berhasil dimuat.',
        data: filtered,
    });
}
async function listOwnMerchantProducts(req, res) {
    const merchant = await prisma_1.prisma.merchant.findUnique({
        where: { userId: req.user.id },
    });
    if (!merchant) {
        throw new errorHandler_1.AppError(404, 'Profil toko merchant tidak ditemukan.');
    }
    const products = await prisma_1.prisma.product.findMany({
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
async function createMerchantProduct(req, res) {
    const merchant = await getActiveMerchantProfile(req.user.id);
    const input = createProductSchema.parse(req.body);
    const category = await prisma_1.prisma.category.findUnique({
        where: { id: input.category_id },
    });
    if (!category) {
        throw new errorHandler_1.AppError(404, 'Kategori layanan tidak ditemukan.');
    }
    const product = await prisma_1.prisma.product.create({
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
    (0, realtime_1.broadcastRealtimeEvent)('product_updated', { merchantId: merchant.id, productId: product.id });
    res.status(201).json({
        status: 'success',
        message: 'Layanan cetak berhasil ditambahkan.',
        data: product,
    });
}
async function updateMerchantProduct(req, res) {
    const merchant = await getActiveMerchantProfile(req.user.id);
    const productId = parsePositiveInt(req.params.id, 'ID layanan');
    const input = updateProductSchema.parse(req.body);
    const existing = await prisma_1.prisma.product.findUnique({
        where: { id: productId },
    });
    if (!existing) {
        throw new errorHandler_1.AppError(404, 'Layanan cetak tidak ditemukan.');
    }
    if (existing.merchantId !== merchant.id) {
        throw new errorHandler_1.AppError(403, 'Anda tidak diizinkan mengubah layanan milik merchant lain.');
    }
    if (input.category_id !== undefined) {
        const category = await prisma_1.prisma.category.findUnique({
            where: { id: input.category_id },
        });
        if (!category) {
            throw new errorHandler_1.AppError(404, 'Kategori layanan tidak ditemukan.');
        }
    }
    const updated = await prisma_1.prisma.product.update({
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
    (0, realtime_1.broadcastRealtimeEvent)('product_updated', { merchantId: merchant.id, productId: updated.id });
    res.status(200).json({
        status: 'success',
        message: 'Layanan cetak berhasil diperbarui.',
        data: updated,
    });
}
async function deleteMerchantProduct(req, res) {
    const merchant = await getActiveMerchantProfile(req.user.id);
    const productId = parsePositiveInt(req.params.id, 'ID layanan');
    const existing = await prisma_1.prisma.product.findUnique({
        where: { id: productId },
        include: {
            _count: { select: { orderItems: true } },
        },
    });
    if (!existing) {
        throw new errorHandler_1.AppError(404, 'Layanan cetak tidak ditemukan.');
    }
    if (existing.merchantId !== merchant.id) {
        throw new errorHandler_1.AppError(403, 'Anda tidak diizinkan menghapus layanan milik merchant lain.');
    }
    if (existing._count.orderItems > 0) {
        const deactivated = await prisma_1.prisma.product.update({
            where: { id: productId },
            data: { status: enums_1.ProductStatus.inactive },
        });
        (0, realtime_1.broadcastRealtimeEvent)('product_updated', { merchantId: merchant.id, productId });
        res.status(200).json({
            status: 'success',
            message: 'Layanan sudah memiliki riwayat pesanan, sehingga dinonaktifkan.',
            data: deactivated,
        });
        return;
    }
    await prisma_1.prisma.product.delete({
        where: { id: productId },
    });
    (0, realtime_1.broadcastRealtimeEvent)('product_updated', { merchantId: merchant.id, productId });
    res.status(200).json({
        status: 'success',
        message: 'Layanan cetak berhasil dihapus.',
    });
}
