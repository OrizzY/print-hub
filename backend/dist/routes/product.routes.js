"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.productRouter = void 0;
const express_1 = require("express");
const enums_1 = require("../constants/enums");
const product_controller_1 = require("../controllers/product.controller");
const auth_1 = require("../middlewares/auth");
const asyncHandler_1 = require("../utils/asyncHandler");
exports.productRouter = (0, express_1.Router)();
// Endpoint Publik
exports.productRouter.get('/categories', (0, asyncHandler_1.asyncHandler)(product_controller_1.listCategories));
exports.productRouter.get('/products', (0, asyncHandler_1.asyncHandler)(product_controller_1.listPublicProducts));
// Endpoint CRUD Produk Khusus Merchant
exports.productRouter.get('/merchant/products', auth_1.authenticate, (0, auth_1.authorize)(enums_1.UserRole.merchant), (0, asyncHandler_1.asyncHandler)(product_controller_1.listOwnMerchantProducts));
exports.productRouter.post('/merchant/products', auth_1.authenticate, (0, auth_1.authorize)(enums_1.UserRole.merchant), (0, asyncHandler_1.asyncHandler)(product_controller_1.createMerchantProduct));
exports.productRouter.put('/merchant/products/:id', auth_1.authenticate, (0, auth_1.authorize)(enums_1.UserRole.merchant), (0, asyncHandler_1.asyncHandler)(product_controller_1.updateMerchantProduct));
exports.productRouter.delete('/merchant/products/:id', auth_1.authenticate, (0, auth_1.authorize)(enums_1.UserRole.merchant), (0, asyncHandler_1.asyncHandler)(product_controller_1.deleteMerchantProduct));
