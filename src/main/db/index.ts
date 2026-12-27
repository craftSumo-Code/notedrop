import { mkdirSync } from 'fs'
import { dirname } from 'path'
import Database from 'better-sqlite3'
import { ensureInbox } from './notebooks'
import { schema } from './schema'
import { seedAgentsOnce, seedIfEmpty } from './seed'

function columnsOf(db: Database.Database, table: string): string[] {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  return rows.map((c) => c.name)
}

/**
 * Older databases have UNIQUE on notebooks.name (global). SQLite can't drop a column
 * constraint, so the table is rebuilt; names become unique per parent (see the index below).
 */
function dropGlobalNotebookNameUnique(db: Database.Database): void {
  const table = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'notebooks'`)
    .get() as { sql: string }
  if (!/name\s+TEXT\s+NOT\s+NULL\s+UNIQUE/i.test(table.sql)) {
    return
  }

  const hasIcon = columnsOf(db, 'notebooks').includes('icon')
  db.pragma('foreign_keys = OFF')
  try {
    db.transaction(() => {
      db.exec(`
        CREATE TABLE notebooks_new (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          parent_id TEXT REFERENCES notebooks(id),
          icon TEXT,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        INSERT INTO notebooks_new (id, name, parent_id, icon, created_at, updated_at)
          SELECT id, name, parent_id, ${hasIcon ? 'icon' : 'NULL'}, created_at, updated_at
          FROM notebooks ORDER BY rowid;
        DROP TABLE notebooks;
        ALTER TABLE notebooks_new RENAME TO notebooks;
      `)
      if ((db.pragma('foreign_key_check') as unknown[]).length > 0) {
        throw new Error('La migración de notebooks rompió claves foráneas')
      }
    })()
  } finally {
    db.pragma('foreign_keys = ON')
  }
}

function migrate(db: Database.Database): void {
  if (!columnsOf(db, 'notebooks').includes('parent_id')) {
    db.exec('ALTER TABLE notebooks ADD COLUMN parent_id TEXT REFERENCES notebooks(id)')
  }

  dropGlobalNotebookNameUnique(db)

  if (!columnsOf(db, 'notebooks').includes('icon')) {
    db.exec('ALTER TABLE notebooks ADD COLUMN icon TEXT')
  }

  if (!columnsOf(db, 'notebooks').includes('inbox')) {
    db.exec(`
      ALTER TABLE notebooks ADD COLUMN inbox INTEGER NOT NULL DEFAULT 0 CHECK (inbox IN (0, 1))
    `)
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS notebooks_inbox ON notebooks (inbox) WHERE inbox = 1')

  // Roots have parent_id NULL, and NULLs never collide in a UNIQUE index: COALESCE fixes that
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS notebooks_parent_name
      ON notebooks (COALESCE(parent_id, ''), name)
  `)

  if (!columnsOf(db, 'requests').includes('error')) {
    db.exec('ALTER TABLE requests ADD COLUMN error TEXT')
  }

  const noteColumns = db.prepare('PRAGMA table_info(notes)').all() as { name: string }[]
  if (!noteColumns.some((c) => c.name === 'status')) {
    db.exec(`
      ALTER TABLE notes ADD COLUMN status TEXT NOT NULL DEFAULT 'none'
        CHECK (status IN ('none', 'active', 'onHold', 'completed', 'dropped'))
    `)
  }
}

/** A new database has no notes, only the Inbox and the agents. `samples` adds the tests' data. */
export function openDatabase(path: string, now = Date.now(), samples = false): Database.Database {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true })
  }

  const db = new Database(path)
  db.pragma('foreign_keys = ON')
  // One transaction: an interrupted open can't leave the agents table without its sample agents
  db.transaction(() => {
    db.exec(schema)
    seedAgentsOnce(db, now)
  })()
  migrate(db)
  if (samples) {
    seedIfEmpty(db, now)
  }
  // After the samples, which are only added while there are no notebooks
  ensureInbox(db, now)
  return db
}
