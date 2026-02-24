import { Router, Request, Response } from 'express';
import { HistoryService } from '../services/history-service.js';

export function createHistoryRouter(historyService: HistoryService): Router {
  const router = Router();

  // GET /api/history?page=1&pageSize=20
  router.get('/', (req: Request, res: Response) => {
    const page = req.query.page ? Number(req.query.page) : undefined;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : undefined;
    const result = historyService.list(page, pageSize);
    res.json(result);
  });

  // GET /api/history/:id
  router.get('/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const record = historyService.getById(id);
    if (!record) {
      res.status(404).json({
        error: { type: 'NotFoundError', message: '记录不存在' },
      });
      return;
    }
    res.json(record);
  });

  // DELETE /api/history/:id
  router.delete('/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const deleted = historyService.deleteById(id);
    if (!deleted) {
      res.status(404).json({
        error: { type: 'NotFoundError', message: '记录不存在' },
      });
      return;
    }
    res.status(204).send();
  });

  return router;
}
