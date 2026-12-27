"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_os_1 = __importDefault(require("node:os"));
const app_1 = require("./app");
const env_1 = require("./config/env");
const seedDemo_1 = require("./utils/seedDemo");
function getLanIpv4Addresses() {
    const interfaces = node_os_1.default.networkInterfaces();
    const ips = [];
    for (const entries of Object.values(interfaces)) {
        if (!entries)
            continue;
        for (const info of entries) {
            if (info.family === 'IPv4' && !info.internal) {
                ips.push(info.address);
            }
        }
    }
    return ips;
}
async function start() {
    // SQLite di hosting gratis bersifat ephemeral: seed akun demo bila DB kosong.
    try {
        await (0, seedDemo_1.seedIfEmpty)();
    }
    catch (err) {
        console.error('Auto-seed dilewati (DB belum siap?):', err);
    }
    app_1.app.listen(env_1.env.port, env_1.env.host, () => {
        console.log(`PrintHub API berjalan di:`);
        console.log(`  - Local  : http://localhost:${env_1.env.port}`);
        for (const ip of getLanIpv4Addresses()) {
            console.log(`  - Network: http://${ip}:${env_1.env.port}`);
        }
    });
}
void start();
