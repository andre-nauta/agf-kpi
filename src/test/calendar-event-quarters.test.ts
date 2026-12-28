import { describe, expect, it } from 'vitest';
import { getEventQuarters } from '@/lib/calendar-event-quarters';
import type { DatedEvent } from '@/lib/events-storage';

const dated = (id: string, date: string): DatedEvent => ({
  date,
  dates: [date],
  event: {
    id,
    label: id,
    icon: 'Star',
    bgColor: '#ffffff',
    textColor: '#000000',
    scope: { kind: 'day', from: date },
    recurrence: 'once',
  },
});

describe('getEventQuarters', () => {
  it('plaatst events in hun tijdskwartaal en behoudt lege kolommen', () => {
    const quarters = getEventQuarters([
      dated('december', '2026-12-25'),
      dated('juni', '2026-06-15'),
      dated('januari', '2026-01-01'),
      dated('juli', '2026-07-15'),
    ]);

    expect(quarters.map(quarter => quarter.label)).toEqual(['jan – mrt', 'apr – jun', 'jul – sep', 'okt – dec']);
    expect(quarters[0].events.map(item => item.event.id)).toEqual(['januari']);
    expect(quarters[1].events.map(item => item.event.id)).toEqual(['juni']);
    expect(quarters[2].events.map(item => item.event.id)).toEqual(['juli']);
    expect(quarters[3].events.map(item => item.event.id)).toEqual(['december']);

    const sparse = getEventQuarters([dated('januari', '2026-01-01'), dated('december', '2026-12-25')]);
    expect(sparse).toHaveLength(4);
    expect(sparse[1].events).toEqual([]);
    expect(sparse[2].events).toEqual([]);
  });
});
