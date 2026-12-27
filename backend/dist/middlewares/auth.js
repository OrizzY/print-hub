"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.signAuthToken = signAuthToken;
exports.authenticate = authenticate;
exports.authorize = authorize;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const prisma_1 = require("../config/prisma");
const tokenBlacklist_1 = require("../utils/tokenBlacklist");
const errorHandler_1 = require("./errorHandler");
function signAuthToken(payload) {
    return jsonwebtoken_1.default.sign(payload, env_1.env.jwtSecret, {
        expiresIn: env_1.env.jwtExpiresIn,
    });
}
async function authenticate(req, _res, next) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            throw new errorHandler_1.AppError(401, 'Token autentikasi tidak ditemukan.');
        }
        const token = authHeader.slice(7).trim();
        if (!token || (0, tokenBlacklist_1.isTokenRevoked)(token)) {
            throw new errorHandler_1.AppError(401, 'Token tidak valid atau sudah logout.');
        }
        let decoded;
        try {
            decoded = jsonwebtoken_1.default.verify(token, env_1.env.jwtSecret);
        }
        catch {
            throw new errorHandler_1.AppError(401, 'Token tidak valid atau sudah kedaluwarsa.');
        }
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: decoded.userId },
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true,
                walletBalance: true,
                merchant: {
                    select: {
                        id: true,
                        storeName: true,
                        bankName: true,
                        bankAccountNumber: true,
                        bankAccountName: true,
                        status: true,
                        isOpen: true,
                    },
                },
            },
        });
        if (!user) {
            throw new errorHandler_1.AppError(401, 'Akun pengguna tidak ditemukan.');
        }
        req.user = {
            ...user,
            role: user.role,
        };
        req.token = token;
        next();
    }
    catch (err) {
        next(err);
    }
}
function authorize(...allowedRoles) {
    return (req, _res, next) => {
        if (!req.user) {
            next(new errorHandler_1.AppError(401, 'Silakan login terlebih dahulu.'));
            return;
        }
        if (!allowedRoles.includes(req.user.role)) {
            next(new errorHandler_1.AppError(403, 'Akses ditolak. Peran Anda tidak diizinkan untuk aksi ini.'));
            return;
        }
        next();
    };
}
