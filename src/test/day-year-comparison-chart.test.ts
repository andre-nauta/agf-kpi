import { describe, expect, it } from 'vitest';
import { formatEuro } from '@/lib/chart-format';

describe('formatEuro voor vergelijkingsgrafieken', () => {
  it('gebruikt k voor positieve en negatieve duizendtallen', () => {
    expect(formatEuro(2000)).toBe('€ 2,0k');
    expect(formatEuro(-2000)).toBe('-€ 2,0k');
    expect(formatEuro(-4000)).toBe('-€ 4,0k');
  });

  it('behoudt kleine waarden en nul compact', () => {
    expect(formatEuro(500)).toBe('€ 500');
    expect(formatEuro(-500)).toBe('-€ 500');
    expect(formatEuro(0)).toBe('-');
  });
});
