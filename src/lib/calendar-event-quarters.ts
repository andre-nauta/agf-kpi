import type { DatedEvent } from '@/lib/events-storage';

export const EVENT_QUARTER_LABELS = ['jan – mrt', 'apr – jun', 'jul – sep', 'okt – dec'];

export interface EventQuarter {
  label: string;
  events: DatedEvent[];
}

export function getEventQuarters(events: DatedEvent[]): EventQuarter[] {
  return EVENT_QUARTER_LABELS.map((label, quarter) => ({
    label,
    events: events.filter(({ date }) => Math.floor((Number(date.slice(5, 7)) - 1) / 3) === quarter),
  }));
}
