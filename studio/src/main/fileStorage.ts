import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { KeyValueStorage } from '@splatia/core';

/** Persists key/value pairs in a single JSON file. */
export class FileKeyValueStorage implements KeyValueStorage {
  constructor(private readonly filePath: string) {}

  async getItem(key: string): Promise<string | null> {
    const data = await this.readAll();
    return data[key] ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    const data = await this.readAll();
    data[key] = value;
    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  private async readAll(): Promise<Record<string, string>> {
    try {
      const parsed: unknown = JSON.parse(await readFile(this.filePath, 'utf8'));
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, string>)
        : {};
    } catch {
      return {};
    }
  }
}
