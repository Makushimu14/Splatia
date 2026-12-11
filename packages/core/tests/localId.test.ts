import { describe, expect, it } from 'vitest';
import { createLocalId } from '../src/offline/model';

describe('createLocalId', () => {
  it('is a valid server clientId', () => {
    for (let i = 0; i < 200; i++) {
      expect(createLocalId()).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    }
  });

  it('is unique across many calls', () => {
    const ids = new Set(Array.from({ length: 5000 }, () => createLocalId()));
    expect(ids.size).toBe(5000);
  });

  it('is deterministic with injected time and randomness', () => {
    expect(createLocalId(() => 0, () => 36)).toBe('10-aaaaaaaaaaaaaaaa');
    // A random value of exactly 1 must not go past the alphabet.
    expect(createLocalId(() => 0.999999, () => 0)).toBe('0-9999999999999999');
  });
});
