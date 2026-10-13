import { useEffect, useMemo, useState } from 'react';
import { Header } from '@/components/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Database, HardDrive, Table2, ChevronRight, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

type TableInfo = {
  source: 'IndexedDB' | 'localStorage';
  db: string;
  name: string;
  keyPath?: string | null;
  rows: { key: string; value: unknown }[];
  bytes: number;
};

const sizeOf = (v: unknown) => {
  try { return new Blob([typeof v === 'string' ? v : JSON.stringify(v)]).size; } catch { return 0; }
};
const fmtBytes = (b: number) =>
  b > 1048576 ? `${(b / 1048576).toFixed(2)} MB` : b > 1024 ? `${(b / 1024).toFixed(1)} KB` : `${b} B`;

function openDb(name: string): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(name);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function readStore(db: IDBDatabase, store: string) {
  return new Promise<{ rows: { key: string; value: unknown }[]; keyPath: string | null }>((res, rej) => {
    const tx = db.transaction(store, 'readonly');
    const os = tx.objectStore(store);
    const rows: { key: string; value: unknown }[] = [];
    const cur = os.openCursor();
    cur.onsuccess = () => {
      const c = cur.result;
      if (c) { rows.push({ key: String(c.key), value: c.value }); c.continue(); }
      else res({ rows, keyPath: Array.isArray(os.keyPath) ? os.keyPath.join(',') : os.keyPath });
    };
    cur.onerror = () => rej(cur.error);
  });
}

async function loadAll(): Promise<TableInfo[]> {
  const out: TableInfo[] = [];
  const dbs = (indexedDB as any).databases ? await (indexedDB as any).databases() : [{ name: 'kpi-articles-db' }];
  for (const { name } of dbs) {
    if (!name) continue;
    try {
      const db = await openDb(name);
      for (const store of Array.from(db.objectStoreNames)) {
        const { rows, keyPath } = await readStore(db, store);
        out.push({ source: 'IndexedDB', db: name, name: store, keyPath, rows, bytes: rows.reduce((s, r) => s + sizeOf(r.value), 0) });
      }
      db.close();
    } catch { /* skip */ }
  }
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    const raw = localStorage.getItem(k) || '';
    let parsed: unknown = raw;
    try { parsed = JSON.parse(raw); } catch { /* plain text */ }
    const rows = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? Object.entries(parsed as Record<string, unknown>).map(([key, value]) => ({ key, value }))
      : Array.isArray(parsed)
        ? parsed.map((value, idx) => ({ key: String(idx), value }))
        : [{ key: '(waarde)', value: parsed }];
    out.push({ source: 'localStorage', db: 'localStorage', name: k, rows, bytes: sizeOf(raw) });
  }
  return out;
}

/** Veldnamen verzamelen uit (een steekproef van) de rijen */
function fieldsOf(rows: { value: unknown }[]) {
  const f = new Map<string, string>();
  for (const r of rows.slice(0, 200)) {
    const v = r.value;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [k, x] of Object.entries(v)) {
        if (!f.has(k)) f.set(k, Array.isArray(x) ? `lijst (${x.length})` : x === null ? 'leeg' : typeof x === 'object' ? 'object' : typeof x);
      }
    }
  }
  return Array.from(f.entries());
}

const preview = (v: unknown) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s.length > 160 ? s.slice(0, 160) + '…' : s;
};

function TableCard({ t }: { t: TableInfo }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const fields = useMemo(() => fieldsOf(t.rows), [t.rows]);
  const filtered = useMemo(() => t.rows.filter(r => !q || r.key.toLowerCase().includes(q.toLowerCase())), [t.rows, q]);
  const selRow = t.rows.find(r => r.key === sel);

  return (
    <div className="rounded-md border bg-card">
      <button onClick={() => setOpen(o => !o)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted">
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        <Table2 className="h-4 w-4 text-muted-foreground" />
        <span className="font-medium">{t.name}</span>
        {t.keyPath && <span className="text-xs text-muted-foreground">sleutel: {t.keyPath}</span>}
        <span className="ml-auto text-xs text-muted-foreground">{t.rows.length} rijen · {fmtBytes(t.bytes)}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t p-3">
          {fields.length > 0 && (
            <div>
              <div className="mb-1 text-xs font-semibold text-muted-foreground">Velden</div>
              <div className="flex flex-wrap gap-1">
                {fields.map(([k, type]) => (
                  <span key={k} className="rounded bg-muted px-1.5 py-0.5 text-[11px]">{k} <span className="text-muted-foreground">({type})</span></span>
                ))}
              </div>
            </div>
          )}
          <Input placeholder="Zoek op sleutel…" value={q} onChange={e => setQ(e.target.value)} className="h-8 text-xs" />
          <div className="grid gap-3 md:grid-cols-2">
            <div className="max-h-96 overflow-auto rounded border">
              {filtered.slice(0, 500).map(r => (
                <button key={r.key} onClick={() => setSel(r.key)}
                  className={cn('block w-full border-b px-2 py-1 text-left text-[11px] hover:bg-muted', sel === r.key && 'bg-muted')}>
                  <div className="font-medium">{r.key}</div>
                  <div className="truncate text-muted-foreground">{preview(r.value)}</div>
                </button>
              ))}
              {filtered.length > 500 && <div className="p-2 text-[11px] text-muted-foreground">Eerste 500 van {filtered.length} getoond — zoek om te verfijnen.</div>}
            </div>
            <pre className="max-h-96 overflow-auto rounded border bg-muted/40 p-2 text-[11px]">
              {selRow ? JSON.stringify(selRow.value, null, 2) : 'Klik op een rij om de inhoud te zien.'}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DatabaseBeheer() {
  const [tables, setTables] = useState<TableInfo[] | null>(null);
  useEffect(() => { loadAll().then(setTables); }, []);

  const groups = useMemo(() => {
    const m = new Map<string, TableInfo[]>();
    for (const t of tables || []) {
      const k = `${t.source}|${t.db}`;
      m.set(k, [...(m.get(k) || []), t]);
    }
    return Array.from(m.entries());
  }, [tables]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto space-y-4 px-4 py-4">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5" />
          <h1 className="text-lg font-semibold">Database overzicht</h1>
          <span className="text-xs text-muted-foreground">(alleen lezen)</span>
        </div>
        {!tables && <p className="text-sm text-muted-foreground">Laden…</p>}
        {groups.map(([k, ts]) => {
          const [source, db] = k.split('|');
          const total = ts.reduce((s, t) => s + t.bytes, 0);
          return (
            <Card key={k}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  {source === 'IndexedDB' ? <Database className="h-4 w-4" /> : <HardDrive className="h-4 w-4" />}
                  {source === 'IndexedDB' ? `IndexedDB: ${db}` : 'localStorage'}
                  <span className="ml-auto text-xs font-normal text-muted-foreground">{ts.length} tabellen · {fmtBytes(total)}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {ts.map(t => <TableCard key={t.name} t={t} />)}
              </CardContent>
            </Card>
          );
        })}
      </main>
    </div>
  );
}
