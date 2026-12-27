"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.revokeToken = revokeToken;
exports.isTokenRevoked = isTokenRevoked;
exports.clearRevokedTokens = clearRevokedTokens;
const revokedTokens = new Set();
function revokeToken(token) {
    revokedTokens.add(token);
}
function isTokenRevoked(token) {
    return revokedTokens.has(token);
}
function clearRevokedTokens() {
    revokedTokens.clear();
}
