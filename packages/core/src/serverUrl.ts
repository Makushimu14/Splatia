import { coreText } from './i18n/coreText';

export class InvalidServerUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidServerUrlError';
  }
}

/**
 * Validates and normalizes the address of Splatia Cloud:
 * trims spaces, requires http(s), removes the trailing slash and any query/hash.
 */
export function normalizeServerUrl(input: string): string {
  const trimmed = input.trim();
  if (trimmed === '') {
    throw new InvalidServerUrlError(coreText().addressEmpty);
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new InvalidServerUrlError(coreText().invalidServerAddress(trimmed));
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new InvalidServerUrlError(coreText().addressScheme);
  }

  const path = url.pathname.replace(/\/+$/, '');
  return `${url.protocol}//${url.host}${path}`;
}
