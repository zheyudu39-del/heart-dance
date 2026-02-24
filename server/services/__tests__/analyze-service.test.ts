import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AnalyzeService } from '../analyze-service.js';
import { HistoryRepository } from '../../db/history-repository.js';
import { ContactRepository } from '../../db/contact-repository.js';
import { initDatabase, type DatabaseConnection } from '../../db/database.js';
import { FavorabilityLevel } from '../../../src/types.js';

const VALID_CHAT = `[用户] 14:00 你好
[对方] 14:05 你好呀
[用户] 14:06 在干嘛
[对方] 14:08 在看书呢`;

describe('AnalyzeService', () => {
  let conn: DatabaseConnection;
  let repo: HistoryRepository;
  let contactRepo: ContactRepository;
  let service: AnalyzeService;

  beforeEach(async () => {
    conn = await initDatabase(':memory:');
    repo = new HistoryRepository(conn);
    contactRepo = new ContactRepository(conn);
    service = new AnalyzeService(repo, contactRepo);
  });

  afterEach(() => {
    conn.close();
  });

  it('should return an object with id and report', async () => {
    const result = await service.analyze(VALID_CHAT);

    expect(result).toHaveProperty('id');
    expect(result).toHaveProperty('report');
    expect(typeof result.id).toBe('number');
    expect(result.id).toBeGreaterThan(0);
  });

  it('should return a complete AnalysisReport', async () => {
    const { report } = await service.analyze(VALID_CHAT);

    expect(report.favorabilityPercentage).toBeGreaterThanOrEqual(0);
    expect(report.favorabilityPercentage).toBeLessThanOrEqual(100);
    expect(Object.values(FavorabilityLevel)).toContain(report.level);
    expect(report.dimensionScores).toBeDefined();
    expect(report.attitudeAnalysis.length).toBeGreaterThan(0);
    expect(report.strategy).toBeDefined();
    expect(report.suggestedReplies.length).toBeGreaterThanOrEqual(1);
  });

  it('should persist the record and be retrievable by id', async () => {
    const { id, report } = await service.analyze(VALID_CHAT);

    const record = repo.findById(id);
    expect(record).toBeDefined();
    expect(record!.chatText).toBe(VALID_CHAT);
    expect(record!.report.favorabilityPercentage).toBe(report.favorabilityPercentage);
    expect(record!.report.level).toBe(report.level);
  });

  it('should propagate errors from the core engine', async () => {
    await expect(service.analyze('')).rejects.toThrow();
    await expect(service.analyze('not a chat')).rejects.toThrow();
  });

  it('should include styleAnalysis in the report for local engine', async () => {
    const { report } = await service.analyze(VALID_CHAT);

    expect(report.styleAnalysis).toBeDefined();
    expect(report.styleAnalysis!.metrics).toBeDefined();
    expect(report.styleAnalysis!.metrics.userMessageCount).toBe(2);
    expect(report.styleAnalysis!.metrics.targetMessageCount).toBe(2);
    expect(report.styleAnalysis!.portrait.length).toBeGreaterThan(0);
  });

  it('should link record to contact when contactId is provided', async () => {
    const contactId = contactRepo.create('测试联系人');
    const { id } = await service.analyze(VALID_CHAT, contactId);

    const contact = contactRepo.findById(contactId);
    expect(contact).toBeDefined();
    expect(contact!.records.some((r) => r.id === id)).toBe(true);
  });

  it('should not link record when contactId is not provided', async () => {
    const contactId = contactRepo.create('未关联联系人');
    await service.analyze(VALID_CHAT);

    const contact = contactRepo.findById(contactId);
    expect(contact).toBeDefined();
    expect(contact!.records.length).toBe(0);
  });

  it('should work without contactRepository (backward compatible)', async () => {
    const serviceWithoutContacts = new AnalyzeService(repo);
    const result = await serviceWithoutContacts.analyze(VALID_CHAT);

    expect(result.id).toBeGreaterThan(0);
    expect(result.report.styleAnalysis).toBeDefined();
  });
});
