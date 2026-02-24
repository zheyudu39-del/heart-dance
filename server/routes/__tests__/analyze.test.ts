import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createAnalyzeRouter } from '../analyze.js';
import { AnalyzeService } from '../../services/analyze-service.js';
import { HistoryRepository } from '../../db/history-repository.js';
import { initDatabase, type DatabaseConnection } from '../../db/database.js';

const VALID_CHAT = `[用户] 14:00 你好
[对方] 14:05 你好呀
[用户] 14:06 在干嘛
[对方] 14:08 在看书呢`;

function createApp(analyzeService: AnalyzeService) {
  const app = express();
  app.use(express.json());
  app.use('/api/analyze', createAnalyzeRouter(analyzeService));
  return app;
}

describe('POST /api/analyze', () => {
  let conn: DatabaseConnection;
  let repo: HistoryRepository;
  let service: AnalyzeService;
  let app: express.Express;

  beforeEach(async () => {
    conn = await initDatabase(':memory:');
    repo = new HistoryRepository(conn);
    service = new AnalyzeService(repo);
    app = createApp(service);
  });

  afterEach(() => {
    conn.close();
  });

  it('should return 200 with id and report for valid input', async () => {
    const res = await request(app)
      .post('/api/analyze')
      .send({ text: VALID_CHAT })
      .expect(200);

    expect(res.body).toHaveProperty('id');
    expect(res.body).toHaveProperty('report');
    expect(typeof res.body.id).toBe('number');
    expect(res.body.report).toHaveProperty('favorabilityPercentage');
    expect(res.body.report).toHaveProperty('level');
  });

  it('should return 400 ValidationError when text is missing', async () => {
    const res = await request(app)
      .post('/api/analyze')
      .send({})
      .expect(400);

    expect(res.body.error.type).toBe('ValidationError');
    expect(res.body.error.message).toBe('请提供聊天记录文本');
  });

  it('should return 400 ValidationError when text is not a string', async () => {
    const res = await request(app)
      .post('/api/analyze')
      .send({ text: 123 })
      .expect(400);

    expect(res.body.error.type).toBe('ValidationError');
  });

  it('should return 400 ValidationError for empty/whitespace string', async () => {
    const res = await request(app)
      .post('/api/analyze')
      .send({ text: '   ' })
      .expect(400);

    expect(res.body.error.type).toBe('ValidationError');
  });

  it('should return 400 ParseError for invalid chat format', async () => {
    const res = await request(app)
      .post('/api/analyze')
      .send({ text: 'this is not a valid chat format at all' })
      .expect(400);

    expect(res.body.error.type).toBe('ParseError');
  });

  it('should return 400 InsufficientDataError for single-party messages', async () => {
    const singleParty = `[用户] 14:00 你好
[用户] 14:05 在吗`;

    const res = await request(app)
      .post('/api/analyze')
      .send({ text: singleParty })
      .expect(400);

    expect(res.body.error.type).toBe('InsufficientDataError');
  });
});
