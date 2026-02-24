import { Router, Request, Response } from 'express';
import { AnalyzeService } from '../services/analyze-service.js';
import { EmptyInputError, ParseError, InsufficientDataError } from '../../src/errors.js';
import { getAvailableProviders, getDefaultModelId } from '../services/ai-provider.js';

export function createAnalyzeRouter(analyzeService: AnalyzeService): Router {
  const router = Router();

  /** 获取可用模型列表 */
  router.get('/models', (_req: Request, res: Response) => {
    const providers = getAvailableProviders();
    const defaultId = getDefaultModelId();
    const models = Array.from(providers.entries()).map(([id, config]) => ({
      id,
      name: config.name,
      isDefault: id === defaultId,
    }));
    res.json({ models, defaultModel: defaultId });
  });

  router.post('/', async (req: Request, res: Response) => {
    const { text, contactId, model } = req.body;

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      res.status(400).json({
        error: { type: 'ValidationError', message: '请提供聊天记录文本' },
      });
      return;
    }

    const parsedContactId = contactId != null ? Number(contactId) : undefined;

    try {
      const result = await analyzeService.analyze(text.trim(), parsedContactId, model);
      res.json(result);
    } catch (err) {
      if (err instanceof EmptyInputError)
        return res.status(400).json({ error: { type: 'EmptyInputError', message: err.message } });
      if (err instanceof ParseError)
        return res.status(400).json({ error: { type: 'ParseError', message: err.message } });
      if (err instanceof InsufficientDataError)
        return res.status(400).json({ error: { type: 'InsufficientDataError', message: err.message } });

      console.error('分析失败:', err);
      res.status(500).json({
        error: { type: 'InternalError', message: '分析服务暂时不可用，请稍后重试' },
      });
    }
  });

  return router;
}
