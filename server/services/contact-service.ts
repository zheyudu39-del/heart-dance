import type { Contact, ContactDetail, ContactSummary } from '../db/contact-repository.js';
import { ContactRepository } from '../db/contact-repository.js';

/** Thrown when attempting to create a contact with a name that already exists. */
export class DuplicateNameError extends Error {
  constructor(name: string) {
    super(`联系人名称已存在: ${name}`);
    this.name = 'DuplicateNameError';
  }
}

export class ContactService {
  private repository: ContactRepository;

  constructor(repository: ContactRepository) {
    this.repository = repository;
  }

  /**
   * Create a new contact.
   * @throws {Error} if name is empty or blank
   * @throws {DuplicateNameError} if name already exists
   */
  createContact(name: string, note?: string): Contact {
    if (!name || !name.trim()) {
      throw new Error('联系人名称不能为空');
    }

    const trimmedName = name.trim();

    let id: number;
    try {
      id = this.repository.create(trimmedName, note);
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('UNIQUE constraint failed')) {
        throw new DuplicateNameError(trimmedName);
      }
      throw err;
    }

    return this.repository.findById(id)! as Contact;
  }

  /**
   * Find a contact by name, or create one if it doesn't exist.
   * Used by WeChat monitor for automatic contact matching.
   */
  getOrCreateByName(name: string): Contact {
    if (!name || !name.trim()) {
      throw new Error('联系人名称不能为空');
    }

    const trimmedName = name.trim();
    const existing = this.repository.findByName(trimmedName);
    if (existing) {
      return existing;
    }

    const id = this.repository.create(trimmedName);
    return this.repository.findById(id)! as Contact;
  }

  /**
   * Return all contacts with summary data.
   */
  getAllContacts(): ContactSummary[] {
    return this.repository.findAll();
  }

  /**
   * Get a single contact by id with associated records.
   * Returns null if not found.
   */
  getContactById(id: number): ContactDetail | null {
    return this.repository.findById(id) ?? null;
  }

  /**
   * Delete a contact by id.
   * Returns true if deleted, false if not found.
   */
  deleteContact(id: number): boolean {
    return this.repository.deleteById(id);
  }
}
