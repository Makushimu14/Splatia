import { describe, expect, it, vi } from 'vitest';
import {
  PALETTES,
  resolveTheme,
  ThemePresenter,
  type Palette,
  type ThemeName,
} from '../src/appearance/theme';
import type { KeyValueStorage } from '../src/settingsRepository';

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: vi.fn(async (key: string) => data[key] ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      data[key] = value;
    }),
  };
}

/** WCAG contrast ratio between two "#rrggbb" colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

describe('resolveTheme', () => {
  it('follows the device only when asked to', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('system', null)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe.each(['light', 'dark'] as ThemeName[])('the %s palette', (name) => {
  const p: Palette = PALETTES[name];

  it('keeps every text readable (WCAG AA)', () => {
    for (const ground of [p.background, p.surface]) {
      expect(contrast(p.text, ground)).toBeGreaterThanOrEqual(7);
      expect(contrast(p.muted, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.primaryText, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.error, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.success, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.warning, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.accent, ground)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.text, p.surfaceAlt)).toBeGreaterThanOrEqual(7);
  });
});

describe('ThemePresenter', () => {
  it('follows the device until the user chooses', async () => {
    const presenter = new ThemePresenter(memoryStorage(), true);
    await presenter.init();
    expect(presenter.getState()).toMatchObject({ choice: 'system', theme: 'dark' });
    presenter.setSystemIsDark(false);
    expect(presenter.getState().theme).toBe('light');
    expect(presenter.getState().palette).toBe(PALETTES.light);
  });

  it('keeps the choice on the device and ignores the device afterwards', async () => {
    const storage = memoryStorage();
    const presenter = new ThemePresenter(storage, false);
    await presenter.choose('dark');
    expect(presenter.getState()).toMatchObject({ choice: 'dark', theme: 'dark' });
    presenter.setSystemIsDark(false);
    expect(presenter.getState().theme).toBe('dark');

    const reopened = new ThemePresenter(storage, false);
    await reopened.init();
    expect(reopened.getState()).toMatchObject({ choice: 'dark', theme: 'dark' });
  });

  it('follows the device when the saved value is unknown or unreadable', async () => {
    const odd = new ThemePresenter(memoryStorage({ 'splatia.theme': 'purple' }), true);
    await odd.init();
    expect(odd.getState()).toMatchObject({ choice: 'system', theme: 'dark' });

    const broken = new ThemePresenter(
      { getItem: () => Promise.reject(new Error('locked')), setItem: async () => undefined },
      false,
    );
    await broken.init();
    expect(broken.getState()).toMatchObject({ choice: 'system', theme: 'light' });
  });
});
