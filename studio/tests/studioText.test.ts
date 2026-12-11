import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '@splatia/core';
import { studioText } from '../src/renderer/studioText';

afterEach(() => setLocale('en'));

describe('studioText', () => {
  it('has every English text in French too, translated', () => {
    const en = studioText();
    setLocale('fr');
    const fr = studioText();
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
    const same = (Object.keys(en) as (keyof typeof en)[]).filter(
      (key) => typeof en[key] === 'string' && en[key] === fr[key],
    );
    expect(same).toEqual([]);
  });

  it('gives the AZERTY keys first in French', () => {
    setLocale('fr');
    expect(studioText().helpLocked).toMatch(/^Se déplacer : Z Q S D/);
    expect(studioText().pointCloud('Salon', '1 234')).toBe(
      'Salon · 1 234 points · nuage de points, pas un modèle entraîné',
    );
  });
});
