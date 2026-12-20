import { describe, it, expect } from 'vitest';
import { isAllowedOrigin, corsHeaders } from './cors';

describe('isAllowedOrigin', () => {
  it.each([
    ['https://ldns.com', true],
    ['https://www.ldns.com', true],
    ['http://localhost:5173', true],
    ['http://localhost:4173', true],
    ['https://attacker.com', false],
    ['http://ldns.com', false], // http (not https) for the production host
    ['', true], // empty same-origin
    [null, true], // null = same-origin browser fetch; allowed
    ['chrome-extension://ehgkpjkmaichihneengcigkaoejmcofn', true], // published Chrome ID
    ['chrome-extension://caoebmdbbigeealihbnpofijebnoajpm', true], // dev Chrome ID
    ['chrome-extension://abcd', false],
    ['moz-extension://abcddcba-1234-4567-8012-aabbccddeeff', true],
    ['moz-extension://abcd-1234', false],
    ['moz-extension://abcddcba-1234-4567-8012-aabbccddeeff/path', false],
    ['null', false]
  ])('isAllowedOrigin(%j) = %s', (origin, expected) => {
    expect(isAllowedOrigin(origin)).toBe(expected);
  });
});

describe('corsHeaders', () => {
  it('echoes back an allowed origin', () => {
    const h = corsHeaders('https://ldns.com');
    expect(h['Access-Control-Allow-Origin']).toBe('https://ldns.com');
    expect(h['Vary']).toBe('Origin');
  });

  it('falls back to ldns.com for disallowed origin', () => {
    const h = corsHeaders('https://evil.com');
    expect(h['Access-Control-Allow-Origin']).toBe('https://ldns.com');
  });

  it('includes correct method/header allow-list', () => {
    const h = corsHeaders('https://ldns.com');
    expect(h['Access-Control-Allow-Methods']).toContain('GET');
    expect(h['Access-Control-Allow-Methods']).toContain('OPTIONS');
    expect(h['Access-Control-Allow-Headers']).toContain('Content-Type');
  });
});
