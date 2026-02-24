import type { AnalysisReport } from '@core/types';
import type { DatabaseConnection } from './database';

/** Base contact row. */
export interface Contact {
  id: number;
  name: string;
  note: string | null;
  createdAt: string;
}

/** Summary row for list views — includes latest analysis data. */
export interface ContactSummary {
  id: number;
  name: string;
  note: string | null;
  latestPercentage: number | null;
  latestAnalysisAt: string | null;
}

/** A single trend data point from an analysis record. */
export interface TrendDataPoint {
  id: number;
  favorabilityPercentage: number;
  level: string;
  createdAt: string;
}

/** Full contact detail with associated analysis records. */
export interface ContactDetail extends Contact {
  records: TrendDataPoint[];
}

/**
 * Repository for CRUD operations on the `contacts` table
 * and contact ↔ analysis_records associations.
 */
export class ContactRepository {
  private conn: DatabaseConnection;

  constructor(conn: DatabaseConnection) {
    this.conn = conn;
  }

  /**
   * Create a new contact.
   * @returns The auto-generated row id.
   */
  create(name: string, note?: string): number {
    this.conn.db.run(
      'INSERT INTO contacts (name, note) VALUES (?, ?)',
      [name, note ?? null],
    );
    const result = this.conn.db.exec('SELECT last_insert_rowid() AS id');
    const id = result[0].values[0][0] as number;
    this.conn.save();
    return id;
  }

  /**
   * Return all contacts with their latest analysis percentage and time.
   */
  findAll(): ContactSummary[] {
    const contactStmt = this.conn.db.prepare(
      'SELECT id, name, note FROM contacts ORDER BY created_at DESC',
    );

    const contacts: { id: number; name: string; note: string | null }[] = [];
    while (contactStmt.step()) {
      const row = contactStmt.getAsObject() as {
        id: number;
        name: string;
        note: string | null;
      };
      contacts.push({ id: row.id, name: row.name, note: row.note });
    }
    contactStmt.free();

    const summaries: ContactSummary[] = contacts.map((c) => {
      const recStmt = this.conn.db.prepare(
        'SELECT report_json, created_at FROM analysis_records WHERE contact_id = ? ORDER BY created_at DESC LIMIT 1',
      );
      recStmt.bind([c.id]);

      let latestPercentage: number | null = null;
      let latestAnalysisAt: string | null = null;

      if (recStmt.step()) {
        const row = recStmt.getAsObject() as {
          report_json: string;
          created_at: string;
        };
        const report: AnalysisReport = JSON.parse(row.report_json);
        latestPercentage = report.favorabilityPercentage;
        latestAnalysisAt = row.created_at;
      }
      recStmt.free();

      return {
        id: c.id,
        name: c.name,
        note: c.note,
        latestPercentage,
        latestAnalysisAt,
      };
    });

    return summaries;
  }

  /**
   * Return a single contact with its associated analysis records,
   * or undefined if not found.
   */
  findById(id: number): ContactDetail | undefined {
    const contactStmt = this.conn.db.prepare(
      'SELECT id, name, note, created_at FROM contacts WHERE id = ?',
    );
    contactStmt.bind([id]);

    if (!contactStmt.step()) {
      contactStmt.free();
      return undefined;
    }

    const contactRow = contactStmt.getAsObject() as {
      id: number;
      name: string;
      note: string | null;
      created_at: string;
    };
    contactStmt.free();

    const recordsStmt = this.conn.db.prepare(
      'SELECT id, report_json, created_at FROM analysis_records WHERE contact_id = ? ORDER BY created_at ASC',
    );
    recordsStmt.bind([id]);

    const records: TrendDataPoint[] = [];
    while (recordsStmt.step()) {
      const row = recordsStmt.getAsObject() as {
        id: number;
        report_json: string;
        created_at: string;
      };
      const report: AnalysisReport = JSON.parse(row.report_json);
      records.push({
        id: row.id,
        favorabilityPercentage: report.favorabilityPercentage,
        level: report.level,
        createdAt: row.created_at,
      });
    }
    recordsStmt.free();

    return {
      id: contactRow.id,
      name: contactRow.name,
      note: contactRow.note,
      createdAt: contactRow.created_at,
      records,
    };
  }

  /**
   * Delete a contact by id.
   * First unlinks associated records (sets contact_id = null), then deletes.
   * @returns true if the contact was deleted, false if not found.
   */
  deleteById(id: number): boolean {
    this.conn.db.run(
      'UPDATE analysis_records SET contact_id = NULL WHERE contact_id = ?',
      [id],
    );
    this.conn.db.run('DELETE FROM contacts WHERE id = ?', [id]);
    const changes = this.conn.db.getRowsModified();
    if (changes > 0) {
      this.conn.save();
      return true;
    }
    return false;
  }

  /**
   * Find a contact by exact name match.
   */
  findByName(name: string): Contact | undefined {
    const stmt = this.conn.db.prepare(
      'SELECT id, name, note, created_at FROM contacts WHERE name = ?',
    );
    stmt.bind([name]);

    if (!stmt.step()) {
      stmt.free();
      return undefined;
    }

    const row = stmt.getAsObject() as {
      id: number;
      name: string;
      note: string | null;
      created_at: string;
    };
    stmt.free();

    return {
      id: row.id,
      name: row.name,
      note: row.note,
      createdAt: row.created_at,
    };
  }

  /**
   * Link an analysis record to a contact.
   */
  linkRecord(recordId: number, contactId: number): void {
    this.conn.db.run(
      'UPDATE analysis_records SET contact_id = ? WHERE id = ?',
      [contactId, recordId],
    );
    this.conn.save();
  }
}
