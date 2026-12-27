import { useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Plus, Trash2, Pencil, Save, X, ChevronUp, ChevronDown, CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import {
  getAllEvents, upsertEvent, deleteEvent,
} from '@/lib/events-storage';
import { EventItem, EVENT_ICONS, EventIconName, newEventId } from '@/lib/events-types';
import { EventBadges } from '@/components/EventBadges';
import {
  ColorPicker,
  ColorPickerContent,
  ColorPickerSwatch,
  ColorPickerTrigger,
} from '@/components/reui/color-picker';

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
  const [sortKey, setSortKey] = useState<'icon' | 'label' | 'kind' | 'when' | 'rec'>('when');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const toggleSort = (key: typeof sortKey) => {
    if (key === sortKey) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('asc'); }
  };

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
    const keyOf = (e: EventItem): string => {
      switch (sortKey) {
        case 'icon': return e.icon;
        case 'label': return e.label.toLowerCase();
        case 'kind': return e.scope.kind;
        case 'rec': return e.recurrence;
        default:
          return e.scope.kind === 'day' ? e.scope.from : `9999-W${String(e.scope.week).padStart(2, '0')}`;
      }
    };
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => keyOf(a).localeCompare(keyOf(b)) * dir);
  }, [filtered, sortKey, sortDir]);

  const SortHead = ({ k, children, className }: { k: typeof sortKey; children: React.ReactNode; className?: string }) => (
    <TableHead className={className}>
      <button type="button" className="flex items-center gap-0.5 hover:text-foreground" onClick={() => toggleSort(k)}>
        {children}
        {sortKey === k && (sortDir === 'asc' ? <ChevronUp className="h-2.5 w-2.5" /> : <ChevronDown className="h-2.5 w-2.5" />)}
      </button>
    </TableHead>
  );

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto p-2 md:p-4 space-y-3 md:space-y-4">
        <Card>
          <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 p-3 md:p-4">
            <CardTitle className="flex items-center gap-2 text-base md:text-lg">
              <CalendarDays className="h-5 w-5" /> Events & Notities
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={filterYear} onValueChange={setFilterYear}>
                <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle jaren</SelectItem>
                  {years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="sm" onClick={startNew}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Nieuw
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-2 md:p-4 pt-0">
            {editing && (
              <EditorForm
                value={editing}
                onChange={setEditing}
                onSave={save}
                onCancel={cancel}
              />
            )}
            <div className="overflow-x-auto -mx-2 px-2">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <SortHead k="icon" className="w-16 px-2 py-1 text-[10px]">Icoon</SortHead>
                    <SortHead k="label" className="px-2 py-1 text-[10px]">Label</SortHead>
                    <SortHead k="kind" className="w-24 px-2 py-1 text-[10px]">Type</SortHead>
                    <SortHead k="when" className="w-32 px-2 py-1 text-[10px]">Wanneer</SortHead>
                    <SortHead k="rec" className="w-20 px-2 py-1 text-[10px]">Herh.</SortHead>
                    <TableHead className="w-20 px-2 py-1 text-[10px] text-right">Acties</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sorted.map(e => (
                    <TableRow key={e.id} className="h-7">
                      <TableCell className="px-2 py-0.5"><EventBadges events={[e]} size="xs" /></TableCell>
                      <TableCell className="px-2 py-0.5 font-medium text-[10px] leading-tight">
                        {e.label}
                        {e.note && <div className="text-[9px] text-muted-foreground leading-none">{e.note}</div>}
                      </TableCell>
                      <TableCell className="px-2 py-0.5 text-[10px]">{e.scope.kind === 'day' ? 'Dag' : 'Week'}</TableCell>
                      <TableCell className="px-2 py-0.5 text-[10px] tabular-nums">
                        {e.scope.kind === 'day'
                          ? `${e.scope.from}${e.scope.to ? `–${e.scope.to}` : ''}`
                          : `${e.scope.year === 'any' ? 'elk jr' : e.scope.year} · W${e.scope.week}${e.scope.weeks && e.scope.weeks > 1 ? `–${e.scope.week + e.scope.weeks - 1}` : ''}`}
                      </TableCell>
                      <TableCell className="px-2 py-0.5 text-[10px]">{e.recurrence === 'yearly' ? 'Jaar' : '1x'}</TableCell>
                      <TableCell className="px-2 py-0.5 text-right">
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => startEdit(e)}><Pencil className="h-3 w-3" /></Button>
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => remove(e.id)}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {sorted.length === 0 && (
                    <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground text-xs py-6">Nog geen events. Klik "Nieuw" om te starten.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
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
    <div className="mb-3 p-2 md:p-3 border rounded-md bg-muted/30 space-y-2 md:space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <EventBadges events={[value]} size="xs" showLabel />
          <span className="text-xs text-muted-foreground">preview</span>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onCancel}><X className="h-3 w-3 mr-1" />Annuleren</Button>
          <Button size="sm" className="h-7 text-xs" onClick={onSave}><Save className="h-3 w-3 mr-1" />Opslaan</Button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div>
          <Label className="text-[10px]">Label</Label>
          <Input className="h-8 text-xs" value={value.label} onChange={e => onChange({ ...value, label: e.target.value })} placeholder="Koningsdag" />
        </div>
        <div>
          <Label className="text-[10px]">Icoon</Label>
          <IconPicker value={value.icon} onChange={(icon) => onChange({ ...value, icon })} />
        </div>
        <div className="flex gap-2">
          <ColorField
            label="Achtergrond"
            value={value.bgColor}
            onChange={(bgColor) => onChange({ ...value, bgColor })}
          />
          <ColorField
            label="Tekst"
            value={value.textColor}
            onChange={(textColor) => onChange({ ...value, textColor })}
          />
        </div>
        <div>
          <Label className="text-[10px]">Type</Label>
          <Select value={scope.kind} onValueChange={(v) => setScopeKind(v as any)}>
            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="day">Dag (of dagbereik)</SelectItem>
              <SelectItem value="week">Week (of weekbereik)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-[10px]">Herhaling</Label>
          <Select value={value.recurrence} onValueChange={(v) => onChange({ ...value, recurrence: v as any })}>
            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="once">Eenmalig</SelectItem>
              <SelectItem value="yearly">Jaarlijks</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-[10px]">Notitie (tooltip)</Label>
          <Input className="h-8 text-xs" value={value.note || ''} onChange={e => onChange({ ...value, note: e.target.value })} />
        </div>
        {scope.kind === 'day' ? (
          <>
            <div>
              <Label className="text-[10px]">Datum (van)</Label>
              <Input type="date" className="h-8 text-xs" value={scope.from} onChange={e => onChange({ ...value, scope: { ...scope, from: e.target.value } })} />
            </div>
            <div>
              <Label className="text-[10px]">Datum (t/m, optioneel)</Label>
              <Input type="date" className="h-8 text-xs" value={scope.to || ''} onChange={e => onChange({ ...value, scope: { ...scope, to: e.target.value || undefined } })} />
            </div>
            <div />
          </>
        ) : (
          <>
            <div>
              <Label className="text-[10px]">Jaar</Label>
              <Input
                className="h-8 text-xs"
                value={scope.year === 'any' ? '' : String(scope.year)}
                placeholder="leeg = elk jaar"
                onChange={e => {
                  const v = e.target.value.trim();
                  onChange({ ...value, scope: { ...scope, year: v ? Number(v) : 'any' } });
                }}
              />
            </div>
            <div>
              <Label className="text-[10px]">Weeknummer</Label>
              <Input className="h-8 text-xs" type="number" min={1} max={53} value={scope.week}
                onChange={e => onChange({ ...value, scope: { ...scope, week: Number(e.target.value) || 1 } })} />
            </div>
            <div>
              <Label className="text-[10px]">Aantal weken (optioneel)</Label>
              <Input className="h-8 text-xs" type="number" min={1} max={10} value={scope.weeks || 1}
                onChange={e => onChange({ ...value, scope: { ...scope, weeks: Number(e.target.value) || 1 } })} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = `event-${label.toLowerCase()}`;

  return (
    <div className="min-w-0 flex-1">
      <Label id={`${id}-label`} className="sr-only">{label}</Label>
      <ColorPicker
        id={id}
        value={value}
        onValueChange={(next) => next && onChange(next)}
        aria-labelledby={`${id}-label`}
      >
        <ColorPickerTrigger
          variant="outline"
          className="h-9 w-full justify-between gap-2 px-3 text-[10px] font-medium shadow-xs"
        >
          <span className="truncate !text-[10px] leading-none">{label}</span>
          <span className="flex min-w-0 items-center gap-2">
            <ColorPickerSwatch color={value} className="size-5 rounded-[4px]" />
            <span className="font-sans text-xs tabular-nums">{value.toUpperCase()}</span>
          </span>
        </ColorPickerTrigger>
        <ColorPickerContent />
      </ColorPicker>
    </div>
  )
}

function IconPicker({ value, onChange }: { value: EventIconName; onChange: (icon: EventIconName) => void }) {
  const SelectedIcon = EVENT_ICONS[value] || EVENT_ICONS.Star;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 w-9 p-0">
          <SelectedIcon className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[280px] p-2" align="start">
        <ScrollArea className="h-[240px]">
          <div className="grid grid-cols-6 gap-1">
            {ICON_NAMES.map((name) => {
              const Icon = EVENT_ICONS[name];
              return (
                <Button
                  key={name}
                  variant={value === name ? 'default' : 'ghost'}
                  size="icon"
                  className="h-8 w-8 p-0"
                  onClick={() => onChange(name)}
                >
                  <Icon className="h-4 w-4" />
                </Button>
              );
            })}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
