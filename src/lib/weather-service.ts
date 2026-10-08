import { DAYS, Day } from './kpi-types';
import {
  BARENDRECHT_COORDS,
  BARENDRECHT_TIMEZONE,
  DAY_INDEX,
  OPEN_METEO_ARCHIVE_URL,
  OPEN_METEO_FORECAST_URL,
  OpenMeteoArchiveResponse,
  WeatherDay,
  WeatherMap,
} from './weather-types';

/**
 * Bereken de exacte datum (YYYY-MM-DD) op basis van ISO-jaar, ISO-weeknummer en de dag.
 * Gebruikt het ISO 8601-feit dat week 1 altijd 4 januari bevat en maandag de eerste
 * dag van de week is.
 */
export function getDateFromWeekAndDay(year: number, week: number, day: Day): string {
  if (!Number.isFinite(year) || !Number.isFinite(week) || week < 1 || week > 53) return '';
  const dayIdx = DAY_INDEX[day]; // 0 = maandag .. 5 = zaterdag
  // 4 januari valt altijd in week 1.
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Dow = jan4.getUTCDay() || 7; // 1=ma .. 7=zo
  // Maandag van week 1.
  const week1Monday = new Date(jan4);
  week1Monday.setUTCDate(jan4.getUTCDate() - (jan4Dow - 1));
  // Doel = maandag van week 1 + (week-1) * 7 + dayIdx
  const target = new Date(week1Monday);
  target.setUTCDate(week1Monday.getUTCDate() + (week - 1) * 7 + dayIdx);
  const t = target.getTime();
  if (!Number.isFinite(t)) return '';
  return target.toISOString().slice(0, 10);
}

/** Bereken het canonieke ISO jaar + weeknummer voor een datum (YYYY-MM-DD). */
export function getIsoYearWeek(date: string): { year: number; week: number } {
  const [y, m, d] = date.split('-').map(Number);
  // Donderdag van de huidige week bepaalt het ISO-jaar.
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dow);
  const isoYear = dt.getUTCFullYear();
  const jan1 = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((dt.getTime() - jan1.getTime()) / 86400000 + 1) / 7);
  return { year: isoYear, week };
}

/** Hulpfunctie om alle (datum, year, week, day) te verzamelen voor handige koppeling. */
export interface DatedDayKey {
  date: string;
  year: number;
  week: number;
  day: Day;
}

export function buildDatedDayKeys(year: number, week: number): DatedDayKey[] {
  return DAYS.map(d => ({
    date: getDateFromWeekAndDay(year, week, d),
    year,
    week,
    day: d,
  }));
}

/** Bepaal de bounding range (min/max) uit een lijst datums. */
export function getDateRange(dates: string[]): { start: string; end: string } | null {
  if (!dates.length) return null;
  const sorted = [...dates].sort();
  return { start: sorted[0], end: sorted[sorted.length - 1] };
}

/** Voert de API-call uit naar Open-Meteo voor het bereik [start, end]. */
export async function fetchWeatherRange(
  start: string,
  end: string,
  signal?: AbortSignal,
): Promise<WeatherDay[]> {
  const params = new URLSearchParams({
    latitude: String(BARENDRECHT_COORDS.latitude),
    longitude: String(BARENDRECHT_COORDS.longitude),
    start_date: start,
    end_date: end,
    timezone: BARENDRECHT_TIMEZONE,
    daily: 'temperature_2m_max,precipitation_sum,weather_code',
  });
  const url = `${OPEN_METEO_ARCHIVE_URL}?${params.toString()}`;

  let resp: Response;
  try {
    resp = await fetch(url, { signal });
  } catch (err: any) {
    throw new Error(`Open-Meteo onbereikbaar: ${err?.message || 'netwerkfout'}`);
  }
  if (!resp.ok) {
    throw new Error(`Open-Meteo gaf status ${resp.status} (${resp.statusText})`);
  }
  let json: OpenMeteoArchiveResponse;
  try {
    json = (await resp.json()) as OpenMeteoArchiveResponse;
  } catch (err: any) {
    throw new Error(`Ongeldig antwoord van Open-Meteo: ${err?.message || 'parse-fout'}`);
  }
  if (json.error) {
    throw new Error(`Open-Meteo fout: ${json.reason || 'onbekend'}`);
  }
  return transformDailyResponse(json);
}

/** Zet de drie parallelle arrays uit het 'daily' object om naar één array objects. */
export function transformDailyResponse(resp: OpenMeteoArchiveResponse): WeatherDay[] {
  const d = resp.daily;
  if (!d || !Array.isArray(d.time)) return [];
  const out: WeatherDay[] = [];
  for (let i = 0; i < d.time.length; i++) {
    out.push({
      date: d.time[i],
      maxTemp: d.temperature_2m_max?.[i] ?? NaN,
      precipitation: d.precipitation_sum?.[i] ?? NaN,
      wmoCode: d.weather_code?.[i] ?? NaN,
    });
  }
  return out;
}

/** Hulp: array → lookup-map by date. */
export function toWeatherMap(days: WeatherDay[]): WeatherMap {
  const map: WeatherMap = {};
  for (const d of days) map[d.date] = d;
  return map;
}

/**
 * Haal in één API-call het weer op voor een lijst losse datums (bepaalt min/max range zelf).
 * Retourneert een lookup-map. Lege input → lege map (geen API-call).
 */
export async function fetchWeatherForDates(
  dates: string[],
  signal?: AbortSignal,
): Promise<WeatherMap> {
  const range = getDateRange(dates);
  if (!range) return {};
  const days = await fetchWeatherRange(range.start, range.end, signal);
  return toWeatherMap(days);
}

/** Ververs de actuele dag, drie historische dagen en drie forecastdagen. */
export async function refreshRecentWeather(signal?: AbortSignal): Promise<WeatherMap> {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: BARENDRECHT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const todayDate = new Date(`${today}T12:00:00Z`);
  const offsetDate = (offset: number) => {
    const date = new Date(todayDate);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };

  const historical = fetchWeatherRange(offsetDate(-3), offsetDate(-1), signal);
  const forecastParams = new URLSearchParams({
    latitude: String(BARENDRECHT_COORDS.latitude),
    longitude: String(BARENDRECHT_COORDS.longitude),
    start_date: offsetDate(0),
    end_date: offsetDate(3),
    timezone: BARENDRECHT_TIMEZONE,
    daily: 'temperature_2m_max,precipitation_sum,weather_code',
  });
  const forecast = fetch(`${OPEN_METEO_FORECAST_URL}?${forecastParams.toString()}`, { signal })
    .then(async (resp) => {
      if (!resp.ok) throw new Error(`Open-Meteo gaf status ${resp.status} (${resp.statusText})`);
      return transformDailyResponse((await resp.json()) as OpenMeteoArchiveResponse);
    });

  const [historicalDays, forecastDays] = await Promise.all([historical, forecast]);
  return toWeatherMap([...historicalDays, ...forecastDays]);
}
