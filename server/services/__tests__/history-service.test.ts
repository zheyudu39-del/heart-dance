import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { HistoryService } from '../history-service.js';
import { HistoryRepository } from '../../db/history-repository.js';
import { initDatabase, type DatabaseConnection } from '../../db/database.js';
import type { AnalysisReport } from '../../../src/types.js';
import { FavorabilityLevel } from '../../../src/types.js';

function makeFakeReport(overrides?: Partial<AnalysisReport>): AnalysisReport {
  return {
    favorabilityPercentage: 55,
    level: FavorabilityLevel.SLIGHT_INTEREST,
    dimensionScores: {
      enthusiasm: 6,
      initiative: 5,
      caring: 5,
      intimacy: 4,
      positivity: 6,
    },
    attitudeAnalysis: '对方态度一般',
    strategy: {
      summary: '保持互动',
      dos: ['多聊天'],
      donts: ['太冷淡'],
    },
    suggestedReplies: ['你好呀'],
    ...overrides,
  };
}

describe('HistoryService', () => {
  let conn: DatabaseConnection;
  let repo: HistoryRepository;
  let service: HistoryService;

  beforeEach(async () => {
    conn = await initDatabase(':memory:');
    repo = new HistoryRepository(conn);
    service = new HistoryService(repo);
  });

  afterEach(() => {
    conn.close();
  });

  describe('list', () => {
    it('should return empty list when no records exist', () => {
      const result = service.list();
      expect(result.records).toEqual([]);
      expect(result.total).toBe(0);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
    });

    it('should use default page=1 and pageSize=20', () => {
      const result = service.list();
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
    });

    it('should correct page < 1 to default 1', () => {
      const result = service.list(0, 10);
      expect(result.page).toBe(1);

      const result2 = service.list(-5, 10);
      expect(result2.page).toBe(1);
    });

    it('should correct pageSize < 1 to default 20', () => {
      const result = service.list(1, 0);
      expect(result.pageSize).toBe(20);

      const result2 = service.list(1, -10);
      expect(result2.pageSize).toBe(20);
    });

    it('should cap pageSize > 100 to 100', () => {
      const result = service.list(1, 200);
      expect(result.pageSize).toBe(100);
    });

    it('should correct NaN page to default 1', () => {
      const result = service.list(NaN, 10);
      expect(result.page).toBe(1);
    });

    it('should correct NaN pageSize to default 20', () => {
      const result = service.list(1, NaN);
      expect(result.pageSize).toBe(20);
    });

    it('should correct Infinity values to defaults', () => {
      const result = service.list(Infinity, Infinity);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
    });

    it('should floor fractional page and pageSize', () => {
      const result = service.list(2.7, 15.9);
      expect(result.page).toBe(2);
      expect(result.pageSize).toBe(15);
    });

    it('should return records with correct pagination', () => {
      // Insert 3 records
      for (let i = 0; i < 3; i++) {
        repo.create(`chat ${i}`, makeFakeReport());
      }

      const result = service.list(1, 2);
      expect(result.records.length).toBe(2);
      expect(result.total).toBe(3);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(2);
    });
  });

  describe('getById', () => {
    it('should return record detail when found', () => {
      const id = repo.create('hello chat', makeFakeReport());
      const record = service.getById(id);

      expect(record).not.toBeNull();
      expect(record!.id).toBe(id);
      expect(record!.chatText).toBe('hello chat');
      expect(record!.report.favorabilityPercentage).toBe(55);
    });

    it('should return null when record not found', () => {
      const record = service.getById(999);
      expect(record).toBeNull();
    });
  });

  describe('deleteById', () => {
    it('should return true when record is deleted', () => {
      const id = repo.create('chat', makeFakeReport());
      expect(service.deleteById(id)).toBe(true);
    });

    it('should return false when record does not exist', () => {
      expect(service.deleteById(999)).toBe(false);
    });

    it('should make record unretrievable after deletion', () => {
      const id = repo.create('chat', makeFakeReport());
      service.deleteById(id);
      expect(service.getById(id)).toBeNull();
    });
  });
});
