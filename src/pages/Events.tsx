import { useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Plus, Trash2, Pencil, Sparkles, Save, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  getAllEvents, upsertEvent, deleteEvent, replaceAllEvents,
} from '@/lib/events-storage';
import { EventItem, EVENT_ICONS, EventIconName, newEventId } from '@/lib/events-types';
import { buildYearlyHolidayEvents } from '@/lib/holidays';
import { EventBadges } from '@/components/EventBadges';

const ICON_NAMES = Object.keys(EVENT_ICONS) as EventIconName[];

const emptyEvent = (): EventItem => ({
  id: newEventId(),
  label: '',
  icon: 'Star',
  bgColor: '#3b82f6',
  textColor: '#ffffff',
  note: '',
  scope: { kind: 'day', from: new Date().toISOString().slice(0, 10) },
  recurrence: 'yearly',
});

export default function Events() {
  const [tick, setTick] = useState(0);
  const events = useMemo(() => getAllEvents(), [tick]);
  const [editing, setEditing] = useState<EventItem | null>(null);
  const [filterYear, setFilterYear] = useState<string>('all');

  const refresh = () => setTick(t => t + 1);

  const startNew = () => setEditing(emptyEvent());
  const startEdit = (ev: EventItem) => setEditing({ ...ev, scope: { ...ev.scope } });
  const cancel = () => setEditing(null);

  const save = () => {
    if (!editing) return;
    if (!editing.label.trim()) { toast.error('Geef een label op'); return; }
    if (editing.scope.kind === 'day' && !editing.scope.from) {
      toast.error('Kies een datum'); return;
    }
    if (editing.scope.kind === 'week' && !editing.scope.week) {
      toast.error('Kies een weeknummer'); return;
    }
    upsertEvent(editing);
    toast.success('Event opgeslagen');
    setEditing(null);
    refresh();
  };

  const remove = (id: string) => {
    deleteEvent(id);
    toast.success('Verwijderd');
    refresh();
  };

  const loadPresets = () => {
    const now = new Date().getUTCFullYear();
    const existing = getAllEvents();
    const seed = [
      ...buildYearlyHolidayEvents(now),
      ...buildYearlyHolidayEvents(now + 1),
    ];
    // Avoid duplicates: match by label + date/week
    const key = (e: EventItem) =>
      e.label + '|' + (e.scope.kind === 'day' ? e.scope.from : `w${e.scope.week}`);
    const seen = new Set(existing.map(key));
    const toAdd = seed.filter(e => !seen.has(key(e)));
    replaceAllEvents([...existing, ...toAdd]);
    toast.success(`${toAdd.length} feestdag-events toegevoegd`);
    refresh();
  };

  const clearAll = () => {
    if (!confirm('Alle events verwijderen?')) return;
    replaceAllEvents([]);
    refresh();
  };

  const years = useMemo(() => {
    const s = new Set<number>();
    for (const e of events) {
      if (e.scope.kind === 'day') s.add(Number(e.scope.from.slice(0, 4)));
      else if (typeof e.scope.year === 'number') s.add(e.scope.year);
    }
    return Array.from(s).sort();
  }, [events]);

  const filtered = useMemo(() => {
    if (filterYear === 'all') return events;
    const y = Number(filterYear);
    return events.filter(e => {
      if (e.recurrence === 'yearly') return true;
      if (e.scope.kind === 'day') return e.scope.from.startsWith(`${y}-`);
      return e.scope.year === y;
    });
  }, [events, filterYear]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const ka = a.scope.kind === 'day' ? a.scope.from : `9999-W${String(a.scope.week).padStart(2,'0')}`;
      const kb = b.scope.kind === 'day' ? b.scope.from : `9999-W${String(b.scope.week).padStart(2,'0')}`;
      return ka.localeCompare(kb);
    });
  }, [filtered]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto p-4 space-y-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-lg">Events & Notities</CardTitle>
            <div className="flex items-center gap-2">
              <Select value={filterYear} onValueChange={setFilterYear}>
                <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle jaren</SelectItem>
                  {years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" onClick={loadPresets}>
                <Sparkles className="h-3.5 w-3.5 mr-1" /> NL feestdagen
              </Button>
              <Button size="sm" variant="outline" onClick={clearAll}>Alles wissen</Button>
              <Button size="sm" onClick={startNew}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Nieuw
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {editing && (
              <EditorForm
                value={editing}
                onChange={setEditing}
                onSave={save}
                onCancel={cancel}
              />
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20">Icoon</TableHead>
                  <TableHead>Label</TableHead>
                  <TableHead className="w-32">Type</TableHead>
                  <TableHead className="w-40">Wanneer</TableHead>
                  <TableHead className="w-28">Herhaling</TableHead>
                  <TableHead className="w-24 text-right">Acties</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map(e => (
                  <TableRow key={e.id}>
                    <TableCell><EventBadges events={[e]} size="sm" /></TableCell>
                    <TableCell className="font-medium">
                      {e.label}
                      {e.note && <div className="text-[10px] text-muted-foreground">{e.note}</div>}
                    </TableCell>
                    <TableCell className="text-xs capitalize">{e.scope.kind}</TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {e.scope.kind === 'day'
                        ? `${e.scope.from}${e.scope.to ? ` – ${e.scope.to}` : ''}`
                        : `${e.scope.year === 'any' ? 'elk jr' : e.scope.year} · W${e.scope.week}${e.scope.weeks && e.scope.weeks > 1 ? `–${e.scope.week + e.scope.weeks - 1}` : ''}`}
                    </TableCell>
                    <TableCell className="text-xs">{e.recurrence === 'yearly' ? 'Jaarlijks' : 'Eenmalig'}</TableCell>
                    <TableCell className="text-right">
                      <Button size="icon" variant="ghost" onClick={() => startEdit(e)}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => remove(e.id)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
                {sorted.length === 0 && (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground text-sm py-6">Nog geen events. Klik "NL feestdagen" om te starten.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function EditorForm({
  value, onChange, onSave, onCancel,
}: {
  value: EventItem;
  onChange: (v: EventItem) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const scope = value.scope;
  const setScopeKind = (kind: 'day' | 'week') => {
    if (kind === 'day') {
      onChange({ ...value, scope: { kind: 'day', from: new Date().toISOString().slice(0, 10) } });
    } else {
      onChange({ ...value, scope: { kind: 'week', year: 'any', week: 1 } });
    }
  };

  return (
    <div className="mb-4 p-3 border rounded-md bg-muted/30 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <EventBadges events={[value]} size="sm" showLabel />
          <span className="text-xs text-muted-foreground">preview</span>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={onCancel}><X className="h-3.5 w-3.5 mr-1" />Annuleren</Button>
          <Button size="sm" onClick={onSave}><Save className="h-3.5 w-3.5 mr-1" />Opslaan</Button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <Label className="text-xs">Label</Label>
          <Input value={value.label} onChange={e => onChange({ ...value, label: e.target.value })} placeholder="Koningsdag" />
        </div>
        <div>
          <Label className="text-xs">Icoon</Label>
          <Select value={value.icon} onValueChange={(v) => onChange({ ...value, icon: v as EventIconName })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-64">
              {ICON_NAMES.map(n => {
                const Icon = (EVENT_ICONS as any)[n];
                return (
                  <SelectItem key={n} value={n}>
                    <span className="flex items-center gap-2"><Icon className="h-3.5 w-3.5" />{n}</span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="flex gap-2">
          <div className="flex-1">
            <Label className="text-xs">Achtergrond</Label>
            <Input type="color" value={value.bgColor} onChange={e => onChange({ ...value, bgColor: e.target.value })} />
          </div>
          <div className="flex-1">
            <Label className="text-xs">Tekst</Label>
            <Input type="color" value={value.textColor} onChange={e => onChange({ ...value, textColor: e.target.value })} />
          </div>
        </div>
        <div>
          <Label className="text-xs">Type</Label>
          <Select value={scope.kind} onValueChange={(v) => setScopeKind(v as any)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="day">Dag (of dagbereik)</SelectItem>
              <SelectItem value="week">Week (of weekbereik)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Herhaling</Label>
          <Select value={value.recurrence} onValueChange={(v) => onChange({ ...value, recurrence: v as any })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="once">Eenmalig</SelectItem>
              <SelectItem value="yearly">Jaarlijks</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Notitie (tooltip)</Label>
          <Input value={value.note || ''} onChange={e => onChange({ ...value, note: e.target.value })} />
        </div>
        {scope.kind === 'day' ? (
          <>
            <div>
              <Label className="text-xs">Datum (van)</Label>
              <Input type="date" value={scope.from} onChange={e => onChange({ ...value, scope: { ...scope, from: e.target.value } })} />
            </div>
            <div>
              <Label className="text-xs">Datum (t/m, optioneel)</Label>
              <Input type="date" value={scope.to || ''} onChange={e => onChange({ ...value, scope: { ...scope, to: e.target.value || undefined } })} />
            </div>
            <div />
          </>
        ) : (
          <>
            <div>
              <Label className="text-xs">Jaar</Label>
              <Input
                value={scope.year === 'any' ? '' : String(scope.year)}
                placeholder="leeg = elk jaar"
                onChange={e => {
                  const v = e.target.value.trim();
                  onChange({ ...value, scope: { ...scope, year: v ? Number(v) : 'any' } });
                }}
              />
            </div>
            <div>
              <Label className="text-xs">Weeknummer</Label>
              <Input type="number" min={1} max={53} value={scope.week}
                onChange={e => onChange({ ...value, scope: { ...scope, week: Number(e.target.value) || 1 } })} />
            </div>
            <div>
              <Label className="text-xs">Aantal weken (optioneel)</Label>
              <Input type="number" min={1} max={10} value={scope.weeks || 1}
                onChange={e => onChange({ ...value, scope: { ...scope, weeks: Number(e.target.value) || 1 } })} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}