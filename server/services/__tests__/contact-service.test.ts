import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ContactService, DuplicateNameError } from '../contact-service.js';
import { ContactRepository } from '../../db/contact-repository.js';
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

describe('ContactService', () => {
  let conn: DatabaseConnection;
  let contactRepo: ContactRepository;
  let historyRepo: HistoryRepository;
  let service: ContactService;

  beforeEach(async () => {
    conn = await initDatabase(':memory:');
    contactRepo = new ContactRepository(conn);
    historyRepo = new HistoryRepository(conn);
    service = new ContactService(contactRepo);
  });

  afterEach(() => {
    conn.close();
  });

  describe('createContact', () => {
    it('should create a contact and return it', () => {
      const contact = service.createContact('Alice', '好朋友');
      expect(contact.name).toBe('Alice');
      expect(contact.note).toBe('好朋友');
      expect(contact.id).toBeGreaterThan(0);
      expect(contact.createdAt).toBeDefined();
    });

    it('should create a contact without note', () => {
      const contact = service.createContact('Bob');
      expect(contact.name).toBe('Bob');
      expect(contact.note).toBeNull();
    });

    it('should trim whitespace from name', () => {
      const contact = service.createContact('  Alice  ');
      expect(contact.name).toBe('Alice');
    });

    it('should throw on empty name', () => {
      expect(() => service.createContact('')).toThrow('联系人名称不能为空');
    });

    it('should throw on blank name', () => {
      expect(() => service.createContact('   ')).toThrow('联系人名称不能为空');
    });

    it('should throw DuplicateNameError on duplicate name', () => {
      service.createContact('Alice');
      expect(() => service.createContact('Alice')).toThrow(DuplicateNameError);
    });
  });

  describe('getOrCreateByName', () => {
    it('should create a new contact when name does not exist', () => {
      const contact = service.getOrCreateByName('Alice');
      expect(contact.name).toBe('Alice');
      expect(contact.id).toBeGreaterThan(0);
    });

    it('should return existing contact when name exists', () => {
      const created = service.createContact('Alice');
      const found = service.getOrCreateByName('Alice');
      expect(found.id).toBe(created.id);
    });

    it('should be idempotent — two calls return same id', () => {
      const first = service.getOrCreateByName('Alice');
      const second = service.getOrCreateByName('Alice');
      expect(first.id).toBe(second.id);
    });

    it('should throw on empty name', () => {
      expect(() => service.getOrCreateByName('')).toThrow('联系人名称不能为空');
    });

    it('should trim whitespace from name', () => {
      const contact = service.getOrCreateByName('  Bob  ');
      expect(contact.name).toBe('Bob');
    });
  });

  describe('getAllContacts', () => {
    it('should return empty array when no contacts exist', () => {
      expect(service.getAllContacts()).toEqual([]);
    });

    it('should return all contacts', () => {
      service.createContact('Alice');
      service.createContact('Bob');
      const contacts = service.getAllContacts();
      expect(contacts).toHaveLength(2);
    });
  });

  describe('getContactById', () => {
    it('should return contact detail when found', () => {
      const created = service.createContact('Alice');
      const detail = service.getContactById(created.id);
      expect(detail).not.toBeNull();
      expect(detail!.name).toBe('Alice');
      expect(detail!.records).toEqual([]);
    });

    it('should return null when not found', () => {
      expect(service.getContactById(999)).toBeNull();
    });

    it('should include linked analysis records', () => {
      const contact = service.createContact('Alice');
      const recordId = historyRepo.create('test chat', makeFakeReport());
      contactRepo.linkRecord(recordId, contact.id);

      const detail = service.getContactById(contact.id);
      expect(detail!.records).toHaveLength(1);
      expect(detail!.records[0].favorabilityPercentage).toBe(55);
    });
  });

  describe('deleteContact', () => {
    it('should return true when contact is deleted', () => {
      const contact = service.createContact('Alice');
      expect(service.deleteContact(contact.id)).toBe(true);
    });

    it('should return false when contact does not exist', () => {
      expect(service.deleteContact(999)).toBe(false);
    });

    it('should make contact unretrievable after deletion', () => {
      const contact = service.createContact('Alice');
      service.deleteContact(contact.id);
      expect(service.getContactById(contact.id)).toBeNull();
    });
  });
});
