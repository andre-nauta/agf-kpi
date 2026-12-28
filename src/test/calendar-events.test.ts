import { beforeEach, describe, expect, it } from 'vitest';
import { replaceAllEvents, getEventsForYear } from '@/lib/events-storage';
import { DAYS, getWeeksInYear } from '@/lib/kpi-types';
import type { EventItem } from '@/lib/events-types';

const event = (id: string, label: string, scope: EventItem['scope'], recurrence: EventItem['recurrence'] = 'once'): EventItem => ({
  id,
  label,
  icon: 'Star',
  bgColor: '#ffffff',
  textColor: '#000000',
  scope,
  recurrence,
});

describe('getEventsForYear', () => {
  beforeEach(() => {
    replaceAllEvents([]);
  });

  it('sorteert datumvoorkomens en toont week- en meerdaagse events één keer', () => {
    replaceAllEvents([
      event('yearly', 'Kerst', { kind: 'day', from: '2025-12-25' }, 'yearly'),
      event('week', 'Beursweek', { kind: 'week', year: 2026, week: 5, weeks: 2 }),
      event('multi', 'Meerdaags', { kind: 'day', from: '2026-03-10', to: '2026-03-12' }),
      event('new-year', 'Nieuwjaar', { kind: 'day', from: '2026-01-01' }),
    ]);

    const events = getEventsForYear(2026, getWeeksInYear(2026), DAYS);
    expect(events.map(item => item.event.id)).toEqual(['new-year', 'week', 'multi', 'yearly']);
    expect(events.find(item => item.event.id === 'week')?.date).toBe('2026-01-26');
    expect(events.find(item => item.event.id === 'week')?.dates).toHaveLength(12);
    expect(events.find(item => item.event.id === 'week')?.dates.at(-1)).toBe('2026-02-07');
    expect(events.find(item => item.event.id === 'multi')?.date).toBe('2026-03-10');
    expect(events.find(item => item.event.id === 'multi')?.dates).toEqual([
      '2026-03-10',
      '2026-03-11',
      '2026-03-12',
    ]);
    expect(events.find(item => item.event.id === 'yearly')?.date).toBe('2026-12-25');
    expect(events.find(item => item.event.id === 'yearly')?.dates).toEqual(['2026-12-25']);
  });
});
