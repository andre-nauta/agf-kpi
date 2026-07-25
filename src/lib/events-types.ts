import {
  Egg, Flag, Bike, GraduationCap, PartyPopper, Church, Star,
  AlertTriangle, Sun, Snowflake, Gift, Heart, Sparkles, Flame,
  CalendarDays, Music, Trophy, Umbrella, TreePine, Cake,
} from 'lucide-react';

export const EVENT_ICONS = {
  Egg, Flag, Bike, GraduationCap, PartyPopper, Church, Star,
  AlertTriangle, Sun, Snowflake, Gift, Heart, Sparkles, Flame,
  CalendarDays, Music, Trophy, Umbrella, TreePine, Cake,
} as const;

export type EventIconName = keyof typeof EVENT_ICONS;

export type EventScope =
  | { kind: 'day'; from: string; to?: string }         // YYYY-MM-DD
  | { kind: 'week'; year: number | 'any'; week: number; weeks?: number };

export interface EventItem {
  id: string;
  label: string;
  icon: EventIconName;
  bgColor: string;   // hex
  textColor: string; // hex
  note?: string;
  scope: EventScope;
  recurrence: 'once' | 'yearly';
}

export function newEventId(): string {
  return 'ev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}