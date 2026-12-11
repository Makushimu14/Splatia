import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClient } from '../src/apiClient';
import { coreText } from '../src/i18n/coreText';
import { countLabel, getLocale, localized, pickLocale, setLocale } from '../src/i18n/locale';
import { normalizeServerUrl } from '../src/serverUrl';
import { generationSummary } from '../src/studio/modelsPresenter';

const NBSP = ' ';

afterEach(() => setLocale('en'));

describe('pickLocale', () => {
  it('takes the first language the apps speak, in the user’s order', () => {
    expect(pickLocale(['fr-FR', 'en-US'])).toBe('fr');
    expect(pickLocale(['de-DE', 'fr_CA', 'en'])).toBe('fr');
    expect(pickLocale(['en-GB', 'fr-FR'])).toBe('en');
    expect(pickLocale(['FR'])).toBe('fr');
  });

  it('falls back to English', () => {
    expect(pickLocale(['de-DE', 'ja'])).toBe('en');
    expect(pickLocale([])).toBe('en');
    expect(pickLocale([null, undefined, ''])).toBe('en');
  });
});

describe('locale', () => {
  it('starts in English and follows the chosen language', () => {
    expect(getLocale()).toBe('en');
    const text = localized({ en: 'Projects', fr: 'Projets' });
    expect(text()).toBe('Projects');
    setLocale('fr');
    expect(text()).toBe('Projets');
  });

  it('counts with each language’s plural rule', () => {
    expect([0, 1, 2].map((n) => countLabel('en', n, 'photo', 'photos'))).toEqual([
      '0 photos',
      '1 photo',
      '2 photos',
    ]);
    expect([0, 1, 2].map((n) => countLabel('fr', n, 'photo', 'photos'))).toEqual([
      '0 photo',
      '1 photo',
      '2 photos',
    ]);
  });
});

describe('French texts', () => {
  it('agree with the number of photos', () => {
    setLocale('fr');
    expect(coreText().photosSent(1)).toBe('1 photo envoyée');
    expect(coreText().photosSent(3)).toBe('3 photos envoyées');
    expect(coreText().photosNotSent(2)).toBe('2 photos n’ont pas pu être envoyées');
    expect(coreText().photosSavedOnPhone(1)).toBe(
      '1 photo enregistrée sur le téléphone, prête à l’envoi',
    );
  });

  it('describe a generation in progress', () => {
    setLocale('fr');
    expect(
      generationSummary({
        id: 'j',
        projectId: 'p',
        status: 'running',
        progress: 0.4,
        quality: 'fast',
      }),
    ).toBe(`Génération en cours (aperçu rapide)… 40${NBSP}%`);
    expect(
      generationSummary({ id: 'j', projectId: 'p', status: 'failed', progress: 0.2, error: 'x' }),
    ).toBe(`La dernière génération a échoué${NBSP}: x`);
  });

  it('reach the errors of the server client and the address check', async () => {
    setLocale('fr');
    expect(() => normalizeServerUrl('')).toThrow('L’adresse du serveur est vide');
    const offline = vi.fn(async () => {
      throw new Error('Network request failed');
    });
    const client = new ApiClient({ serverUrl: 'http://srv', apiToken: 't' }, offline);
    await expect(client.listProjects()).rejects.toThrow(
      `Impossible de joindre le serveur${NBSP}: Network request failed`,
    );
  });

  it('exist for every text the English version has', () => {
    const en = coreText();
    setLocale('fr');
    const fr = coreText();
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      if (typeof en[key] === 'string') expect(fr[key]).not.toBe(en[key]);
    }
  });
});
