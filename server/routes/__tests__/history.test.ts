import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createHistoryRouter } from '../history.js';
import { HistoryService } from '../../services/history-service.js';
import { HistoryRepository } from '../../db/history-repository.js';
import { AnalyzeService } from '../../services/analyze-service.js';
import { initDatabase, type DatabaseConnection } from '../../db/database.js';

const VALID_CHAT = `[用户] 14:00 你好
[对方] 14:05 你好呀
[用户] 14:06 在干嘛
[对方] 14:08 在看书呢`;

function createApp(historyService: HistoryService) {
  const app = express();
  app.use(express.json());
  app.use('/api/history', createHistoryRouter(historyService));
  return app;
}

describe('History routes', () => {
  let conn: DatabaseConnection;
  let repo: HistoryRepository;
  let historyService: HistoryService;
  let analyzeService: AnalyzeService;
  let app: express.Express;

  beforeEach(async () => {
    conn = await initDatabase(':memory:');
    repo = new HistoryRepository(conn);
    historyService = new HistoryService(repo);
    analyzeService = new AnalyzeService(repo);
    app = createApp(historyService);
  });

  afterEach(() => {
    conn.close();
  });

  describe('GET /api/history', () => {
    it('should return empty list when no records exist', async () => {
      const res = await request(app).get('/api/history').expect(200);

      expect(res.body.records).toEqual([]);
      expect(res.body.total).toBe(0);
      expect(res.body.page).toBe(1);
      expect(res.body.pageSize).toBe(20);
    });

    it('should return records with default pagination', async () => {
      await analyzeService.analyze(VALID_CHAT);

      const res = await request(app).get('/api/history').expect(200);

      expect(res.body.records).toHaveLength(1);
      expect(res.body.total).toBe(1);
      expect(res.body.records[0]).toHaveProperty('id');
      expect(res.body.records[0]).toHaveProperty('favorabilityPercentage');
      expect(res.body.records[0]).toHaveProperty('level');
      expect(res.body.records[0]).toHaveProperty('createdAt');
    });

    it('should respect page and pageSize query params', async () => {
      await analyzeService.analyze(VALID_CHAT);
      await analyzeService.analyze(VALID_CHAT);
      await analyzeService.analyze(VALID_CHAT);

      const res = await request(app)
        .get('/api/history?page=2&pageSize=2')
        .expect(200);

      expect(res.body.records).toHaveLength(1);
      expect(res.body.total).toBe(3);
      expect(res.body.page).toBe(2);
      expect(res.body.pageSize).toBe(2);
    });
  });

  describe('GET /api/history/:id', () => {
    it('should return a record by id', async () => {
      const { id } = await analyzeService.analyze(VALID_CHAT);

      const res = await request(app)
        .get(`/api/history/${id}`)
        .expect(200);

      expect(res.body.id).toBe(id);
      expect(res.body).toHaveProperty('chatText');
      expect(res.body).toHaveProperty('report');
      expect(res.body).toHaveProperty('createdAt');
    });

    it('should return 404 for non-existent id', async () => {
      const res = await request(app)
        .get('/api/history/9999')
        .expect(404);

      expect(res.body.error.type).toBe('NotFoundError');
      expect(res.body.error.message).toBe('记录不存在');
    });
  });

  describe('DELETE /api/history/:id', () => {
    it('should delete a record and return 204', async () => {
      const { id } = await analyzeService.analyze(VALID_CHAT);

      await request(app)
        .delete(`/api/history/${id}`)
        .expect(204);

      // Verify it's gone
      await request(app)
        .get(`/api/history/${id}`)
        .expect(404);
    });

    it('should return 404 for non-existent id', async () => {
      const res = await request(app)
        .delete('/api/history/9999')
        .expect(404);

      expect(res.body.error.type).toBe('NotFoundError');
      expect(res.body.error.message).toBe('记录不存在');
    });
  });
});
