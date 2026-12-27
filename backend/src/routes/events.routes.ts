import { Router } from 'express';
import { registerSseClient } from '../utils/realtime';

export const eventsRouter = Router();

eventsRouter.get('/events', (req, res) => {
  registerSseClient(req, res);
});
