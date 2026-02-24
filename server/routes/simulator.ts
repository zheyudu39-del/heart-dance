import { Router, Request, Response } from 'express';
import { SimulatorService, ValidationError, SessionNotFoundError, AIServiceError } from '../services/simulator-service.js';

export function createSimulatorRouter(simulatorService: SimulatorService): Router {
  const router = Router();

  /** POST /api/simulator/start — 创建模拟会话 */
  router.post('/start', async (req: Request, res: Response) => {
    const { scenario, contactId } = req.body;
    const parsedContactId = contactId != null ? Number(contactId) : undefined;

    try {
      const result = await simulatorService.startSession(scenario, parsedContactId);
      res.json(result);
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(400).json({ error: { type: 'ValidationError', message: err.message } });
      }
      if (err instanceof AIServiceError) {
        return res.status(502).json({ error: { type: 'AIServiceError', message: err.message } });
      }
      console.error('[模拟器] 创建会话失败:', err);
      res.status(500).json({ error: { type: 'InternalError', message: '服务器内部错误' } });
    }
  });

  /** POST /api/simulator/chat — 发送模拟消息 */
  router.post('/chat', async (req: Request, res: Response) => {
    const { sessionId, message } = req.body;

    try {
      const result = await simulatorService.chat(sessionId, message);
      res.json(result);
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(400).json({ error: { type: 'ValidationError', message: err.message } });
      }
      if (err instanceof SessionNotFoundError) {
        return res.status(404).json({ error: { type: 'SessionNotFound', message: err.message } });
      }
      if (err instanceof AIServiceError) {
        return res.status(502).json({ error: { type: 'AIServiceError', message: err.message } });
      }
      console.error('[模拟器] 发送消息失败:', err);
      res.status(500).json({ error: { type: 'InternalError', message: '服务器内部错误' } });
    }
  });

  return router;
}
