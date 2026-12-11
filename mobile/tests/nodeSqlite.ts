import type * as NodeSqlite from 'node:sqlite';
import type { SqlDatabase, SqlValue } from '../src/storage/sqlDatabase';

// Loaded at run time: Vite does not know `node:sqlite` as a built-in module yet.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof NodeSqlite;

/** Same contract as expo-sqlite, backed by Node's built-in SQLite (in memory). */
export class NodeSqlDatabase implements SqlDatabase {
  readonly raw = new DatabaseSync(':memory:');

  async execAsync(source: string) {
    this.raw.exec(source);
  }
  async runAsync(source: string, params: SqlValue[]) {
    return this.raw.prepare(source).run(...params);
  }
  async getAllAsync<T>(source: string, params: SqlValue[]) {
    return this.raw.prepare(source).all(...params) as T[];
  }
  async getFirstAsync<T>(source: string, params: SqlValue[]) {
    return (this.raw.prepare(source).get(...params) as T | undefined) ?? null;
  }
  async withTransactionAsync(task: () => Promise<void>) {
    this.raw.exec('BEGIN');
    try {
      await task();
      this.raw.exec('COMMIT');
    } catch (error) {
      this.raw.exec('ROLLBACK');
      throw error;
    }
  }
}
