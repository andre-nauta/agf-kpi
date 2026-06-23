import { useEffect, useMemo, useState } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '@/components/ui/select';
import { Cloud, RefreshCw, Settings2, RotateCcw, AlertCircle, FileText, Info } from 'lucide-react';
import { toast } from 'sonner';
import { DAYS, DAY_LABELS, Day } from '@/lib/kpi-types';
import { getWeekData } from '@/lib/kpi-storage';
import {
  fetchWeatherForDates,
  getDateFromWeekAndDay,
  getIsoYearWeek,
} from '@/lib/weather-service';
import {
  getAllWeather,
  mergeWeather,
} from '@/lib/weather-storage';
import { WeatherMap } from '@/lib/weather-types';
import { repairWeekLabels, countMislabeledWeeks } from '@/lib/week-label-repair';
import {
  getTemperatureColors,
  saveTemperatureColors,
  getTemperatureColor,
  getContrastColor,
  DEFAULT_TEMPERATURE_COLORS,
  EXTRAPOLATED_TEMPS,
} from '@/lib/weather-colors-storage';
import {
  getWmoCustomizations,
  saveWmoCustomizations,
  updateWmoCode,
  getWmoDetails,
  AVAILABLE_WEATHER_ICONS,
  DEFAULT_WMO_DATA,
  WeatherIconName
} from '@/lib/weather-wmo-storage';

interface RowInfo {
  date: string;
  year: number;
  week: number;
  day: Day;
  omzet: number;
}

function collectDaysWithOmzet(): RowInfo[] {
  const raw = localStorage.getItem('kpi-data');
  if (!raw) return [];
  let parsed: Record<string, any> = {};
  try { parsed = JSON.parse(raw); } catch { return []; }
  const rows: RowInfo[] = [];
  for (const key of Object.keys(parsed)) {
    const wk = parsed[key];
    if (!wk || typeof wk.year !== 'number' || typeof wk.week !== 'number') continue;
    const wd = getWeekData(wk.year, wk.week);
    for (const day of DAYS) {
      const omzet = wd.days[day]?.omzet || 0;
      if (omzet > 0) {
        rows.push({
          date: getDateFromWeekAndDay(wk.year, wk.week, day),
          year: wk.year,
          week: wk.week,
          day,
          omzet,
        });
      }
    }
  }
  // Dedupe per datum: sommige weken zijn in storage verkeerd gelabeld
  // (bv. 2025 W53..W65 die feitelijk 2026 W1..W13 zijn). Kies per datum
  // de rij waarvan (year, week) overeenkomt met de canonieke ISO-week.
  const byDate = new Map<string, RowInfo>();
  for (const r of rows) {
    const iso = getIsoYearWeek(r.date);
    const isCanonical = iso.year === r.year && iso.week === r.week;
    const existing = byDate.get(r.date);
    if (!existing) {
      byDate.set(r.date, r);
    } else {
      const existingIso = getIsoYearWeek(existing.date);
      const existingCanonical =
        existingIso.year === existing.year && existingIso.week === existing.week;
      if (isCanonical && !existingCanonical) byDate.set(r.date, r);
    }
  }
  const out = Array.from(byDate.values());
  out.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

const Weer = () => {
  const [weather, setWeather] = useState<WeatherMap>({});
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);

  // States for customizable temperature colors and WMO customizations
  const [colors, setColors] = useState<Record<number, string>>({});
  const [wmoCustoms, setWmoCustoms] = useState<Record<number, { description: string; icon: WeatherIconName }>>({});
  const [activeTab, setActiveTab] = useState('data');

  useEffect(() => { 
    setWeather(getAllWeather()); 
    setColors(getTemperatureColors());
    setWmoCustoms(getWmoCustomizations());
  }, [tick]);

  const rows = useMemo(() => collectDaysWithOmzet(), [tick]);

  const missingDates = useMemo(
    () => rows.filter(r => !weather[r.date]).map(r => r.date),
    [rows, weather],
  );

  const mislabeled = useMemo(() => countMislabeledWeeks(), [tick]);

  const handleRepair = () => {
    if (!mislabeled) {
      toast.info('Geen verkeerd gelabelde weken gevonden.');
      return;
    }
    if (!confirm(
      `Er zijn ${mislabeled} weken met een fout (jaar, week) label ` +
      `(bv. 2025 W53..W65 die feitelijk 2026 W1..W13 zijn).\n\n` +
      `Hernoemen naar canoniek ISO label. Bij dubbele entries wordt de foutieve ` +
      `verwijderd. Doorgaan?`
    )) return;
    const r = repairWeekLabels();
    toast.success(
      `Reparatie klaar: ${r.renamed} hernoemd, ${r.droppedDuplicate} duplicaten verwijderd.`
    );
    setTick(t => t + 1);
  };

  const handleFetchMissing = async () => {
    if (!missingDates.length) {
      toast.info('Geen ontbrekende datums — alles is al opgehaald.');
      return;
    }
    setLoading(true);
    try {
      const map = await fetchWeatherForDates(missingDates);
      const added = mergeWeather(map);
      toast.success(`${added} nieuwe dagen opgehaald van Open-Meteo.`);
      setTick(t => t + 1);
    } catch (err: any) {
      toast.error(err?.message || 'Ophalen mislukt');
    } finally {
      setLoading(false);
    }
  };

  const handleFetchAll = async () => {
    if (!rows.length) {
      toast.info('Geen omzetdagen om weerdata voor op te halen.');
      return;
    }
    setLoading(true);
    try {
      const map = await fetchWeatherForDates(rows.map(r => r.date));
      mergeWeather(map);
      toast.success(`Weerdata ververst (${Object.keys(map).length} dagen).`);
      setTick(t => t + 1);
    } catch (err: any) {
      toast.error(err?.message || 'Ophalen mislukt');
    } finally {
      setLoading(false);
    }
  };

  // Temperature color settings handlers
  const handleColorChange = (temp: number, hex: string) => {
    const updatedColors = { ...colors, [temp]: hex };
    setColors(updatedColors);
    saveTemperatureColors(updatedColors);
    setTick(t => t + 1);
  };

  const handleResetColors = () => {
    if (confirm('Weet u zeker dat u alle temperaturen wilt herstellen naar de standaardkleuren?')) {
      setColors(DEFAULT_TEMPERATURE_COLORS);
      saveTemperatureColors(DEFAULT_TEMPERATURE_COLORS);
      setTick(t => t + 1);
      toast.success('Kleurinstellingen hersteld!');
    }
  };

  // WMO customizations handlers
  const handleWmoDescriptionChange = (code: number, value: string) => {
    const item = wmoCustoms[code] || { description: '', icon: 'HelpCircle' };
    updateWmoCode(code, value, item.icon);
    setWmoCustoms(getWmoCustomizations());
    setTick(t => t + 1);
  };

  const handleWmoIconChange = (code: number, iconName: WeatherIconName) => {
    const item = wmoCustoms[code] || { description: '', icon: 'HelpCircle' };
    updateWmoCode(code, item.description, iconName);
    setWmoCustoms(getWmoCustomizations());
    setTick(t => t + 1);
  };

  const handleResetWmo = () => {
    if (confirm('Weet u zeker dat u alle WMO-code instellingen (verklaringen en icoontjes) wilt herstellen naar de standaardwaarden?')) {
      saveWmoCustomizations(DEFAULT_WMO_DATA);
      setWmoCustoms(DEFAULT_WMO_DATA);
      setTick(t => t + 1);
      toast.success('WMO instellingen hersteld!');
    }
  };

  // Sorted temperature entries for rendering
  const temperatureEntries = useMemo(() => {
    return Object.entries(colors)
      .map(([temp, hex]) => ({
        temp: Number(temp),
        hex
      }))
      .sort((a, b) => a.temp - b.temp);
  }, [colors]);

  // Sorted WMO entries for rendering
  const wmoEntries = useMemo(() => {
    return Object.entries(wmoCustoms)
      .map(([code, details]) => ({
        code: Number(code),
        description: details.description,
        iconName: details.icon
      }))
      .sort((a, b) => a.code - b.code);
  }, [wmoCustoms]);

  // Helper helper to render custom weather icon
  const renderWeatherIcon = (iconName: WeatherIconName, className: string = "h-4 w-4") => {
    const IconComp = AVAILABLE_WEATHER_ICONS[iconName] || AVAILABLE_WEATHER_ICONS.HelpCircle;
    return <IconComp className={className} />;
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-3 py-2 flex items-center justify-between gap-2">
          <NavBar />
          <AppMenu />
        </div>
      </header>
      <main className="container mx-auto px-3 py-3 space-y-3">
        <LogoBanner />
        
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid grid-cols-3 w-full max-w-lg h-9 p-1">
            <TabsTrigger value="data" className="text-xs font-bold gap-2">
              <Cloud className="h-3.5 w-3.5" /> Weergegevens
            </TabsTrigger>
            <TabsTrigger value="settings" className="text-xs font-bold gap-2">
              <Settings2 className="h-3.5 w-3.5" /> Kleurgradiënt
            </TabsTrigger>
            <TabsTrigger value="wmo" className="text-xs font-bold gap-2">
              <FileText className="h-3.5 w-3.5" /> WMO Codes
            </TabsTrigger>
          </TabsList>

          <TabsContent value="data" className="space-y-3 animate-in fade-in duration-200">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Cloud className="h-4 w-4" /> Weerdata Barendrecht
                </CardTitle>
                <CardDescription className="text-xs">
                  Hieronder vindt u de weersomstandigheden per dag. De temperatuurcellen zijn ingekleurd volgens de gradiëntinstellingen.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Button size="sm" onClick={handleFetchMissing} disabled={loading}>
                    <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
                    Ontbrekende ophalen ({missingDates.length})
                  </Button>
                  <Button size="sm" variant="outline" onClick={handleFetchAll} disabled={loading}>
                    Alles verversen ({rows.length})
                  </Button>
                  <Button
                    size="sm"
                    variant={mislabeled ? 'destructive' : 'outline'}
                    onClick={handleRepair}
                    disabled={loading}
                  >
                    Repareer week-labels ({mislabeled})
                  </Button>
                  <span className="text-muted-foreground">
                    Opgeslagen: {Object.keys(weather).length} dagen
                  </span>
                </div>

                <div className="overflow-auto border rounded-md max-h-[70vh]">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 sticky top-0 z-20">
                      <tr className="text-left">
                        <th className="px-2 py-1.5 font-medium bg-muted">Datum</th>
                        <th className="px-2 py-1.5 font-medium bg-muted">Jr/Wk</th>
                        <th className="px-2 py-1.5 font-medium bg-muted">Dag</th>
                        <th className="px-2 py-1.5 font-medium text-right bg-muted">Omzet</th>
                        <th className="px-2 py-1.5 font-medium text-center bg-muted w-24">Max °C</th>
                        <th className="px-2 py-1.5 font-medium text-right bg-muted">Neerslag mm</th>
                        <th className="px-2 py-1.5 font-medium text-right bg-muted">WMO</th>
                        <th className="px-2 py-1.5 font-medium bg-muted w-36">Weerbeeld</th>
                        <th className="px-2 py-1.5 font-medium bg-muted">Verklaring</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(r => {
                        const w = weather[r.date];
                        const hasTemp = w && !isNaN(w.maxTemp);
                        const cellBg = hasTemp ? getTemperatureColor(w.maxTemp) : 'transparent';
                        const cellText = hasTemp ? getContrastColor(cellBg) : 'inherit';
                        const wmoDetails = w ? getWmoDetails(w.wmoCode) : null;

                        return (
                          <tr key={r.date} className="border-t border-border/50 hover:bg-muted/30">
                            <td className="px-2 py-1.5 font-mono">{r.date}</td>
                            <td className="px-2 py-1.5 text-muted-foreground">{r.year} W{r.week}</td>
                            <td className="px-2 py-1.5">{DAY_LABELS[r.day]}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums">
                              {(r.omzet / 1000).toFixed(1)}k
                            </td>
                            {/* Dynamically styled Temp cell with gradient color background */}
                            <td 
                              className="px-2 py-1.5 text-center font-bold font-mono transition-colors"
                              style={{ 
                                backgroundColor: cellBg, 
                                color: cellText 
                              }}
                            >
                              {hasTemp ? `${w.maxTemp.toFixed(1)}°` : '—'}
                            </td>
                            <td className="px-2 py-1.5 text-right tabular-nums">
                              {w ? w.precipitation.toFixed(1) : '—'}
                            </td>
                            <td className="px-2 py-1.5 text-right tabular-nums">
                              {w ? w.wmoCode : '—'}
                            </td>
                            <td className="px-2 py-1.5 font-medium align-middle">
                              {wmoDetails ? (
                                <div className="flex items-center gap-2">
                                  <div className="text-primary/80 bg-primary/5 p-1 rounded">
                                    {renderWeatherIcon(wmoDetails.icon, "h-4 w-4")}
                                  </div>
                                  <span className="font-semibold">{wmoDetails.icon}</span>
                                </div>
                              ) : '—'}
                            </td>
                            <td className="px-2 py-1.5">
                              {wmoDetails ? wmoDetails.description : '—'}
                            </td>
                          </tr>
                        );
                      })}
                      {!rows.length && (
                        <tr>
                          <td colSpan={9} className="px-2 py-4 text-center text-muted-foreground">
                            Nog geen omzetdagen gevonden.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="settings" className="space-y-3 animate-in fade-in duration-200">
            <Card>
              <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0 flex-wrap gap-4">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Settings2 className="h-4 w-4" /> Temperatuur Gradiënt Instellingen
                  </CardTitle>
                  <CardDescription className="text-xs max-w-2xl mt-1">
                    Configureer hexcodes per graad celcius (-10°C tot +35°C). Deze kleuren worden live gebruikt als achtergrond bij temperatuurweergaven in de applicatie.
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={handleResetColors} className="text-xs h-8 gap-1.5">
                  <RotateCcw className="h-3.5 w-3.5" /> Standaard herstellen
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Visual Gradient Bar Preview */}
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Gradiënt Verloop Preview</span>
                  <div className="flex w-full h-8 rounded-lg overflow-hidden border shadow-sm">
                    {temperatureEntries.map(({ temp, hex }) => (
                      <div 
                        key={temp} 
                        className="flex-1 transition-colors relative group"
                        style={{ backgroundColor: hex }}
                        title={`${temp}°C: ${hex}`}
                      >
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 bg-black text-white text-[9px] px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none mb-1 whitespace-nowrap z-50">
                          {temp}°C ({hex})
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between text-[10px] text-muted-foreground font-mono font-bold px-1">
                    <span>-10°C</span>
                    <span>0°C</span>
                    <span>10°C</span>
                    <span>20°C</span>
                    <span>30°C</span>
                    <span>35°C</span>
                  </div>
                </div>

                {/* Grid of Inputs */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 pt-2 max-h-[50vh] overflow-y-auto pr-1 border-t">
                  {temperatureEntries.map(({ temp, hex }) => {
                    const isExtrapolated = EXTRAPOLATED_TEMPS.has(temp);
                    const contrastText = getContrastColor(hex);

                    return (
                      <div 
                        key={temp} 
                        className="p-2 border rounded-lg bg-card/50 flex flex-col gap-1.5 shadow-sm hover:border-muted-foreground/30 transition-all"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-sm">{temp}°C {isExtrapolated && '*'}</span>
                          {/* Colored Swatch with dynamic text color based on contrast */}
                          <div 
                            className="w-8 h-5 rounded-md border border-black/10 flex items-center justify-center font-bold font-mono text-[9px] shadow-inner select-none transition-colors"
                            style={{ 
                              backgroundColor: hex,
                              color: contrastText
                            }}
                          >
                            T
                          </div>
                        </div>

                        {/* Interactive Hex Code and color picker wrapper */}
                        <div className="flex gap-1.5">
                          <div className="relative flex-1">
                            <Input
                              type="text"
                              value={hex}
                              onChange={(e) => handleColorChange(temp, e.target.value)}
                              className="h-7 text-[11px] font-mono pl-1.5 pr-1 py-1"
                              placeholder="#000000"
                              maxLength={7}
                            />
                          </div>
                          {/* Native color picker */}
                          <input
                            type="color"
                            value={hex.startsWith('#') && hex.length === 7 ? hex : '#000000'}
                            onChange={(e) => handleColorChange(temp, e.target.value)}
                            className="w-7 h-7 p-0 border rounded cursor-pointer shrink-0"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                
                <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 pt-2 border-t">
                  <AlertCircle className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>* = geëxtrapoleerd. U kunt de kleurcodes handmatig bewerken in de invoervelden of gebruik maken van de kleurkiezer-icoontjes.</span>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="wmo" className="space-y-3 animate-in fade-in duration-200">
            <Card>
              <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0 flex-wrap gap-4 border-b">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Cloud className="h-4 w-4" /> WMO Weercode Verklaring & Icoontjes
                  </CardTitle>
                  <CardDescription className="text-xs max-w-2xl mt-1">
                    Pas de weergavetekst en het toegewezen weersicoon aan voor elk van de officiële WMO weercodes die door Open-Meteo worden gerapporteerd.
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={handleResetWmo} className="text-xs h-8 gap-1.5">
                  <RotateCcw className="h-3.5 w-3.5" /> Standaard herstellen
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-auto max-h-[65vh]">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 sticky top-0 z-20">
                      <tr className="text-left border-b">
                        <th className="px-4 py-2 font-bold w-20">WMO Code</th>
                        <th className="px-4 py-2 font-bold">Verklaring weertype (aanpasbaar)</th>
                        <th className="px-4 py-2 font-bold w-44">Icoon (live selectie)</th>
                        <th className="px-4 py-2 font-bold text-center w-24">Voorbeeld</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wmoEntries.map(({ code, description, iconName }) => (
                        <tr key={code} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                          <td className="px-4 py-2 font-mono font-bold text-muted-foreground">{code}</td>
                          <td className="px-4 py-2">
                            <Input
                              value={description}
                              onChange={(e) => handleWmoDescriptionChange(code, e.target.value)}
                              className="h-8 text-xs max-w-md bg-background"
                              placeholder="Beschrijf dit weertype..."
                            />
                          </td>
                          <td className="px-4 py-2">
                            <Select 
                              value={iconName} 
                              onValueChange={(val) => handleWmoIconChange(code, val as WeatherIconName)}
                            >
                              <SelectTrigger className="h-8 text-xs font-semibold bg-background">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Object.keys(AVAILABLE_WEATHER_ICONS).map((iconKey) => (
                                  <SelectItem key={iconKey} value={iconKey} className="text-xs font-semibold">
                                    <div className="flex items-center gap-2">
                                      {renderWeatherIcon(iconKey as WeatherIconName, "h-3.5 w-3.5")}
                                      <span>{iconKey}</span>
                                    </div>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-4 py-2 align-middle text-center">
                            <div className="inline-flex items-center justify-center p-1.5 rounded-lg border bg-muted/40 text-primary shadow-sm">
                              {renderWeatherIcon(iconName, "h-5 w-5")}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 p-4 border-t">
                  <Info className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>WMO (World Meteorological Organization) codes categoriseren weertypen. Uw wijzigingen hier worden direct op de hele website toegepast bij alle weertabel-elementen.</span>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Weer;