import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { PALETTES, type Palette, type ThemeName } from '@splatia/core';

interface Theme {
  name: ThemeName;
  palette: Palette;
}

const ThemeContext = createContext<Theme>({ name: 'light', palette: PALETTES.light });

/** Gives every screen below the colours of the chosen theme. */
export function ThemeProvider({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/** Styles made from the theme's colours, rebuilt only when the theme changes. */
export function useStyles<T>(make: (palette: Palette) => T): T {
  const { palette } = useTheme();
  return useMemo(() => make(palette), [make, palette]);
}
