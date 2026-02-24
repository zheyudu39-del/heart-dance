import type { AnalysisReport } from '@core/types';
import type { DatabaseConnection } from './database';

/** Summary row returned by findAll (for list views). */
export interface AnalysisRecordSummary {
  id: number;
  favorabilityPercentage: number;
  level: string;
  createdAt: string;
}

/** Full detail row returned by findById. */
export interface AnalysisRecordDetail {
  id: number;
  chatText: string;
  report: AnalysisReport;
  createdAt: string;
}

/**
 * Repository for CRUD operations on the `analysis_records` table.
 * Uses sql.js (pure-JS SQLite) via the provided DatabaseConnection.
 */
export class HistoryRepository {
  private conn: DatabaseConnection;

  constructor(conn: DatabaseConnection) {
    this.conn = conn;
  }

  /**
   * Insert a new analysis record.
   * @returns The auto-generated row id.
   */
  create(chatText: string, report: AnalysisReport): number {
    const reportJson = JSON.stringify(report);
    this.conn.db.run(
      'INSERT INTO analysis_records (chat_text, report_json) VALUES (?, ?)',
      [chatText, reportJson],
    );
    // sql.js: after INSERT the last inserted rowid is available via exec
    const result = this.conn.db.exec('SELECT last_insert_rowid() AS id');
    const id = result[0].values[0][0] as number;
    this.conn.save();
    return id;
  }

  /**
   * Return a paginated list of records ordered by created_at DESC.
   */
  findAll(
    page: number,
    pageSize: number,
  ): { records: AnalysisRecordSummary[]; total: number } {
    // Total count
    const countResult = this.conn.db.exec(
      'SELECT COUNT(*) FROM analysis_records',
    );
    const total = (countResult[0]?.values[0][0] as number) ?? 0;

    // Paginated rows
    const offset = (page - 1) * pageSize;
    const stmt = this.conn.db.prepare(
      'SELECT id, report_json, created_at FROM analysis_records ORDER BY created_at DESC LIMIT ? OFFSET ?',
    );
    stmt.bind([pageSize, offset]);

    const records: AnalysisRecordSummary[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject() as {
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
    stmt.free();

    return { records, total };
  }

  /**
   * Return a single record by id, or undefined if not found.
   */
  findById(id: number): AnalysisRecordDetail | undefined {
    const stmt = this.conn.db.prepare(
      'SELECT id, chat_text, report_json, created_at FROM analysis_records WHERE id = ?',
    );
    stmt.bind([id]);

    if (!stmt.step()) {
      stmt.free();
      return undefined;
    }

    const row = stmt.getAsObject() as {
      id: number;
      chat_text: string;
      report_json: string;
      created_at: string;
    };
    stmt.free();

    return {
      id: row.id,
      chatText: row.chat_text,
      report: JSON.parse(row.report_json) as AnalysisReport,
      createdAt: row.created_at,
    };
  }

  /**
   * Delete a record by id.
   * @returns true if a row was actually deleted, false otherwise.
   */
  deleteById(id: number): boolean {
    this.conn.db.run('DELETE FROM analysis_records WHERE id = ?', [id]);
    const changes = this.conn.db.getRowsModified();
    if (changes > 0) {
      this.conn.save();
      return true;
    }
    return false;
  }
}
