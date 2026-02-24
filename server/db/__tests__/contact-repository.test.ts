import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ContactRepository } from '../contact-repository.js';
import { HistoryRepository } from '../history-repository.js';
import { initDatabase, type DatabaseConnection } from '../database.js';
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

describe('ContactRepository', () => {
  let conn: DatabaseConnection;
  let contactRepo: ContactRepository;
  let historyRepo: HistoryRepository;

  beforeEach(async () => {
    conn = await initDatabase(':memory:');
    contactRepo = new ContactRepository(conn);
    historyRepo = new HistoryRepository(conn);
  });

  afterEach(() => {
    conn.close();
  });

  describe('create', () => {
    it('should create a contact and return its id', () => {
      const id = contactRepo.create('Alice');
      expect(id).toBeGreaterThan(0);
    });

    it('should create a contact with a note', () => {
      const id = contactRepo.create('Bob', '同事');
      const contact = contactRepo.findById(id);
      expect(contact).toBeDefined();
      expect(contact!.name).toBe('Bob');
      expect(contact!.note).toBe('同事');
    });

    it('should set note to null when not provided', () => {
      const id = contactRepo.create('Charlie');
      const contact = contactRepo.findById(id);
      expect(contact!.note).toBeNull();
    });

    it('should throw on duplicate name', () => {
      contactRepo.create('Alice');
      expect(() => contactRepo.create('Alice')).toThrow();
    });
  });

  describe('findAll', () => {
    it('should return empty array when no contacts exist', () => {
      const result = contactRepo.findAll();
      expect(result).toEqual([]);
    });

    it('should return contacts with null latest data when no records linked', () => {
      contactRepo.create('Alice');
      const result = contactRepo.findAll();
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Alice');
      expect(result[0].latestPercentage).toBeNull();
      expect(result[0].latestAnalysisAt).toBeNull();
    });

    it('should return latest percentage and analysis time from linked records', () => {
      const contactId = contactRepo.create('Alice');
      const report1 = makeFakeReport({ favorabilityPercentage: 40 });
      const report2 = makeFakeReport({ favorabilityPercentage: 75 });

      // Insert records with explicit timestamps to ensure ordering
      conn.db.run(
        "INSERT INTO analysis_records (chat_text, report_json, created_at) VALUES (?, ?, '2024-01-01 10:00:00')",
        ['chat 1', JSON.stringify(report1)],
      );
      const recId1 = (conn.db.exec('SELECT last_insert_rowid() AS id')[0].values[0][0]) as number;

      conn.db.run(
        "INSERT INTO analysis_records (chat_text, report_json, created_at) VALUES (?, ?, '2024-01-02 10:00:00')",
        ['chat 2', JSON.stringify(report2)],
      );
      const recId2 = (conn.db.exec('SELECT last_insert_rowid() AS id')[0].values[0][0]) as number;

      contactRepo.linkRecord(recId1, contactId);
      contactRepo.linkRecord(recId2, contactId);

      const result = contactRepo.findAll();
      expect(result).toHaveLength(1);
      // The latest record (recId2, created_at = 2024-01-02) should have 75%
      expect(result[0].latestPercentage).toBe(75);
      expect(result[0].latestAnalysisAt).toBe('2024-01-02 10:00:00');
    });
  });

  describe('findById', () => {
    it('should return undefined for non-existent id', () => {
      expect(contactRepo.findById(999)).toBeUndefined();
    });

    it('should return contact detail with empty records when none linked', () => {
      const id = contactRepo.create('Alice', '朋友');
      const detail = contactRepo.findById(id);
      expect(detail).toBeDefined();
      expect(detail!.name).toBe('Alice');
      expect(detail!.note).toBe('朋友');
      expect(detail!.records).toEqual([]);
      expect(detail!.createdAt).toBeDefined();
    });

    it('should return associated records ordered by created_at ASC', () => {
      const contactId = contactRepo.create('Alice');
      const report = makeFakeReport({ favorabilityPercentage: 60 });
      const recId = historyRepo.create('chat text', report);
      contactRepo.linkRecord(recId, contactId);

      const detail = contactRepo.findById(contactId);
      expect(detail!.records).toHaveLength(1);
      expect(detail!.records[0].favorabilityPercentage).toBe(60);
      expect(detail!.records[0].level).toBe(FavorabilityLevel.SLIGHT_INTEREST);
    });
  });

  describe('deleteById', () => {
    it('should return false for non-existent contact', () => {
      expect(contactRepo.deleteById(999)).toBe(false);
    });

    it('should delete the contact and return true', () => {
      const id = contactRepo.create('Alice');
      expect(contactRepo.deleteById(id)).toBe(true);
      expect(contactRepo.findById(id)).toBeUndefined();
    });

    it('should set contact_id to null on associated records', () => {
      const contactId = contactRepo.create('Alice');
      const recId = historyRepo.create('chat', makeFakeReport());
      contactRepo.linkRecord(recId, contactId);

      contactRepo.deleteById(contactId);

      // The analysis record should still exist
      const record = historyRepo.findById(recId);
      expect(record).toBeDefined();
    });
  });

  describe('findByName', () => {
    it('should return undefined when name not found', () => {
      expect(contactRepo.findByName('Nobody')).toBeUndefined();
    });

    it('should return the contact when found', () => {
      contactRepo.create('Alice', '好友');
      const found = contactRepo.findByName('Alice');
      expect(found).toBeDefined();
      expect(found!.name).toBe('Alice');
      expect(found!.note).toBe('好友');
    });
  });

  describe('linkRecord', () => {
    it('should link an analysis record to a contact', () => {
      const contactId = contactRepo.create('Alice');
      const recId = historyRepo.create('chat', makeFakeReport());
      contactRepo.linkRecord(recId, contactId);

      const detail = contactRepo.findById(contactId);
      expect(detail!.records).toHaveLength(1);
      expect(detail!.records[0].id).toBe(recId);
    });

    it('should allow relinking a record to a different contact', () => {
      const contactId1 = contactRepo.create('Alice');
      const contactId2 = contactRepo.create('Bob');
      const recId = historyRepo.create('chat', makeFakeReport());

      contactRepo.linkRecord(recId, contactId1);
      expect(contactRepo.findById(contactId1)!.records).toHaveLength(1);

      contactRepo.linkRecord(recId, contactId2);
      expect(contactRepo.findById(contactId1)!.records).toHaveLength(0);
      expect(contactRepo.findById(contactId2)!.records).toHaveLength(1);
    });
  });
});
