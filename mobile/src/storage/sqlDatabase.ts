export type SqlValue = string | number | null;

/**
 * The part of a SQLite connection the app uses. expo-sqlite's database matches it on the
 * phone; the tests use Node's own SQLite, so the real SQL is exercised without a device.
 */
export interface SqlDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: SqlValue[]): Promise<unknown>;
  getAllAsync<T>(source: string, params: SqlValue[]): Promise<T[]>;
  getFirstAsync<T>(source: string, params: SqlValue[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}
