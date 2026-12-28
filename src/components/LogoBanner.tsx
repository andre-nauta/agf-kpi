import boonsLogo from '@/assets/boons-markt-logo.png';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { CloudCog, PenLine, X } from 'lucide-react';
import { toast } from 'sonner';
import { AppMenu } from './AppMenu';
import { PagePdfButton } from './PagePdfButton';
import { refreshRecentWeather } from '@/lib/weather-service';
import { mergeWeather } from '@/lib/weather-storage';
import { AVAILABLE_WEATHER_ICONS, getWmoDetails } from '@/lib/weather-wmo-storage';
import { getContrastColor, getTemperatureColor } from '@/lib/weather-colors-storage';
import type { WeatherMap } from '@/lib/weather-types';

const DAY_NAMES = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const MONTH_NAMES = ['jan.', 'feb.', 'mrt.', 'apr.', 'mei', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.'];

function formatWeatherDate(date: string) {
  const parsed = new Date(`${date}T12:00:00Z`);
  return `${DAY_NAMES[parsed.getUTCDay()]} ${parsed.getUTCDate()} ${MONTH_NAMES[parsed.getUTCMonth()]}`;
}

function WeatherSyncToast({ weather, toastId }: { weather: WeatherMap; toastId: string | number }) {
  const days = Object.values(weather).sort((a, b) => a.date.localeCompare(b.date));
  const forecastStart = Math.max(0, days.length - 3);

  return (
    <div className="w-[min(92vw,25rem)] rounded-lg border bg-card p-3 text-card-foreground shadow-lg">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">Weerdata bijgewerkt</p>
          <p className="text-xs text-muted-foreground">3 dagen terug, vandaag en 3 dagen vooruit</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-1 -mt-1 h-7 w-7 shrink-0"
          aria-label="Melding sluiten"
          title="Melding sluiten"
          onClick={() => toast.dismiss(toastId)}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-col gap-1">
        {days.map((day, index) => {
          const details = getWmoDetails(day.wmoCode);
          const Icon = AVAILABLE_WEATHER_ICONS[details.icon];
          const isForecast = index >= forecastStart;
          const temperature = Number.isFinite(day.maxTemp) ? day.maxTemp : null;
          const temperatureColor = temperature === null ? 'hsl(var(--muted))' : getTemperatureColor(temperature);
          const textColor = temperature === null ? 'hsl(var(--muted-foreground))' : getContrastColor(temperatureColor);

          return (
            <div key={day.date}>
              {index === forecastStart && (
                <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Verwachting
                </p>
              )}
              <div
                className="grid grid-cols-[3.5rem_1.5rem_3rem_1fr_auto] items-center gap-2 rounded-md px-2 py-1 text-xs"
                style={{ backgroundColor: temperatureColor, color: textColor }}
              >
                <span className="font-medium capitalize">{formatWeatherDate(day.date)}</span>
                <Icon aria-hidden="true" />
                <span className="text-2xl font-bold leading-none tabular-nums">
                  {temperature === null ? '—' : `${Math.round(temperature)}°`}
                </span>
                <span className="truncate opacity-90">{details.description}</span>
                <span className="font-medium tabular-nums">
                  {Number.isFinite(day.precipitation) ? `${day.precipitation.toFixed(1)} mm` : '—'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LogoBanner() {
  const [syncing, setSyncing] = useState(false);

  const handleWeatherSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const weather = await refreshRecentWeather();
      mergeWeather(weather);
      toast.custom((toastId) => <WeatherSyncToast weather={weather} toastId={toastId} />, { duration: Infinity });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Weerdata bijwerken mislukt.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="container mx-auto max-w-6xl flex items-center justify-between px-4 py-1.5">
      <div className="flex items-center gap-2">
        <img src={boonsLogo} alt="Boon's Markt" className="h-7 w-auto" />
        <span className="text-sm font-medium tracking-tight text-foreground">Barendrecht</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Link to="/invoer" aria-label="Naar gegevens invoer">
          <Button variant="ghost" size="icon" className="h-7 w-7" title="Gegevens invoer">
            <PenLine className="h-4 w-4" />
          </Button>
        </Link>
        <PagePdfButton />
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          title="Weerdata synchroniseren"
          aria-label="Weerdata synchroniseren"
          onClick={handleWeatherSync}
          disabled={syncing}
        >
          <CloudCog className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
        </Button>
        <AppMenu />
      </div>
    </div>
  );
}
