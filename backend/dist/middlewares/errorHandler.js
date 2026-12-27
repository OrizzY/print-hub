"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppError = void 0;
exports.errorHandler = errorHandler;
const multer_1 = __importDefault(require("multer"));
const zod_1 = require("zod");
class AppError extends Error {
    statusCode;
    errors;
    constructor(statusCode, message, errors) {
        super(message);
        this.statusCode = statusCode;
        this.errors = errors;
        Object.setPrototypeOf(this, AppError.prototype);
    }
}
exports.AppError = AppError;
function errorHandler(err, _req, res, _next) {
    if (err instanceof AppError) {
        res.status(err.statusCode).json({
            status: 'error',
            message: err.message,
            ...(err.errors ? { errors: err.errors } : {}),
        });
        return;
    }
    if (err instanceof multer_1.default.MulterError) {
        const message = err.code === 'LIMIT_FILE_SIZE'
            ? 'Ukuran file melebihi batas maksimum (20 MB).'
            : `Gagal mengunggah file: ${err.message}`;
        res.status(422).json({
            status: 'error',
            message,
        });
        return;
    }
    if (err instanceof zod_1.ZodError) {
        const fieldErrors = {};
        for (const issue of err.issues) {
            const key = issue.path.join('.') || 'body';
            if (!fieldErrors[key]) {
                fieldErrors[key] = [];
            }
            fieldErrors[key].push(issue.message);
        }
        res.status(422).json({
            status: 'error',
            message: 'Validasi data gagal.',
            errors: fieldErrors,
        });
        return;
    }
    const prismaErr = err;
    if (prismaErr?.code === 'P2002') {
        res.status(409).json({
            status: 'error',
            message: 'Data duplikat sudah terdaftar.',
        });
        return;
    }
    if (prismaErr?.code === 'P2025') {
        res.status(404).json({
            status: 'error',
            message: 'Data tidak ditemukan.',
        });
        return;
    }
    console.error('[Unhandled Error]', err);
    res.status(500).json({
        status: 'error',
        message: 'Terjadi kesalahan pada server.',
    });
}
