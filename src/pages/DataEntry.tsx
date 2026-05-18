"use client";

import { useState, useEffect } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { DAYS, DAY_LABELS, WeekData, calcBesteding, weekTotals, getWeeksInYear, getISOWeek, getEmptyWeekData } from '@/lib/kpi-types';
import { getWeekData, saveWeekData } from '@/lib/kpi-storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Save, ChevronLeft, ChevronRight, Upload, FileText, AlertTriangle, BarChart3 } from 'lucide-react';
import { toast } from 'sonner';
import { parseArticlePdf } from '@/lib/article-parser';
import { saveArticleWeekData } from '@/lib/article-storage';
import { parseDervingPdf } from '@/lib/derving-parser';
import { saveDervingWeek } from '@/lib/derving-storage';

const DataEntry = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [week, setWeek] = useState(getISOWeek(now));
  const [data, setData] = useState<WeekData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      const wd = await getWeekData(year, week);
      setData(wd);
      setLoading(false);
    };
    loadData();
  }, [year, week]);

  const updateDay = (day: typeof DAYS[number], field: 'omzet' | 'klanten', value: string) => {
    if (!data) return;
    const num = value === '' ? 0 : parseFloat(value);
    if (isNaN(num)) return;
    setData(prev => prev ? ({
      ...prev,
      days: {
        ...prev.days,
        [day]: { ...prev.days[day], [field]: num },
      },
    }) : null);
  };

  const handleSave = async () => {
    if (!data) return;
    await saveWeekData(data);
    toast.success(`Week ${week} van ${year} opgeslagen!`);
  };

  const totals = data ? weekTotals(data) : { omzet: 0, klanten: 0, besteding: 0 };
  const weeksInYear = getWeeksInYear(year);

  const prevWeek = () => {
    if (week > 1) setWeek(week - 1);
    else { setYear(year - 1); setWeek(getWeeksInYear(year - 1)); }
  };

  const nextWeek = () => {
    if (week < weeksInYear) setWeek(week + 1);
    else { setYear(year + 1); setWeek(1); }
  };

  const handleVerkoopUpload = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      setLoading(true);
      try {
        const parsed = await parseArticlePdf(file);
        await saveArticleWeekData(parsed);
        setYear(parsed.year);
        setWeek(parsed.week);
        toast.success(`Verkoop PDF: ${parsed.articles.length} artikelen geladen voor W${parsed.week}`);
      } catch (err: any) {
        console.error(err);
        toast.error(err.message || 'Fout bij verwerken Verkoop PDF');
      } finally { setLoading(false); }
    };
    input.click();
  };

  const handleDervingUpload = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      setLoading(true);
      try {
        const parsed = await parseDervingPdf(file);
        await saveDervingWeek(parsed);
        // Sync to manual KPI data
        const wd = await getWeekData(parsed.year, parsed.week);
        wd.dervingEuro = Math.round(parsed.totaalDervingEuro);
        const t = weekTotals(wd);
        if (t.omzet > 0) wd.dervingPercentage = (parsed.totaalDervingEuro / t.omzet) * 100;
        await saveWeekData(wd);
        setData(wd);
        setYear(parsed.year);
        setWeek(parsed.week);
        toast.success(`Derving PDF: ${parsed.articles.length} regels geladen voor W${parsed.week}`);
      } catch (err: any) {
        console.error(err);
        toast.error(err.message || 'Fout bij verwerken Derving PDF');
      } finally { setLoading(false); }
    };
    input.click();
  };

  if (!data && loading) return <div className="p-8 text-center">Laden...</div>;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <LogoBanner />
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
      </header>

      <main className="container mx-auto px-3 py-4 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" onClick={handleVerkoopUpload} disabled={loading} className="h-12 flex-col gap-1 text-[10px] uppercase font-bold">
            <BarChart3 className="h-4 w-4 text-primary" />
            {loading ? "Laden..." : "Verkoop PDF"}
          </Button>
          <Button variant="outline" size="sm" onClick={handleDervingUpload} disabled={loading} className="h-12 flex-col gap-1 text-[10px] uppercase font-bold">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            {loading ? "Laden..." : "Derving PDF"}
          </Button>
        </div>

        <Card className="shadow-none border">
          <CardContent className="p-3 flex items-center gap-2">
            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
              <SelectTrigger className="h-8 w-24 text-xs font-bold"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[year - 1, year, year + 1].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>

            <div className="flex items-center bg-muted rounded-md p-0.5">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={prevWeek}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="px-2 text-xs font-bold">W{week}</span>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={nextWeek}><ChevronRight className="h-4 w-4" /></Button>
            </div>

            <Button size="sm" onClick={handleSave} className="ml-auto h-8 gap-1.5 text-xs">
              <Save className="h-3.5 w-3.5" /> Opslaan
            </Button>
          </CardContent>
        </Card>

        {data && (
          <>
            <Card className="shadow-none border">
              <CardContent className="p-0">
                <table className="w-full text-[11px]">
                  <thead className="bg-muted/50 border-b">
                    <tr>
                      <th className="px-2 py-2 text-left w-10">Dag</th>
                      <th className="px-1 py-2 text-center">Omzet (€)</th>
                      <th className="px-1 py-2 text-center">Klanten</th>
                      <th className="px-1 py-2 text-right pr-2">Best.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DAYS.map(day => (
                      <tr key={day} className="border-b">
                        <td className="px-2 py-1.5 font-bold text-muted-foreground">{DAY_LABELS[day]}</td>
                        <td className="px-1 py-1">
                          <Input
                            type="number"
                            value={data.days[day].omzet || ''}
                            onChange={e => updateDay(day, 'omzet', e.target.value)}
                            className="h-7 text-center font-mono text-[11px] p-0"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <Input
                            type="number"
                            value={data.days[day].klanten || ''}
                            onChange={e => updateDay(day, 'klanten', e.target.value)}
                            className="h-7 text-center font-mono text-[11px] p-0"
                          />
                        </td>
                        <td className="px-1 py-1 text-right pr-2 font-mono opacity-60">
                          {calcBesteding(data.days[day].omzet, data.days[day].klanten).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-muted/30 font-bold">
                      <td className="px-2 py-2">Tot.</td>
                      <td className="px-1 py-1">
                        <Input
                          type="number"
                          value={data.weekOmzet || ''}
                          onChange={e => setData(prev => prev ? ({ ...prev, weekOmzet: parseFloat(e.target.value) || 0 }) : null)}
                          placeholder={Object.values(data.days).reduce((s, d) => s + d.omzet, 0).toString()}
                          className="h-7 text-center font-mono text-[11px] font-bold border-primary/30"
                        />
                      </td>
                      <td className="px-1 py-2 text-center font-mono">{totals.klanten}</td>
                      <td className="px-1 py-2 text-right pr-2 font-mono">€{totals.besteding.toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card className="shadow-none border">
              <CardHeader className="py-2 px-3 bg-muted/20 border-b">
                <CardTitle className="text-[10px] uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="h-3 w-3 text-destructive" /> Derving (handmatig/sync)
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3 grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] font-bold uppercase text-muted-foreground ml-1">Derving (€)</label>
                  <Input
                    type="number"
                    value={data.dervingEuro || ''}
                    onChange={e => setData(prev => prev ? ({ ...prev, dervingEuro: parseInt(e.target.value, 10) || 0 }) : null)}
                    className="h-8 text-center font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-bold uppercase text-muted-foreground ml-1">Derving (%)</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={data.dervingPercentage || ''}
                    onChange={e => setData(prev => prev ? ({ ...prev, dervingPercentage: parseFloat(e.target.value) || 0 }) : null)}
                    className="h-8 text-center font-mono text-xs"
                  />
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
};

export default DataEntry;