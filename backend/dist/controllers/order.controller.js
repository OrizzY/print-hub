"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatOrderResponse = formatOrderResponse;
exports.createOrder = createOrder;
exports.listCustomerOrders = listCustomerOrders;
exports.getCustomerOrderById = getCustomerOrderById;
exports.cancelCustomerOrder = cancelCustomerOrder;
const zod_1 = require("zod");
const prisma_1 = require("../config/prisma");
const enums_1 = require("../constants/enums");
const errorHandler_1 = require("../middlewares/errorHandler");
const pricing_1 = require("../utils/pricing");
const realtime_1 = require("../utils/realtime");
const specificationsSchema = zod_1.z
    .object({
    paper_size: zod_1.z.string().trim().max(20).optional(),
    print_side: zod_1.z.enum(['single_sided', 'double_sided']).optional(),
    page_count: zod_1.z.coerce.number().int().positive('Jumlah halaman harus lebih dari 0').optional(),
    finishing: zod_1.z
        .string()
        .refine((val) => val in pricing_1.FINISHING_FEES, 'Jenis finishing tidak dikenali')
        .optional(),
    notes: zod_1.z.string().trim().max(500).optional(),
})
    .optional();
const createOrderSchema = zod_1.z.object({
    merchant_id: zod_1.z.coerce.number().int().positive('Merchant wajib dipilih'),
    items: zod_1.z
        .array(zod_1.z.object({
        product_id: zod_1.z.coerce.number().int().positive('Produk wajib dipilih'),
        document_id: zod_1.z.coerce.number().int().positive().optional(),
        quantity: zod_1.z.coerce.number().int().positive('Jumlah rangkap harus lebih dari 0'),
        specifications: specificationsSchema,
    }))
        .min(1, 'Pesanan minimal harus memiliki 1 layanan cetak'),
});
function parsePositiveInt(raw, label) {
    const num = Number(raw);
    if (!Number.isInteger(num) || num <= 0) {
        throw new errorHandler_1.AppError(400, `${label} tidak valid.`);
    }
    return num;
}
function formatOrderResponse(order) {
    return {
        ...order,
        items: order.items?.map((item) => ({
            ...item,
            specifications: item.specifications ? JSON.parse(item.specifications) : null,
        })),
    };
}
async function createOrder(req, res) {
    const input = createOrderSchema.parse(req.body);
    const customerId = req.user.id;
    const merchant = await prisma_1.prisma.merchant.findFirst({
        where: {
            id: input.merchant_id,
            status: enums_1.MerchantStatus.active,
        },
    });
    if (!merchant) {
        throw new errorHandler_1.AppError(404, 'Merchant tidak ditemukan atau belum aktif.');
    }
    if (!merchant.isOpen) {
        throw new errorHandler_1.AppError(409, 'Toko percetakan sedang tutup.');
    }
    const productIds = [...new Set(input.items.map((item) => item.product_id))];
    const products = await prisma_1.prisma.product.findMany({
        where: { id: { in: productIds } },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));
    const usedDocumentIds = new Set();
    const preparedItems = [];
    for (const item of input.items) {
        const product = productMap.get(item.product_id);
        if (!product) {
            throw new errorHandler_1.AppError(404, `Layanan dengan ID ${item.product_id} tidak ditemukan.`);
        }
        if (product.merchantId !== merchant.id) {
            throw new errorHandler_1.AppError(422, 'Satu pesanan hanya boleh berisi layanan dari satu merchant yang sama (BR-07).');
        }
        if (product.status !== enums_1.ProductStatus.active) {
            throw new errorHandler_1.AppError(422, `Layanan "${product.name}" sedang tidak aktif.`);
        }
        let documentId;
        let effectivePageCount = item.specifications?.page_count;
        if (product.requiresDocument && !item.document_id) {
            throw new errorHandler_1.AppError(422, `Layanan "${product.name}" mewajibkan unggahan file PDF (BR-09).`);
        }
        if (item.document_id !== undefined) {
            if (usedDocumentIds.has(item.document_id)) {
                throw new errorHandler_1.AppError(422, 'Satu dokumen hanya dapat diikat ke satu item pesanan.');
            }
            const doc = await prisma_1.prisma.document.findUnique({
                where: { id: item.document_id },
            });
            if (!doc) {
                throw new errorHandler_1.AppError(404, `Dokumen dengan ID ${item.document_id} tidak ditemukan.`);
            }
            if (doc.uploadedBy !== customerId) {
                throw new errorHandler_1.AppError(403, 'Anda tidak boleh menggunakan dokumen milik pengguna lain.');
            }
            if (doc.orderItemId !== null) {
                throw new errorHandler_1.AppError(409, 'Dokumen tersebut sudah digunakan pada pesanan lain.');
            }
            usedDocumentIds.add(doc.id);
            documentId = doc.id;
            if (!effectivePageCount) {
                effectivePageCount = doc.pageCount;
            }
        }
        const specs = item.specifications
            ? { ...item.specifications, ...(effectivePageCount ? { page_count: effectivePageCount } : {}) }
            : effectivePageCount
                ? { page_count: effectivePageCount }
                : null;
        const itemSubtotal = (0, pricing_1.calculateItemSubtotal)({
            unitPrice: product.price,
            quantity: item.quantity,
            specifications: specs,
        });
        preparedItems.push({
            productId: product.id,
            productNameSnapshot: product.name,
            priceSnapshot: product.price,
            quantity: item.quantity,
            specifications: specs ? JSON.stringify(specs) : null,
            subtotal: itemSubtotal,
            documentId,
        });
    }
    const totals = (0, pricing_1.calculateOrderTotals)(preparedItems.map((i) => i.subtotal));
    let orderNumber = (0, pricing_1.generateOrderNumber)();
    while (await prisma_1.prisma.order.findUnique({ where: { orderNumber } })) {
        orderNumber = (0, pricing_1.generateOrderNumber)();
    }
    const createdOrder = await prisma_1.prisma.$transaction(async (tx) => {
        const order = await tx.order.create({
            data: {
                userId: customerId,
                merchantId: merchant.id,
                orderNumber,
                subtotal: totals.subtotal,
                commissionRate: totals.commissionRate,
                commission: totals.commission,
                total: totals.total,
                orderStatus: enums_1.OrderStatus.awaiting_merchant,
                expiresAt: null,
            },
        });
        for (const item of preparedItems) {
            const orderItem = await tx.orderItem.create({
                data: {
                    orderId: order.id,
                    productId: item.productId,
                    productNameSnapshot: item.productNameSnapshot,
                    priceSnapshot: item.priceSnapshot,
                    quantity: item.quantity,
                    specifications: item.specifications,
                    subtotal: item.subtotal,
                },
            });
            if (item.documentId) {
                await tx.document.update({
                    where: { id: item.documentId },
                    data: { orderItemId: orderItem.id },
                });
            }
        }
        await tx.orderStatusHistory.create({
            data: {
                orderId: order.id,
                previousStatus: null,
                newStatus: enums_1.OrderStatus.awaiting_merchant,
                changedBy: customerId,
                note: 'Pesanan diajukan customer. Menunggu persetujuan merchant sebelum pembayaran.',
            },
        });
        return order;
    });
    (0, realtime_1.broadcastRealtimeEvent)('order_updated', {
        orderId: createdOrder.id,
        merchantId: createdOrder.merchantId,
    });
    res.status(201).json({
        status: 'success',
        message: 'Pesanan berhasil diajukan. Menunggu persetujuan toko sebelum Anda melakukan pembayaran.',
        data: {
            order_id: createdOrder.id,
            order_number: createdOrder.orderNumber,
            order_status: createdOrder.orderStatus,
            subtotal: createdOrder.subtotal,
            commission_rate: createdOrder.commissionRate,
            commission: createdOrder.commission,
            admin_fee: createdOrder.commission,
            total: createdOrder.total,
            expires_at: createdOrder.expiresAt,
        },
    });
}
async function listCustomerOrders(req, res) {
    const orders = await prisma_1.prisma.order.findMany({
        where: { userId: req.user.id },
        include: {
            merchant: {
                select: { id: true, storeName: true, address: true, phone: true, operatingHours: true },
            },
            items: {
                include: {
                    documents: {
                        select: { id: true, fileName: true, fileSize: true, pageCount: true, mimeType: true },
                    },
                },
            },
            payments: {
                orderBy: { createdAt: 'desc' },
            },
            escrow: true,
            review: true,
        },
        orderBy: { createdAt: 'desc' },
    });
    res.status(200).json({
        status: 'success',
        message: 'Riwayat pesanan berhasil dimuat.',
        data: orders.map(formatOrderResponse),
    });
}
async function getCustomerOrderById(req, res) {
    const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
    let order = await prisma_1.prisma.order.findUnique({
        where: { id: orderId },
        include: {
            merchant: {
                select: { id: true, storeName: true, address: true, phone: true, operatingHours: true },
            },
            items: {
                include: {
                    documents: {
                        select: { id: true, fileName: true, fileSize: true, pageCount: true, mimeType: true },
                    },
                },
            },
            payments: {
                orderBy: { createdAt: 'desc' },
            },
            escrow: true,
            statusHistory: {
                orderBy: { createdAt: 'asc' },
            },
            review: true,
        },
    });
    if (!order) {
        throw new errorHandler_1.AppError(404, 'Pesanan tidak ditemukan.');
    }
    if (order.userId !== req.user.id) {
        throw new errorHandler_1.AppError(403, 'Anda tidak diizinkan mengakses pesanan milik pengguna lain.');
    }
    // Auto-cancel jika melewati batas waktu pembayaran setelah disetujui merchant
    if (order.orderStatus === enums_1.OrderStatus.pending_payment &&
        order.expiresAt &&
        order.expiresAt.getTime() < Date.now()) {
        await prisma_1.prisma.$transaction(async (tx) => {
            await tx.order.update({
                where: { id: order.id },
                data: { orderStatus: enums_1.OrderStatus.cancelled },
            });
            await tx.payment.updateMany({
                where: {
                    orderId: order.id,
                    paymentStatus: { in: [enums_1.PaymentStatus.unpaid, enums_1.PaymentStatus.pending] },
                },
                data: { paymentStatus: enums_1.PaymentStatus.expired },
            });
            await tx.orderStatusHistory.create({
                data: {
                    orderId: order.id,
                    previousStatus: enums_1.OrderStatus.pending_payment,
                    newStatus: enums_1.OrderStatus.cancelled,
                    changedBy: null,
                    note: 'Pesanan dibatalkan otomatis karena batas waktu pembayaran berakhir.',
                },
            });
        });
        order = (await prisma_1.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                merchant: {
                    select: { id: true, storeName: true, address: true, phone: true, operatingHours: true },
                },
                items: {
                    include: {
                        documents: {
                            select: { id: true, fileName: true, fileSize: true, pageCount: true, mimeType: true },
                        },
                    },
                },
                payments: { orderBy: { createdAt: 'desc' } },
                escrow: true,
                statusHistory: { orderBy: { createdAt: 'asc' } },
                review: true,
            },
        }));
    }
    res.status(200).json({
        status: 'success',
        message: 'Detail pesanan berhasil dimuat.',
        data: formatOrderResponse(order),
    });
}
async function cancelCustomerOrder(req, res) {
    const orderId = parsePositiveInt(req.params.id, 'ID pesanan');
    const order = await prisma_1.prisma.order.findUnique({
        where: { id: orderId },
        include: { payments: true },
    });
    if (!order) {
        throw new errorHandler_1.AppError(404, 'Pesanan tidak ditemukan.');
    }
    if (order.userId !== req.user.id) {
        throw new errorHandler_1.AppError(403, 'Anda tidak diizinkan membatalkan pesanan milik pengguna lain.');
    }
    if (order.orderStatus !== enums_1.OrderStatus.awaiting_merchant &&
        order.orderStatus !== enums_1.OrderStatus.pending_payment) {
        throw new errorHandler_1.AppError(409, `Pesanan dengan status '${order.orderStatus}' sudah dibayar/diproses dan tidak dapat dibatalkan langsung.`);
    }
    const previousStatus = order.orderStatus;
    const updated = await prisma_1.prisma.$transaction(async (tx) => {
        const saved = await tx.order.update({
            where: { id: order.id },
            data: { orderStatus: enums_1.OrderStatus.cancelled },
        });
        await tx.payment.updateMany({
            where: {
                orderId: order.id,
                paymentStatus: { in: [enums_1.PaymentStatus.unpaid, enums_1.PaymentStatus.pending] },
            },
            data: { paymentStatus: enums_1.PaymentStatus.expired },
        });
        await tx.orderStatusHistory.create({
            data: {
                orderId: order.id,
                previousStatus,
                newStatus: enums_1.OrderStatus.cancelled,
                changedBy: req.user.id,
                note: 'Pesanan dibatalkan customer sebelum pembayaran dilakukan.',
            },
        });
        return saved;
    });
    (0, realtime_1.broadcastRealtimeEvent)('order_updated', {
        orderId: updated.id,
        merchantId: updated.merchantId,
    });
    res.status(200).json({
        status: 'success',
        message: 'Pesanan berhasil dibatalkan.',
        data: {
            order_id: updated.id,
            order_status: updated.orderStatus,
        },
    });
}
