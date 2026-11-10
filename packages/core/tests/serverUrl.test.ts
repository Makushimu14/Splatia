import { describe, expect, it } from 'vitest';
import { InvalidServerUrlError, normalizeServerUrl } from '../src/serverUrl';

describe('normalizeServerUrl', () => {
  it.each([
    ['http://localhost:8000', 'http://localhost:8000'],
    ['  http://localhost:8000/  ', 'http://localhost:8000'],
    ['https://splatia.example.com/', 'https://splatia.example.com'],
    ['http://192.168.1.20:8000/api/', 'http://192.168.1.20:8000/api'],
    ['http://pc.tailnet.ts.net:8000/?x=1#top', 'http://pc.tailnet.ts.net:8000'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizeServerUrl(input)).toBe(expected);
  });

  it.each(['', '   ', 'localhost:8000', 'ftp://host', 'not a url'])('rejects %j', (input) => {
    expect(() => normalizeServerUrl(input)).toThrow(InvalidServerUrlError);
  });
});
