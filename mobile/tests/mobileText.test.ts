import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '@splatia/core';
import { mobileText } from '../src/i18n/mobileText';

afterEach(() => setLocale('en'));

describe('mobileText', () => {
  it('has every English text in French too, translated', () => {
    const en = mobileText();
    setLocale('fr');
    const fr = mobileText();
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
    const same = (Object.keys(en) as (keyof typeof en)[]).filter(
      (key) => typeof en[key] === 'string' && en[key] === fr[key],
    );
    // Words that are the same in both languages.
    expect(same).toEqual(['photosTitle']);
  });

  it('agrees with the number of photos in French', () => {
    setLocale('fr');
    expect(mobileText().sendPhotos(1)).toBe('Envoyer 1 photo');
    expect(mobileText().sendPhotos(4)).toBe('Envoyer 4 photos');
    expect(mobileText().photoCount(0, 0)).toBe('0 photo · 0 avec GPS (facultatif)');
  });

  it('says where a deleted project disappears from', () => {
    setLocale('fr');
    expect(mobileText().deleteProjectBody(true)).toContain('de ce téléphone et du serveur');
    expect(mobileText().deleteProjectTitle('Salon')).toBe('Supprimer « Salon » ?');
  });
});
