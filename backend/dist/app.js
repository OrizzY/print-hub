"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.app = void 0;
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const env_1 = require("./config/env");
const errorHandler_1 = require("./middlewares/errorHandler");
const admin_routes_1 = require("./routes/admin.routes");
const auth_routes_1 = require("./routes/auth.routes");
const document_routes_1 = require("./routes/document.routes");
const events_routes_1 = require("./routes/events.routes");
const merchant_routes_1 = require("./routes/merchant.routes");
const merchantOrder_routes_1 = require("./routes/merchantOrder.routes");
const order_routes_1 = require("./routes/order.routes");
const payment_routes_1 = require("./routes/payment.routes");
const product_routes_1 = require("./routes/product.routes");
const review_routes_1 = require("./routes/review.routes");
const wallet_routes_1 = require("./routes/wallet.routes");
exports.app = (0, express_1.default)();
const allowedOrigins = env_1.env.corsOrigin
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
exports.app.use((0, cors_1.default)({
    origin: env_1.env.corsOrigin === '*' ? true : allowedOrigins,
    credentials: true,
}));
exports.app.use(express_1.default.json());
exports.app.use(express_1.default.urlencoded({ extended: true }));
exports.app.get('/api/health', (_req, res) => {
    res.status(200).json({
        status: 'success',
        message: 'PrintHub API berjalan normal.',
        data: {
            service: 'printhub-backend',
            timestamp: new Date().toISOString(),
        },
    });
});
exports.app.use('/api', auth_routes_1.authRouter);
exports.app.use('/api', events_routes_1.eventsRouter);
exports.app.use('/api', merchant_routes_1.merchantRouter);
exports.app.use('/api', product_routes_1.productRouter);
exports.app.use('/api', document_routes_1.documentRouter);
exports.app.use('/api', order_routes_1.orderRouter);
exports.app.use('/api', payment_routes_1.paymentRouter);
exports.app.use('/api', merchantOrder_routes_1.merchantOrderRouter);
exports.app.use('/api', review_routes_1.reviewRouter);
exports.app.use('/api', wallet_routes_1.walletRouter);
exports.app.use('/api', admin_routes_1.adminRouter);
exports.app.use((_req, res) => {
    res.status(404).json({
        status: 'error',
        message: 'Endpoint tidak ditemukan.',
    });
});
exports.app.use(errorHandler_1.errorHandler);
