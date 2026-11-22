// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { gzipAvailable, gzipString, gunzipToString, isGzip } from '../lib/gzip-file';

const maybeIt = gzipAvailable() ? it : it.skip;

describe('gzip-file', () => {
  maybeIt('roundtrip: comprimeren en terug lezen geeft dezelfde tekst', async () => {
    const text = JSON.stringify({
      v: 9,
      weekData: { '2025-W23': [2025, 23, [[1, 3.99], [0, 0]], 1, 3.99] },
    });
    const gz = await gzipString(text);
    const round = await gunzipToString(gz);
    expect(round).toBe(text);
  });

  maybeIt('gzip-bytes beginnen met het gzip magic number (1f 8b)', async () => {
    const gz = await gzipString('hallo');
    expect(isGzip(gz)).toBe(true);
  });

  it('gewone JSON-tekst wordt niet als gzip herkend', () => {
    const bytes = new TextEncoder().encode('{"v":9,"weekData":{}}');
    expect(isGzip(bytes)).toBe(false);
  });

  it('lege of korte input is geen gzip', () => {
    expect(isGzip(new Uint8Array(0))).toBe(false);
    expect(isGzip(new Uint8Array([0x1f]))).toBe(false);
  });

  maybeIt('repetitieve JSON wordt sterk kleiner (verwachting: meer dan 70%)', async () => {
    const rows: string[] = [];
    for (let i = 0; i < 2000; i++) {
      rows.push(`["${9000000 + i}",4.59,[[1,3.99],[0,0],[0,0],[0,0],[0,0],[0,0]],1,3.99]`);
    }
    const json = JSON.stringify({ articleData: rows });
    const gz = await gzipString(json);
    expect(gz.length).toBeLessThan(json.length * 0.3);
  });
});
