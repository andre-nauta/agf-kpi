import { Day } from './kpi-types';

/** Day index in ISO week: maandag=0 .. zaterdag=5 (zondag=6, niet gebruikt). */
export const DAY_INDEX: Record<Day, number> = {
  maandag: 0,
  dinsdag: 1,
  woensdag: 2,
  donderdag: 3,
  vrijdag: 4,
  zaterdag: 5,
};

/** Eén dag aan weerdata zoals we het intern bewaren. */
export interface WeatherDay {
  /** ISO datum: 'YYYY-MM-DD' */
  date: string;
  /** Maximum temperatuur (°C) */
  maxTemp: number;
  /** Neerslag som (mm) */
  precipitation: number;
  /** WMO weather interpretation code */
  wmoCode: number;
}

/** Raw API response van Open-Meteo (alleen velden die we gebruiken). */
export interface OpenMeteoArchiveResponse {
  latitude: number;
  longitude: number;
  timezone: string;
  daily: {
    time: string[];
    temperature_2m_max: (number | null)[];
    precipitation_sum: (number | null)[];
    weather_code: (number | null)[];
  };
  error?: boolean;
  reason?: string;
}

/** Lookup-map: datum (YYYY-MM-DD) → WeatherDay. */
export type WeatherMap = Record<string, WeatherDay>;

export const BARENDRECHT_COORDS = { latitude: 51.85, longitude: 4.53 } as const;
export const BARENDRECHT_TIMEZONE = 'Europe/Amsterdam';
export const OPEN_METEO_ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';