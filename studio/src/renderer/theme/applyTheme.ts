import type { KeyValueStorage, Palette, ThemeName } from '@splatia/core';

/** CSS custom properties for a palette: `accent` becomes `--accent`, `surfaceAlt` `--surface-alt`. */
export function paletteToCss(palette: Palette): Record<string, string> {
  const css: Record<string, string> = {};
  for (const [name, value] of Object.entries(palette)) {
    css[`--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`] = value;
  }
  return css;
}

/** Paints the window with a theme: the stylesheet only uses these variables. */
export function applyTheme(root: HTMLElement, theme: ThemeName, palette: Palette): void {
  for (const [name, value] of Object.entries(paletteToCss(palette))) {
    root.style.setProperty(name, value);
  }
  root.dataset['theme'] = theme;
  // Native parts (scroll bars, file picker button) follow the theme too.
  root.style.colorScheme = theme;
}

/** The renderer's own storage: the theme is not a secret, unlike the access token. */
export function browserStorage(storage: Storage): KeyValueStorage {
  return {
    getItem: async (key) => storage.getItem(key),
    setItem: async (key, value) => storage.setItem(key, value),
  };
}
