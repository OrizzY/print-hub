"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadPdfMiddleware = exports.MAX_PDF_SIZE_BYTES = exports.PRIVATE_STORAGE_DIR = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const multer_1 = __importDefault(require("multer"));
const errorHandler_1 = require("../middlewares/errorHandler");
exports.PRIVATE_STORAGE_DIR = node_path_1.default.resolve(__dirname, '../../storage/private');
exports.MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
if (!node_fs_1.default.existsSync(exports.PRIVATE_STORAGE_DIR)) {
    node_fs_1.default.mkdirSync(exports.PRIVATE_STORAGE_DIR, { recursive: true });
}
const storage = multer_1.default.diskStorage({
    destination: (_req, _file, cb) => {
        cb(null, exports.PRIVATE_STORAGE_DIR);
    },
    filename: (_req, file, cb) => {
        const ext = node_path_1.default.extname(file.originalname).toLowerCase() || '.pdf';
        cb(null, `${Date.now()}-${node_crypto_1.default.randomUUID()}${ext}`);
    },
});
exports.uploadPdfMiddleware = (0, multer_1.default)({
    storage,
    limits: {
        fileSize: exports.MAX_PDF_SIZE_BYTES,
    },
    fileFilter: (_req, file, cb) => {
        const ext = node_path_1.default.extname(file.originalname).toLowerCase();
        if (file.mimetype !== 'application/pdf' || ext !== '.pdf') {
            cb(new errorHandler_1.AppError(422, 'Format file tidak valid. Hanya file PDF (.pdf) yang diperbolehkan.'));
            return;
        }
        cb(null, true);
    },
});
