import { useState } from 'react';
import { AppMenu } from '@/components/AppMenu';
import { NavBar } from '@/components/NavBar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { parseExcelData, saveImportedWeeks } from '@/lib/kpi-import';
import { DAY_LABELS, DAYS, weekTotals } from '@/lib/kpi-types';
import type { WeekData } from '@/lib/kpi-types';

const Import = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [startWeek, setStartWeek] = useState(1);
  const [pasteText, setPasteText] = useState('');
  const [preview, setPreview] = useState<WeekData[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [imported, setImported] = useState(false);

  const formatCurrency = (n: number) =>
    new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(n);

  const handlePreview = () => {
    if (!pasteText.trim()) {
      toast.error('Plak eerst gegevens in het tekstveld.');
      return;
    }
    const { weeks, errors: parseErrors } = parseExcelData(pasteText, year, startWeek);
    setErrors(parseErrors);
    setPreview(weeks);
    setImported(false);
    if (weeks.length > 0) {
      toast.success(`${weeks.length} weken herkend.`);
    }
  };

  const handleImport = () => {
    if (!preview || preview.length === 0) return;
    const count = saveImportedWeeks(preview);
    setImported(true);
    toast.success(`${count} weken opgeslagen!`);
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-3">
            <Upload className="h-4 w-4 md:h-5 md:w-5 text-primary shrink-0" />
            <div>
              <h1 className="text-base md:text-xl font-bold tracking-tight">Gegevens Importeren</h1>
              <p className="text-xs text-muted-foreground">Plak gegevens uit Excel om weken in bulk te importeren</p>
            </div>
          </div>
          <AppMenu />
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 space-y-6">
        {/* Settings */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Instellingen</CardTitle>
            <CardDescription>Kies het jaar en de startweek voor de geïmporteerde data</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-4">
              <div>
                <label className="text-sm font-medium text-muted-foreground mb-1 block">Jaar</label>
                <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[2024, 2025, 2026, 2027].map(y => (
                      <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground mb-1 block">Startweek</label>
                <Input
                  type="number"
                  min={1}
                  max={53}
                  value={startWeek}
                  onChange={e => setStartWeek(Number(e.target.value))}
                  className="w-24"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Paste area */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Gegevens plakken</CardTitle>
            <CardDescription>
              Kopieer de gegevens uit Excel en plak ze hieronder. Elke rij = 1 week met 6 dagen (ma-za).
              Per dag: omzet (×1000) en klanten, gescheiden door tab. Gebruik "x" voor gesloten dagen.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              value={pasteText}
              onChange={e => setPasteText(e.target.value)}
              placeholder={`Voorbeeld:\n8,8\t1316\t9,0\t1330\t7,2\t1145\tx\tx\t11,0\t1353\t9,8\t1244`}
              className="min-h-[200px] font-mono text-sm"
            />
            <Button onClick={handlePreview} className="gap-2">
              <Upload className="h-4 w-4" />
              Voorbeeld bekijken
            </Button>
          </CardContent>
        </Card>

        {/* Errors */}
        {errors.length > 0 && (
          <Card className="border-destructive">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2 text-destructive">
                <AlertCircle className="h-5 w-5" />
                Waarschuwingen
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="text-sm space-y-1 text-destructive">
                {errors.map((err, i) => <li key={i}>{err}</li>)}
              </ul>
            </CardContent>
          </Card>
        )}

        {/* Preview */}
        {preview && preview.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                Voorbeeld ({preview.length} weken)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="px-2 py-2 text-left font-semibold text-muted-foreground">Week</th>
                      {DAYS.map(d => (
                        <th key={d} className="px-2 py-2 text-center font-semibold text-muted-foreground" colSpan={2}>
                          {DAY_LABELS[d]}
                        </th>
                      ))}
                      <th className="px-2 py-2 text-center font-semibold text-muted-foreground">Totaal</th>
                    </tr>
                    <tr className="border-b text-xs text-muted-foreground">
                      <th></th>
                      {DAYS.map(d => (
                        <>
                          <th key={`${d}-o`} className="px-1 py-1 text-center">€</th>
                          <th key={`${d}-k`} className="px-1 py-1 text-center">Kl.</th>
                        </>
                      ))}
                      <th className="px-1 py-1 text-center">€</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map(w => {
                      const t = weekTotals(w);
                      return (
                        <tr key={w.week} className="border-b">
                          <td className="px-2 py-2 font-medium">W{w.week}</td>
                          {DAYS.map(d => (
                            <>
                              <td key={`${d}-o`} className="px-1 py-1 text-center font-mono text-xs">
                                {w.days[d].omzet === 0 && w.days[d].klanten === 0 ? '-' : formatCurrency(w.days[d].omzet)}
                              </td>
                              <td key={`${d}-k`} className="px-1 py-1 text-center font-mono text-xs">
                                {w.days[d].omzet === 0 && w.days[d].klanten === 0 ? '-' : w.days[d].klanten}
                              </td>
                            </>
                          ))}
                          <td className="px-2 py-1 text-center font-mono text-xs font-bold">{formatCurrency(t.omzet)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <Button onClick={handleImport} disabled={imported} className="gap-2" size="lg">
                {imported ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Opgeslagen!
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    {preview.length} weken importeren
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};

export default Import;
