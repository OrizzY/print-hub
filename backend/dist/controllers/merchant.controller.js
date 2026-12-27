"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listPublicMerchants = listPublicMerchants;
exports.getPublicMerchantById = getPublicMerchantById;
exports.listMerchantPublicProducts = listMerchantPublicProducts;
const prisma_1 = require("../config/prisma");
const enums_1 = require("../constants/enums");
const errorHandler_1 = require("../middlewares/errorHandler");
function parsePositiveInt(raw, label) {
    const num = Number(raw);
    if (!Number.isInteger(num) || num <= 0) {
        throw new errorHandler_1.AppError(400, `${label} tidak valid.`);
    }
    return num;
}
async function listPublicMerchants(req, res) {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const isOpenParam = typeof req.query.is_open === 'string' ? req.query.is_open : undefined;
    const where = {
        status: enums_1.MerchantStatus.active,
    };
    if (isOpenParam === 'true')
        where.isOpen = true;
    if (isOpenParam === 'false')
        where.isOpen = false;
    const merchants = await prisma_1.prisma.merchant.findMany({
        where,
        include: {
            products: {
                where: { status: enums_1.ProductStatus.active },
                select: { id: true, price: true },
            },
            reviews: {
                where: { isVisible: true },
                select: { rating: true },
            },
        },
        orderBy: { storeName: 'asc' },
    });
    const filtered = search
        ? merchants.filter((m) => m.storeName.toLowerCase().includes(search) ||
            m.address.toLowerCase().includes(search))
        : merchants;
    const data = filtered.map((m) => {
        const reviewCount = m.reviews.length;
        const avgRating = reviewCount > 0
            ? Number((m.reviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount).toFixed(1))
            : 0;
        const minPrice = m.products.length > 0 ? Math.min(...m.products.map((p) => p.price)) : null;
        return {
            id: m.id,
            storeName: m.storeName,
            address: m.address,
            phone: m.phone,
            operatingHours: m.operatingHours,
            isOpen: m.isOpen,
            status: m.status,
            activeProductCount: m.products.length,
            startingPrice: minPrice,
            averageRating: avgRating,
            reviewCount,
        };
    });
    res.status(200).json({
        status: 'success',
        message: 'Daftar merchant aktif berhasil dimuat.',
        data,
    });
}
async function getPublicMerchantById(req, res) {
    const merchantId = parsePositiveInt(req.params.id, 'ID merchant');
    const merchant = await prisma_1.prisma.merchant.findFirst({
        where: {
            id: merchantId,
            status: enums_1.MerchantStatus.active,
        },
        include: {
            products: {
                where: { status: enums_1.ProductStatus.active },
                include: { category: { select: { id: true, name: true, slug: true } } },
                orderBy: { name: 'asc' },
            },
            reviews: {
                where: { isVisible: true },
                include: { user: { select: { id: true, name: true } } },
                orderBy: { createdAt: 'desc' },
                take: 10,
            },
        },
    });
    if (!merchant) {
        throw new errorHandler_1.AppError(404, 'Merchant tidak ditemukan atau belum aktif.');
    }
    const reviewCount = merchant.reviews.length;
    const averageRating = reviewCount > 0
        ? Number((merchant.reviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount).toFixed(1))
        : 0;
    res.status(200).json({
        status: 'success',
        message: 'Detail merchant berhasil dimuat.',
        data: {
            id: merchant.id,
            storeName: merchant.storeName,
            address: merchant.address,
            phone: merchant.phone,
            operatingHours: merchant.operatingHours,
            isOpen: merchant.isOpen,
            status: merchant.status,
            averageRating,
            reviewCount,
            products: merchant.products,
            reviews: merchant.reviews,
        },
    });
}
async function listMerchantPublicProducts(req, res) {
    const merchantId = parsePositiveInt(req.params.id, 'ID merchant');
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const categoryId = req.query.category_id
        ? parsePositiveInt(String(req.query.category_id), 'ID kategori')
        : undefined;
    const merchant = await prisma_1.prisma.merchant.findFirst({
        where: {
            id: merchantId,
            status: enums_1.MerchantStatus.active,
        },
        select: { id: true, storeName: true, isOpen: true },
    });
    if (!merchant) {
        throw new errorHandler_1.AppError(404, 'Merchant tidak ditemukan atau belum aktif.');
    }
    const products = await prisma_1.prisma.product.findMany({
        where: {
            merchantId: merchant.id,
            status: enums_1.ProductStatus.active,
            ...(categoryId ? { categoryId } : {}),
        },
        include: {
            category: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { name: 'asc' },
    });
    const filtered = search
        ? products.filter((p) => p.name.toLowerCase().includes(search) ||
            (p.description ?? '').toLowerCase().includes(search))
        : products;
    res.status(200).json({
        status: 'success',
        message: 'Katalog layanan merchant berhasil dimuat.',
        data: filtered,
    });
}
