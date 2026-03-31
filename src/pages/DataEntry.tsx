import { useState, useEffect } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { LogoBanner } from '@/components/LogoBanner';
import { DAYS, DAY_LABELS, WeekData, calcBesteding, weekTotals, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getWeekData, saveWeekData } from '@/lib/kpi-storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Save, ChevronLeft, ChevronRight, PenLine } from 'lucide-react';
import { toast } from 'sonner';

const DataEntry = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [week, setWeek] = useState(getISOWeek(now));
  const [data, setData] = useState<WeekData>(getWeekData(year, week));

  useEffect(() => {
    setData(getWeekData(year, week));
  }, [year, week]);

  const updateDay = (day: typeof DAYS[number], field: 'omzet' | 'klanten', value: string) => {
    const num = value === '' ? 0 : parseFloat(value);
    if (isNaN(num)) return;
    setData(prev => ({
      ...prev,
      days: {
        ...prev.days,
        [day]: { ...prev.days[day], [field]: num },
      },
    }));
  };

  const handleSave = () => {
    saveWeekData(data);
    toast.success(`Week ${week} van ${year} opgeslagen!`);
  };

  const totals = weekTotals(data);
  const weeksInYear = getWeeksInYear(year);

  const prevWeek = () => {
    if (week > 1) setWeek(week - 1);
    else { setYear(year - 1); setWeek(getWeeksInYear(year - 1)); }
  };

  const nextWeek = () => {
    if (week < weeksInYear) setWeek(week + 1);
    else { setYear(year + 1); setWeek(1); }
  };

  const formatCurrency = (n: number) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(n);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-2 flex items-center justify-between">
          <NavBar />
          <AppMenu />
        </div>
        <LogoBanner />
      </header>

      <main className="container mx-auto px-4 py-8">
        {/* Week/Year selector */}
        <div className="mb-8 flex items-center gap-4 rounded-xl bg-card p-4 shadow-sm">
          <Select value={String(year)} onValueChange={v => { setYear(Number(v)); setWeek(1); }}>
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[year - 2, year - 1, year, year + 1].map(y => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={prevWeek}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-[80px] text-center font-semibold">Week {week}</span>
            <Button variant="ghost" size="icon" onClick={nextWeek}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="ml-auto">
            <Button onClick={handleSave} className="gap-2">
              <Save className="h-4 w-4" />
              Opslaan
            </Button>
          </div>
        </div>

        {/* Data table - days as rows, KPIs as columns */}
        <div className="rounded-xl bg-card shadow-sm">
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="px-4 py-3 text-left text-sm font-semibold text-muted-foreground">Dag</th>
                <th className="px-3 py-3 text-center text-sm font-semibold text-muted-foreground">Omzet (€)</th>
                <th className="px-3 py-3 text-center text-sm font-semibold text-muted-foreground">Klanten</th>
                <th className="px-3 py-3 text-center text-sm font-semibold text-muted-foreground">Gem. Best.</th>
              </tr>
            </thead>
            <tbody>
              {DAYS.map(day => (
                <tr key={day} className="border-b">
                  <td className="px-4 py-3 text-sm font-medium">{DAY_LABELS[day]}</td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={data.days[day].omzet || ''}
                      onChange={e => updateDay(day, 'omzet', e.target.value)}
                      className="text-center font-mono text-sm"
                      placeholder="0"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={data.days[day].klanten || ''}
                      onChange={e => updateDay(day, 'klanten', e.target.value)}
                      className="text-center font-mono text-sm"
                      placeholder="0"
                    />
                  </td>
                  <td className="px-3 py-3 text-center font-mono text-sm text-muted-foreground">
                    {formatCurrency(calcBesteding(data.days[day].omzet, data.days[day].klanten))}
                  </td>
                </tr>
              ))}
              {/* Totaal row */}
              <tr className="bg-muted/50 font-bold">
                <td className="px-4 py-3 text-sm">Totaal</td>
                <td className="px-2 py-2">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={data.weekOmzet || ''}
                    onChange={e => {
                      const num = e.target.value === '' ? 0 : parseFloat(e.target.value);
                      if (!isNaN(num)) setData(prev => ({ ...prev, weekOmzet: num }));
                    }}
                    className="text-center font-mono text-sm font-bold"
                    placeholder={formatCurrency(Object.values(data.days).reduce((s, d) => s + d.omzet, 0))}
                  />
                </td>
                <td className="px-3 py-3 text-center font-mono text-sm">{totals.klanten}</td>
                <td className="px-3 py-3 text-center font-mono text-sm">{formatCurrency(totals.besteding)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Derving inputs */}
        <div className="mt-6 rounded-xl bg-card shadow-sm p-4">
          <h3 className="text-sm font-semibold mb-3 text-muted-foreground">Derving</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Derving (€)</label>
              <Input
                type="number"
                min="0"
                step="1"
                value={data.dervingEuro || ''}
                onChange={e => {
                  const num = e.target.value === '' ? 0 : parseInt(e.target.value, 10);
                  if (!isNaN(num)) setData(prev => ({ ...prev, dervingEuro: num }));
                }}
                className="text-center font-mono text-sm"
                placeholder="0"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Derving (%)</label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={data.dervingPercentage || ''}
                onChange={e => {
                  const num = e.target.value === '' ? 0 : parseFloat(e.target.value);
                  if (!isNaN(num)) setData(prev => ({ ...prev, dervingPercentage: num }));
                }}
                className="text-center font-mono text-sm"
                placeholder="0.00"
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default DataEntry;
