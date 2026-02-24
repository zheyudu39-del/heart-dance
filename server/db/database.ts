import initSqlJs, { type Database } from 'sql.js';
import fs from 'node:fs';
import path from 'node:path';

export type { Database } from 'sql.js';

/**
 * Wrapper that holds the sql.js Database and its file path,
 * providing a `save()` helper to persist changes to disk.
 */
export interface DatabaseConnection {
  db: Database;
  /** Flush current state to the db file. No-op for :memory: databases. */
  save(): void;
  /** Close the database and do a final save. */
  close(): void;
}

/**
 * Initialise (or open) a SQLite database via sql.js.
 *
 * - Creates the parent directory if it doesn't exist.
 * - Creates the `analysis_records` table and index (IF NOT EXISTS).
 * - Enables WAL journal mode.
 *
 * @param dbPath  Path to the database file. Defaults to `data/sentiment.db`.
 *                Pass `:memory:` for an in-memory database (useful for tests).
 */
export async function initDatabase(dbPath?: string): Promise<DatabaseConnection> {
  const resolvedPath = dbPath || path.join(process.cwd(), 'data', 'sentiment.db');
  const isMemory = resolvedPath === ':memory:';

  const SQL = await initSqlJs();

  let db: Database;

  if (!isMemory && fs.existsSync(resolvedPath)) {
    // Open existing database file
    const fileBuffer = fs.readFileSync(resolvedPath);
    db = new SQL.Database(fileBuffer);
  } else {
    if (!isMemory) {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }
    db = new SQL.Database();
  }

  // Enable WAL journal mode (ignored silently for in-memory dbs)
  db.run('PRAGMA journal_mode = WAL');

  // Create table
  db.run(`
    CREATE TABLE IF NOT EXISTS analysis_records (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_text   TEXT    NOT NULL,
      report_json TEXT    NOT NULL,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Create index for descending time queries
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_records_created_at ON analysis_records(created_at DESC)'
  );

  // Create contacts table
  db.run(`
    CREATE TABLE IF NOT EXISTS contacts (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT    NOT NULL UNIQUE,
      note       TEXT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Add contact_id column to analysis_records (ignore if already exists)
  try {
    db.run('ALTER TABLE analysis_records ADD COLUMN contact_id INTEGER REFERENCES contacts(id)');
  } catch {
    // Column already exists — safe to ignore
  }

  // Create index for querying records by contact
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_records_contact_id ON analysis_records(contact_id)'
  );

  const save = () => {
    if (!isMemory) {
      const data = db.export();
      const buffer = Buffer.from(data);
      fs.writeFileSync(resolvedPath, buffer);
    }
  };

  const close = () => {
    save();
    db.close();
  };

  // Persist the initial schema to disk
  save();

  return { db, save, close };
}
