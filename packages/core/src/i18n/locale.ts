/** Languages the apps are written in. */
export type Locale = 'en' | 'fr';

export const SUPPORTED_LOCALES: readonly Locale[] = ['en', 'fr'];

let current: Locale = 'en';

/**
 * The first of the user's languages (in their order of preference) that the apps speak;
 * English otherwise. Accepts tags such as "fr-FR", "fr_CA" or "en".
 */
export function pickLocale(preferred: readonly (string | null | undefined)[]): Locale {
  for (const tag of preferred) {
    const language = tag?.toLowerCase().split(/[-_]/)[0];
    const match = SUPPORTED_LOCALES.find((locale) => locale === language);
    if (match) return match;
  }
  return 'en';
}

/** Chosen once when an app starts, from the system's languages. */
export function setLocale(locale: Locale): void {
  current = locale;
}

export function getLocale(): Locale {
  return current;
}

/** Each app's texts, in every language: `const text = localized({ en, fr })`, then `text().title`. */
export function localized<T>(catalogs: Record<Locale, T>): () => T {
  return () => catalogs[current];
}

/** "1 photo" / "2 photos": in French, 0 and 1 take the singular. */
export function countLabel(
  locale: Locale,
  count: number,
  singular: string,
  plural: string,
): string {
  const one = locale === 'fr' ? count < 2 : count === 1;
  return `${count} ${one ? singular : plural}`;
}
