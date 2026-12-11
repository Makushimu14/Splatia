import { describe, expect, it } from 'vitest';
import { PALETTES } from '@splatia/core';
import { browserStorage, paletteToCss } from '../src/renderer/theme/applyTheme';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('paletteToCss', () => {
  it('gives each colour a CSS variable', () => {
    const css = paletteToCss(PALETTES.dark);
    expect(css['--background']).toBe(PALETTES.dark.background);
    expect(css['--surface-alt']).toBe(PALETTES.dark.surfaceAlt);
    expect(css['--on-primary']).toBe(PALETTES.dark.onPrimary);
    expect(Object.keys(css)).toHaveLength(Object.keys(PALETTES.dark).length);
  });

  it('defines every variable the stylesheet uses', () => {
    const html = readFileSync(join(__dirname, '../src/renderer/index.html'), 'utf-8');
    const used = new Set([...html.matchAll(/var\((--[a-z-]+)\)/g)].map((m) => m[1]));
    const defined = Object.keys(paletteToCss(PALETTES.light));
    expect([...used].filter((name) => !defined.includes(name!))).toEqual([]);
  });
});

describe('browserStorage', () => {
  it('reads and writes through the window storage', async () => {
    const data = new Map<string, string>();
    const storage = browserStorage({
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    } as Storage);
    expect(await storage.getItem('splatia.theme')).toBeNull();
    await storage.setItem('splatia.theme', 'dark');
    expect(await storage.getItem('splatia.theme')).toBe('dark');
  });
});
