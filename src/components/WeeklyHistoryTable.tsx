"use client";

import React, { useMemo, useReducer, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { X, History, Megaphone, MegaphoneOff, Trash2, Check } from 'lucide-react';
import { ArticleRow, SALE_DAYS, SALE_DAY_LABELS } from '@/lib/article-types';
import { cn } from '@/lib/utils';
import { getDateFromWeekAndDay } from '@/lib/weather-service';
import { getWeatherForDate } from '@/lib/weather-storage';
import { getTemperatureColor } from '@/lib/weather-colors-storage';
import { DAYS } from '@/lib/kpi-types';
import { saveArtikelActieOverride } from '@/lib/article-actie-storage';
import { getArtikelActieType } from '@/lib/article-utils';
import { resolveArticleInfo } from '@/lib/article-meta-storage';
import { getArtikelGroep } from '@/lib/article-links';
import { OosIcon } from '@/components/oos-visuals';
import { OosStatus, OOS_STATUSES, getOosRecord, oosStatusLabel, saveOosRecordAsync, clearOosRecordAsync } from '@/lib/oos-storage';
import type { ActieType } from '@/lib/article-types';

interface WeeklyHistoryTableProps {
  articleNr: string;
  omschrijving: string;
  history: Array<{
    year: number;
    week: number;
    row: ArticleRow;
  }>;
  /** Alle beschikbare weken (eventueel meerdere jaren), nieuwste eerst. */
  fullHistory?: Array<{
    year: number;
    week: number;
    row: ArticleRow;
  }>;
  onClose: () => void;
}

const fmtNum = (n: number, isWeighed: boolean) => {
  if (n === 0) return '-';
  return isWeighed ? n.toFixed(1) : Math.round(n).toString();
};

const fmtEuro = (n: number) => {
  if (n === 0) return '-';
  return `€${n.toFixed(2).replace('.', ',')}`;
};

const actieLabel: Record<ActieType, string> = {
  none: 'Geen actie',
  week: 'Weekactie (ma–za)',
  weekend: 'Weekendactie (do–za)',
  'weekend-nieuwsbrief': 'Weekend nieuwsbrief',
  'eigen-actie': 'Eigen actie',
};

const actieColor: Record<ActieType, string> = {
  none: 'text-muted-foreground',
  week: 'text-red-500',
  weekend: 'text-amber-500',
  'weekend-nieuwsbrief': 'text-blue-500',
  'eigen-actie': 'text-purple-500',
};

const isWeekendOnly = (actieType: ActieType): boolean => {
  return actieType === 'weekend' || actieType === 'weekend-nieuwsbrief';
};

export const WeeklyHistoryTable = ({ articleNr, omschrijving, history, fullHistory, onClose }: WeeklyHistoryTableProps) => {
  const [toonAlles, setToonAlles] = useState(false);
  const [alleenActie, setAlleenActie] = useState(false);

  // Alles weergeven: alle beschikbare weken (meerdere jaren) i.p.v. alleen het gekozen jaar.
  const bron = toonAlles && fullHistory && fullHistory.length ? fullHistory : history;
  // Filter: alleen weken met een actie (week, weekend, nieuwsbrief, eigen actie).
  const actieCount = bron.filter(({ year, week }) => getArtikelActieType(articleNr, year, week) !== 'none').length;
  const rijen = alleenActie ? bron.filter(({ year, week }) => getArtikelActieType(articleNr, year, week) !== 'none') : bron;

  // Force update for immediate visual feedback when actie changes
  const [, forceUpdate] = useReducer(x => x + 1, 0);

  // Compute per-day temperatures per week (Ma-Za) for barcode display
  const weekTempDays = useMemo(() => {
    const map = new Map<string, { day: string; color: string; temp: number | null }[]>();
    bron.forEach(({ year, week }) => {
      const dayColors = DAYS.map(day => {
        const date = getDateFromWeekAndDay(year, week, day);
        const wData = date ? getWeatherForDate(date) : undefined;
        const temp = wData && !isNaN(wData.maxTemp) ? wData.maxTemp : null;
        const color = temp !== null ? getTemperatureColor(temp) : 'rgba(0,0,0,0.08)';
        return { day, color, temp };
      });
      map.set(`${year}-${week}`, dayColors);
    });
    return map;
  }, [bron]);

  if (!bron.length) return null;

  const isWeighed = bron[0].row.isWeighed;
  const inhoud = resolveArticleInfo(articleNr, bron[0].row).inhoud;
  // Gekoppelde oude artikelnummers (zelfde product) in de kop tonen.
  const rootInhoud = inhoud;
  const voorgangers = getArtikelGroep(articleNr)
    .filter(nr => nr !== articleNr)
    .map(nr => {
      const i = resolveArticleInfo(nr).inhoud;
      return i && i !== rootInhoud ? `${nr} (${i})` : nr;
    });

  const handleActieChange = (artikelNr: string, year: number, week: number, type: ActieType) => {
      saveArtikelActieOverride(artikelNr, year, week, type);
      // Force re-render so the new actie type is picked up from the cache
      forceUpdate();
    };

  // OOS instellen/verwijderen via de dagcel; handmatige invoer wint van SCS.
  const handleOosChange = async (datum: string, status: OosStatus) => {
    await saveOosRecordAsync(articleNr, datum, status, 'hand');
    forceUpdate();
  };

  const handleOosVerwijderen = async (datum: string, oosArtikelNr?: string) => {
    // Verwijder het record onder het nummer waarop het gevonden is
    // (kan een gekoppeld oud artikelnummer zijn).
    await clearOosRecordAsync(datum, oosArtikelNr || articleNr);
    forceUpdate();
  };

  return (
    <Card className="border-primary/50 shadow-md mb-6 animate-in fade-in slide-in-from-top-4 duration-300">
      <CardHeader className="py-2 px-3 bg-primary/5 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-bold text-primary">
          <History className="mr-1 inline-block h-4 w-4 align-[-3px]" aria-hidden="true" />
          Historie: {omschrijving}{inhoud ? ` • ${inhoud}` : ''} • {articleNr}{voorgangers.length > 0 && ` • ook als ${voorgangers.join(', ')}`}
        </CardTitle>
        <Button variant="ghost" size="icon" onClick={onClose} className="h-6 w-6">
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/5 border-b">
        <Switch id="alleen-actie-weken" checked={alleenActie} onCheckedChange={setAlleenActie} className="scale-75 -ml-1" />
        <label htmlFor="alleen-actie-weken" className="text-[10px] font-medium text-muted-foreground cursor-pointer select-none">Alleen actie weken ({actieCount})</label>
      </div>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] border-collapse">
            <thead>
              <tr className="bg-muted/50">
                <th className="px-1 py-1 text-left font-semibold border-b border-r">Actie</th>
                <th className="px-1 py-1 text-left font-semibold border-b border-r">Week</th>
                <th className="px-1 py-1 text-center font-bold border-b border-l border-r">Totaal</th>
                <th className="px-1 py-1 text-center font-semibold border-b border-l border-r"><span className="leading-tight">Gem<br />prijs</span></th>
                <th className="px-1 py-1 text-center font-semibold border-b border-l border-r">Prijs</th>
                {SALE_DAYS.map(day => (
                  <th key={day} className="px-1 py-1 text-center font-semibold border-b border-l border-r">{SALE_DAY_LABELS[day]}</th>
                ))}
                <th className="px-1 py-1 text-left font-semibold border-b border-l">Omzet</th>
              </tr>
            </thead>
            <tbody>
              {rijen.map(({ year, week, row }) => {
                              const actieType = getArtikelActieType(articleNr, year, week);
                const gemPrijs = row.totaalAantal > 0 ? row.totaalOmzet / row.totaalAantal : 0;
                const isActie = actieType !== 'none';
                const weekLabel = `${year.toString().slice(-2)}-${week.toString().padStart(2, '0')}`;
                const tempKey = `${year}-${week}`;
                const dayTemps = weekTempDays.get(tempKey) || [];

                return (
                  <tr
                    key={`${year}-${week}`}
                    className={cn(
                                          "border-b hover:bg-muted/30 cursor-pointer",
                                          actieType === 'week' ? "bg-red-50 dark:bg-red-950/30" : actieType === 'weekend' ? "bg-amber-50 dark:bg-amber-950/30" : actieType === 'weekend-nieuwsbrief' ? "bg-blue-50 dark:bg-blue-950/30" : actieType === 'eigen-actie' ? "bg-purple-50 dark:bg-purple-950/30" : ""
                                        )}
                  >
                    <td className="px-1 py-0.5 border-r align-top" style={{ borderLeftWidth: '1px', borderLeftColor: 'var(--border)' }}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="focus:outline-none">
                            <Megaphone className={cn("h-3.5 w-3.5", actieColor[actieType])} />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="text-[10px]">
                                                  <DropdownMenuItem onClick={() => handleActieChange(articleNr, year, week, 'none')}>
                                                    <MegaphoneOff className="h-3 w-3 mr-2 text-muted-foreground" />
                                                    Geen actie
                                                  </DropdownMenuItem>
                                                  <DropdownMenuItem onClick={() => handleActieChange(articleNr, year, week, 'week')}>
                                                    <Megaphone className="h-3 w-3 mr-2 text-red-500" />
                                                    Week actie
                                                  </DropdownMenuItem>
                                                  <DropdownMenuItem onClick={() => handleActieChange(articleNr, year, week, 'weekend')}>
                                                    <Megaphone className="h-3 w-3 mr-2 text-amber-500" />
                                                    Weekend actie
                                                  </DropdownMenuItem>
                                                  <DropdownMenuItem onClick={() => handleActieChange(articleNr, year, week, 'weekend-nieuwsbrief')}>
                                                    <Megaphone className="h-3 w-3 mr-2 text-blue-500" />
                                                    Weekend nieuwsbrief actie
                                                  </DropdownMenuItem>
                                                  <DropdownMenuItem onClick={() => handleActieChange(articleNr, year, week, 'eigen-actie')}>
                                                    <Megaphone className="h-3 w-3 mr-2 text-purple-500" />
                                                    Eigen actie
                                                  </DropdownMenuItem>
                                                </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                    <td className="px-1 py-0.5 border-r align-top" style={{ borderLeftWidth: '1px', borderLeftColor: 'var(--border)' }}>
                      <div className="font-semibold text-[9px] text-muted-foreground mb-px">{weekLabel}</div>
                      {/* Temperature barcode: 6 dagen (Ma t/m Za) */}
                      <div className="flex overflow-hidden rounded-[1px]">
                        {dayTemps.map((d, idx) => (
                          <div
                            key={idx}
                            className="cursor-default shrink-0"
                            style={{ backgroundColor: d.color, width: '5px', height: '5px' }}
                            title={d.temp !== null ? `${d.day}: ${d.temp.toFixed(1)}°C` : d.day}
                          />
                        ))}
                      </div>
                    </td>
                    <td className="px-1 py-0.5 text-center tabular-nums border-l border-r align-top font-bold">
                      {fmtNum(row.totaalAantal, isWeighed)}
                    </td>
                    <td className={cn(
                                          "px-1 py-0.5 text-center tabular-nums border-l border-r align-top",
                                          actieType === 'week' ? "text-red-600 font-medium" : actieType === 'weekend' ? "text-orange-600 font-medium" : actieType === 'weekend-nieuwsbrief' ? "text-blue-600 font-medium" : actieType === 'eigen-actie' ? "text-purple-600 font-medium" : "text-muted-foreground"
                                        )}>
                      {gemPrijs > 0 ? fmtEuro(gemPrijs) : '-'}
                    </td>
                    <td className="px-1 py-0.5 text-center tabular-nums text-muted-foreground border-l border-r align-top">
                      {fmtEuro(row.prijs)}
                    </td>
                    {SALE_DAYS.map(day => {
                                          const isWeekendDay = day === 'donderdag' || day === 'vrijdag' || day === 'zaterdag';
                                          const cellBg = isWeekendOnly(actieType) && !isWeekendDay ? 'bg-card' : '';
const dagDatum = getDateFromWeekAndDay(year, week, day);
                                          const oosRec = getOosRecord(dagDatum, articleNr);
                                          return (
                                            <td key={day} className={`px-1 py-0.5 text-center tabular-nums border-l border-r align-top ${cellBg}`}>
                                              <DropdownMenu>
                                              <DropdownMenuTrigger asChild>
                                                <button className="flex w-full items-center justify-center gap-0.5 cursor-pointer focus:outline-none" title="OOS instellen">
                                                  {oosRec && <OosIcon status={oosRec.status} label={oosStatusLabel(oosRec.status)} />}
                                                  {fmtNum(row.dagen[day]?.aantal || 0, isWeighed)}
                                                </button>
                                              </DropdownMenuTrigger>
                                              <DropdownMenuContent align="center" className="text-[10px]">
                                                {OOS_STATUSES.map(item => (
                                                  <DropdownMenuItem key={item.value} onClick={() => handleOosChange(dagDatum, item.value)}>
                                                    <OosIcon status={item.value} className="h-3 w-3 mr-2" />
                                                    {item.label}
                                                    {oosRec?.status === item.value && <Check className="h-3 w-3 ml-2 text-primary" />}
                                                  </DropdownMenuItem>
                                                ))}
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem onClick={() => handleOosVerwijderen(dagDatum, oosRec?.artikelNr)} disabled={!oosRec}>
                                                  <Trash2 className="h-3 w-3 mr-2 text-muted-foreground" />
                                                  OOS verwijderen
                                                </DropdownMenuItem>
                                              </DropdownMenuContent>
                                            </DropdownMenu>
                                            </td>
                                          );
                                        })}
                    <td className="px-1 py-0.5 text-left tabular-nums font-medium border-l align-top">
                      {fmtEuro(row.totaalOmzet)}
                    </td>
                  </tr>
                );
              })}
              {!rijen.length && (
                <tr>
                  <td colSpan={11} className="px-2 py-3 text-center text-muted-foreground">Geen actie weken in deze weergave.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {fullHistory && fullHistory.length > history.length && (
          <div className="flex justify-center border-t p-2">
            <Button variant="outline" size="sm" onClick={() => setToonAlles(v => !v)}>
              {toonAlles ? 'Alleen dit jaar weergeven' : 'Alle verkoopdata weergeven'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};