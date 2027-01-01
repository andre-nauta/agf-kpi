import { DAYS, calcBesteding, type Day, type DayData, type WeekData } from './kpi-types';
import { getStoredWeekData } from './kpi-storage';
import { getIsoYearWeek } from './weather-service';

const DAY_SHORT: Record<Day, string> = {
  maandag: 'Ma',
  dinsdag: 'Di',
  woensdag: 'Wo',
  donderdag: 'Do',
  vrijdag: 'Vr',
  zaterdag: 'Za',
};

export interface DagKolom {
  day: Day;
  label: string;
  datum: string;
  jaar: number;
  week: number;
}

export interface OnCompRow {
  label: string;
  omzet1: number;
  omzet2: number;
  klanten1: number;
  klanten2: number;
  besteding1: number;
  besteding2: number;
}

export type WeekLookup = (jaar: number, week: number) => WeekData | undefined;

function bouwDagKolom(datum: string): DagKolom {
  const d = new Date(`${datum}T00:00:00Z`);
  const dow = d.getUTCDay();
  const day = DAYS[dow - 1];
  if (!day) throw new Error(`Geen openingsdag voor ${datum}`);
  const iso = getIsoYearWeek(datum);
  return {
    day,
    label: `${DAY_SHORT[day]} ${d.getUTCDate()}`,
    datum,
    jaar: iso.year,
    week: iso.week,
  };
}

function datumMinusDagen(datum: string, dagen: number): string {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dagen);
  return d.toISOString().slice(0, 10);
}

function dagDatumLabel(dag: DagKolom): string {
  return `${dag.label} dec`;
}

export function bouwOnDagen(decemberJaar: number): DagKolom[] {
  const kolommen: DagKolom[] = [];
  const d = new Date(Date.UTC(decemberJaar, 11, 31));
  while (kolommen.length < 4 && d.getUTCMonth() === 11) {
    if (d.getUTCDay() !== 0) {
      kolommen.push(bouwDagKolom(d.toISOString().slice(0, 10)));
    }
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return kolommen.reverse();
}

/** De vier koopdagen vlak voor kerst: vanaf 24 december teruggeteld, waarbij
 *  zondagen (gesloten) worden overgeslagen. 25 en 26 december (gesloten
 *  kerstdagen) liggen na de 24e en komen daarom nooit in de lijst. */
export function bouwKerstDagen(decemberJaar: number): DagKolom[] {
  const kolommen: DagKolom[] = [];
  const d = new Date(Date.UTC(decemberJaar, 11, 24));
  while (kolommen.length < 4) {
    if (d.getUTCDay() !== 0) {
      kolommen.push(bouwDagKolom(d.toISOString().slice(0, 10)));
    }
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return kolommen.reverse();
}

function getDagData(dag: DagKolom, lookup: WeekLookup): DayData {
  const direct = lookup(dag.jaar, dag.week)?.days[dag.day];
  if (direct) return direct;

  const kalenderJaar = Number(dag.datum.slice(0, 4));
  if (kalenderJaar !== dag.jaar) {
    const kalenderWeek = lookup(kalenderJaar, dag.week)?.days[dag.day];
    if (kalenderWeek) return kalenderWeek;
  }

  return { omzet: 0, klanten: 0 };
}

function buildRow(label: string, dag1: DagKolom, dag2: DagKolom, lookup: WeekLookup): OnCompRow {
  const data1 = getDagData(dag1, lookup);
  const data2 = getDagData(dag2, lookup);
  return {
    label,
    omzet1: data1.omzet,
    omzet2: data2.omzet,
    klanten1: data1.klanten,
    klanten2: data2.klanten,
    besteding1: calcBesteding(data1.omzet, data1.klanten),
    besteding2: calcBesteding(data2.omzet, data2.klanten),
  };
}

export function buildOnRows(
  dagenA: DagKolom[],
  dagenB: DagKolom[],
  lookup: WeekLookup = getStoredWeekData,
): OnCompRow[] {
  return dagenA.map((a, i) => {
    const b = dagenB[i];
    return buildRow(`${dagDatumLabel(a)} / ${dagDatumLabel(b)}`, a, b, lookup);
  });
}

export function buildKerstRefRows(
  dagen: DagKolom[],
  lookup: WeekLookup = getStoredWeekData,
): OnCompRow[] {
  return dagen.map(k => {
    const ref = bouwDagKolom(datumMinusDagen(k.datum, 7));
    return buildRow(`${dagDatumLabel(ref)} / ${dagDatumLabel(k)}`, ref, k, lookup);
  });
}
