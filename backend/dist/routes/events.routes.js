"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.eventsRouter = void 0;
const express_1 = require("express");
const realtime_1 = require("../utils/realtime");
exports.eventsRouter = (0, express_1.Router)();
exports.eventsRouter.get('/events', (req, res) => {
    (0, realtime_1.registerSseClient)(req, res);
});
