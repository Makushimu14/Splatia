import { StatefulPresenter } from '../presenter';
import type { KeyValueStorage } from '../settingsRepository';

/** What the user picks in the settings: follow the device, or always light / dark. */
export type ThemeChoice = 'system' | 'light' | 'dark';
export type ThemeName = 'light' | 'dark';

export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

/** Colours of one theme, shared by the phone app and the studio. */
export interface Palette {
  /** Behind everything. */
  background: string;
  /** Cards and panels. */
  surface: string;
  /** Inputs, selected tabs, placeholders. */
  surfaceAlt: string;
  border: string;
  text: string;
  muted: string;
  /** Filled buttons (white text on it). */
  primary: string;
  /** Violet text and outlines on the background. */
  primaryText: string;
  /** Splatia's magenta, for highlights (counts, progress). */
  accent: string;
  onPrimary: string;
  success: string;
  warning: string;
  error: string;
}

/** Violet / magenta, like the coloured splats of a model. */
export const PALETTES: Record<ThemeName, Palette> = {
  light: {
    background: '#f6f4fb',
    surface: '#ffffff',
    surfaceAlt: '#eee9f8',
    border: '#ddd5ec',
    text: '#1a1523',
    muted: '#6b6478',
    primary: '#7c4dff',
    primaryText: '#5b2ee0',
    accent: '#c2189f',
    onPrimary: '#ffffff',
    success: '#1b7f47',
    warning: '#a95a00',
    error: '#c62828',
  },
  dark: {
    background: '#121018',
    surface: '#1c1924',
    surfaceAlt: '#272232',
    border: '#383047',
    text: '#eeeaf6',
    muted: '#a39db3',
    primary: '#7c4dff',
    primaryText: '#b69cff',
    accent: '#f062ff',
    onPrimary: '#ffffff',
    success: '#4cc985',
    warning: '#f0a63c',
    error: '#ff6b6b',
  },
};

/** The theme to show; an unknown system setting counts as light. */
export function resolveTheme(
  choice: ThemeChoice,
  systemIsDark: boolean | null | undefined,
): ThemeName {
  if (choice !== 'system') return choice;
  return systemIsDark ? 'dark' : 'light';
}

const STORAGE_KEY = 'splatia.theme';

function isChoice(value: unknown): value is ThemeChoice {
  return THEME_CHOICES.includes(value as ThemeChoice);
}

export interface ThemeState {
  choice: ThemeChoice;
  theme: ThemeName;
  palette: Palette;
}

/** The chosen theme, kept on the device, and the colours it gives right now. */
export class ThemePresenter extends StatefulPresenter<ThemeState> {
  private systemIsDark: boolean | null;

  constructor(
    private readonly storage: KeyValueStorage,
    systemIsDark: boolean | null = null,
  ) {
    super(ThemePresenter.stateFor('system', systemIsDark));
    this.systemIsDark = systemIsDark;
  }

  private static stateFor(choice: ThemeChoice, systemIsDark: boolean | null): ThemeState {
    const theme = resolveTheme(choice, systemIsDark);
    return { choice, theme, palette: PALETTES[theme] };
  }

  /** Reads the saved choice; a missing or unreadable one means "follow the device". */
  async init(): Promise<void> {
    let saved: string | null = null;
    try {
      saved = await this.storage.getItem(STORAGE_KEY);
    } catch {
      // keep following the device
    }
    if (isChoice(saved)) this.update(ThemePresenter.stateFor(saved, this.systemIsDark));
  }

  async choose(choice: ThemeChoice): Promise<void> {
    this.update(ThemePresenter.stateFor(choice, this.systemIsDark));
    await this.storage.setItem(STORAGE_KEY, choice);
  }

  /** The device switched between light and dark (only matters when following it). */
  setSystemIsDark(systemIsDark: boolean | null): void {
    this.systemIsDark = systemIsDark;
    this.update(ThemePresenter.stateFor(this.getState().choice, systemIsDark));
  }
}
