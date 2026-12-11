import { openDatabaseAsync } from 'expo-sqlite';
import { migrate } from './migrations';
import type { SqlDatabase } from './sqlDatabase';

/** Opens the phone's database and brings its schema up to date. */
export async function openLocalDatabase(name = 'splatia.db'): Promise<SqlDatabase> {
  const db: SqlDatabase = await openDatabaseAsync(name);
  await migrate(db);
  return db;
}
