"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSseClient = registerSseClient;
exports.broadcastRealtimeEvent = broadcastRealtimeEvent;
exports.getConnectedSseClientCount = getConnectedSseClientCount;
const clients = new Set();
function registerSseClient(req, res) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    const heartbeat = setInterval(() => {
        try {
            res.write(': ping\n\n');
        }
        catch {
            // Abaikan jika koneksi sudah tertutup
        }
    }, 25000);
    heartbeat.unref();
    const client = { res, heartbeat };
    clients.add(client);
    req.on('close', () => {
        clearInterval(heartbeat);
        clients.delete(client);
    });
}
function broadcastRealtimeEvent(type, payload = {}) {
    if (clients.size === 0)
        return;
    const data = JSON.stringify({
        type,
        ...payload,
        timestamp: Date.now(),
    });
    const frame = `event: ${type}\ndata: ${data}\n\n`;
    for (const client of clients) {
        try {
            client.res.write(frame);
        }
        catch {
            clearInterval(client.heartbeat);
            clients.delete(client);
        }
    }
}
function getConnectedSseClientCount() {
    return clients.size;
}
