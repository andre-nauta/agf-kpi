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
export const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

/** WMO weather interpretation code → Nederlandse beschrijving. */
export const WMO_DESCRIPTIONS: Record<number, string> = {
  0: 'Helder',
  1: 'Overwegend helder',
  2: 'Gedeeltelijk bewolkt',
  3: 'Bewolkt',
  45: 'Mist',
  48: 'IJsmist',
  51: 'Lichte motregen',
  53: 'Matige motregen',
  55: 'Dichte motregen',
  56: 'Lichte ijzelmotregen',
  57: 'Matige ijzelmotregen',
  61: 'Lichte regen',
  63: 'Matige regen',
  65: 'Zware regen',
  66: 'Lichte ijzelregen',
  67: 'Matige ijzelregen',
  71: 'Lichte sneeuwval',
  73: 'Matige sneeuwval',
  75: 'Zware sneeuwval',
  77: 'Sneeuwkorrels',
  80: 'Lichte regenbuien',
  81: 'Matige regenbuien',
  82: 'Zware regenbuien',
  85: 'Lichte sneeuwbuien',
  86: 'Zware sneeuwbuien',
  95: 'Onweer',
  96: 'Onweer met hagel',
  99: 'Zwaar onweer met hagel',
};
