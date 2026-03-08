import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { DAYS, DAY_LABELS, WeekData, calcBesteding, weekTotals, getWeeksInYear, getISOWeek } from '@/lib/kpi-types';
import { getWeekData, saveWeekData } from '@/lib/kpi-storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarChart3, Save, ChevronLeft, ChevronRight } from 'lucide-react';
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
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Gegevens Invoeren</h1>
            <p className="text-sm text-muted-foreground">Vul de weekcijfers in voor omzet en klanten</p>
          </div>
          <Link to="/">
            <Button variant="outline" className="gap-2">
              <BarChart3 className="h-4 w-4" />
              Dashboard
            </Button>
          </Link>
        </div>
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

        {/* Data table */}
        <div className="overflow-x-auto rounded-xl bg-card shadow-sm">
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="px-4 py-3 text-left text-sm font-semibold text-muted-foreground">KPI</th>
                {DAYS.map(day => (
                  <th key={day} className="px-3 py-3 text-center text-sm font-semibold text-muted-foreground">
                    {DAY_LABELS[day]}
                  </th>
                ))}
                <th className="px-4 py-3 text-center text-sm font-bold">Totaal</th>
              </tr>
            </thead>
            <tbody>
              {/* Omzet row */}
              <tr className="border-b">
                <td className="px-4 py-3 text-sm font-medium">Omzet (€)</td>
                {DAYS.map(day => (
                  <td key={day} className="px-2 py-2">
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
                ))}
                <td className="px-4 py-3 text-center font-mono text-sm font-bold">
                  {formatCurrency(totals.omzet)}
                </td>
              </tr>

              {/* Klanten row */}
              <tr className="border-b">
                <td className="px-4 py-3 text-sm font-medium">Klanten</td>
                {DAYS.map(day => (
                  <td key={day} className="px-2 py-2">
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
                ))}
                <td className="px-4 py-3 text-center font-mono text-sm font-bold">
                  {totals.klanten}
                </td>
              </tr>

              {/* Besteding row (calculated) */}
              <tr className="bg-muted/50">
                <td className="px-4 py-3 text-sm font-medium">Gem. Besteding (€)</td>
                {DAYS.map(day => (
                  <td key={day} className="px-4 py-3 text-center font-mono text-sm text-muted-foreground">
                    {formatCurrency(calcBesteding(data.days[day].omzet, data.days[day].klanten))}
                  </td>
                ))}
                <td className="px-4 py-3 text-center font-mono text-sm font-bold">
                  {formatCurrency(totals.besteding)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
};

export default DataEntry;
