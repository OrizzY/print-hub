"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadDocument = uploadDocument;
exports.downloadDocument = downloadDocument;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const prisma_1 = require("../config/prisma");
const upload_1 = require("../config/upload");
const enums_1 = require("../constants/enums");
const errorHandler_1 = require("../middlewares/errorHandler");
function hasPdfMagicBytes(filePath) {
    const fd = node_fs_1.default.openSync(filePath, 'r');
    try {
        const buffer = Buffer.alloc(5);
        const bytesRead = node_fs_1.default.readSync(fd, buffer, 0, 5, 0);
        return bytesRead === 5 && buffer.toString('ascii') === '%PDF-';
    }
    finally {
        node_fs_1.default.closeSync(fd);
    }
}
function safeUnlink(filePath) {
    try {
        if (node_fs_1.default.existsSync(filePath)) {
            node_fs_1.default.unlinkSync(filePath);
        }
    }
    catch {
        // Abaikan jika file sudah terhapus
    }
}
async function uploadDocument(req, res) {
    const file = req.file;
    if (!file) {
        throw new errorHandler_1.AppError(422, 'File PDF wajib diunggah pada field "file".');
    }
    if (!hasPdfMagicBytes(file.path)) {
        safeUnlink(file.path);
        throw new errorHandler_1.AppError(422, 'File korup atau bukan dokumen PDF yang valid.');
    }
    const rawPageCount = req.body?.page_count;
    const parsedPageCount = rawPageCount !== undefined ? Number(rawPageCount) : 1;
    if (!Number.isInteger(parsedPageCount) || parsedPageCount <= 0) {
        safeUnlink(file.path);
        throw new errorHandler_1.AppError(422, 'Jumlah halaman (page_count) harus berupa bilangan bulat positif.');
    }
    const relativePath = node_path_1.default.basename(file.path);
    const document = await prisma_1.prisma.document.create({
        data: {
            uploadedBy: req.user.id,
            fileName: file.originalname,
            filePath: relativePath,
            fileSize: file.size,
            pageCount: parsedPageCount,
            mimeType: 'application/pdf',
        },
    });
    res.status(201).json({
        status: 'success',
        message: 'Dokumen PDF berhasil diunggah ke private storage.',
        data: {
            id: document.id,
            file_name: document.fileName,
            file_size: document.fileSize,
            page_count: document.pageCount,
            mime_type: document.mimeType,
            created_at: document.createdAt,
        },
    });
}
async function downloadDocument(req, res) {
    const docId = Number(req.params.id);
    if (!Number.isInteger(docId) || docId <= 0) {
        throw new errorHandler_1.AppError(400, 'ID dokumen tidak valid.');
    }
    const document = await prisma_1.prisma.document.findUnique({
        where: { id: docId },
        include: {
            orderItem: {
                include: {
                    order: {
                        select: {
                            id: true,
                            userId: true,
                            merchantId: true,
                        },
                    },
                },
            },
        },
    });
    if (!document) {
        throw new errorHandler_1.AppError(404, 'Dokumen tidak ditemukan.');
    }
    const user = req.user;
    const isOwner = document.uploadedBy === user.id;
    const isOrderMerchant = user.role === enums_1.UserRole.merchant &&
        user.merchant &&
        document.orderItem?.order.merchantId === user.merchant.id;
    const isAdmin = user.role === enums_1.UserRole.admin;
    if (!isOwner && !isOrderMerchant && !isAdmin) {
        throw new errorHandler_1.AppError(403, 'Anda tidak memiliki akses untuk mengunduh dokumen ini.');
    }
    const fullPath = node_path_1.default.join(upload_1.PRIVATE_STORAGE_DIR, node_path_1.default.basename(document.filePath));
    if (!node_fs_1.default.existsSync(fullPath)) {
        throw new errorHandler_1.AppError(404, 'File fisik dokumen tidak ditemukan di storage.');
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(document.fileName)}"`);
    node_fs_1.default.createReadStream(fullPath).pipe(res);
}
