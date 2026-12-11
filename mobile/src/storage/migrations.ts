import type { SqlDatabase } from './sqlDatabase';

/**
 * Applied in order; PRAGMA user_version records how many have run.
 * Never edit a migration that has shipped: add a new one instead.
 */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE projects (
    local_id   TEXT PRIMARY KEY NOT NULL,
    name       TEXT NOT NULL,
    remote_id  TEXT UNIQUE,
    created_at TEXT NOT NULL
  );
  CREATE TABLE photos (
    local_id         TEXT PRIMARY KEY NOT NULL,
    project_local_id TEXT NOT NULL,
    file_name        TEXT NOT NULL,
    mime_type        TEXT NOT NULL,
    local_uri        TEXT,
    latitude         REAL,
    longitude        REAL,
    altitude         REAL,
    status           TEXT NOT NULL CHECK (status IN ('pending', 'uploaded', 'failed')),
    remote_id        TEXT,
    error            TEXT,
    created_at       TEXT NOT NULL
  );
  CREATE INDEX photos_by_project ON photos (project_local_id);
  `,
  // Recognises a photo picked twice (asset id, or name and size).
  `ALTER TABLE photos ADD COLUMN source_key TEXT;`,
];

/** Brings the database up to date. Each migration runs in its own transaction. */
export async function migrate(db: SqlDatabase, migrations: readonly string[] = MIGRATIONS): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  const applied = row?.user_version ?? 0;
  for (let version = applied + 1; version <= migrations.length; version++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(migrations[version - 1]!);
      // PRAGMA does not accept bound parameters; version is a number we control.
      await db.execAsync(`PRAGMA user_version = ${version}`);
    });
  }
  return migrations.length;
}
