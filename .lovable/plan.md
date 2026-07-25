## Doel
Een flexibel notitie/event-systeem waarmee je icoontjes kunt hangen aan dagen of weken (Pasen, Hemelvaart, Koningsdag, fietsevenement, schoolvakanties, etc.). Zichtbaar op de home dagtabel en op alle andere pagina's waar dag/week getoond wordt. Jaarlijks terugkerend of eenmalig. Opgeslagen in het KPI JSON-bestand zodat het meereist met je export.

## Nieuwe pagina: `/events` (Events & Notities)
Bereikbaar via hamburger-menu. Bevat:
- **Lijst met alle events**, sorteerbaar en filterbaar op jaar/type.
- **Toevoegen/bewerken formulier** met velden:
  - Label (bijv. "Koningsdag", "Fietsronde Barendrecht")
  - Icoon (kiezen uit Lucide set: `Egg`, `Flag`, `Bike`, `GraduationCap`, `PartyPopper`, `Church`, `Star`, `AlertTriangle`, `Sun`, `Snowflake`, `Gift`, `Heart`, …)
  - Kleur (achtergrond + tekst, zelfde swatch-pattern als weer-iconen)
  - Type: **Dag** (één datum of dagbereik) of **Week** (ISO-weeknummer of weekbereik)
  - Herhaling: **Eenmalig** (specifiek jaar) of **Jaarlijks** (elk jaar op dezelfde datum/week)
  - Optioneel: notitie-tekst (tooltip)
- **Presets-knop** om standaard NL-feestdagen + schoolvakanties (regio Zuid) in één klik toe te voegen als jaarlijkse events.

## Weergave op bestaande pagina's

**Home dagtabel** (`DashboardDailyPerformanceCard`)
- Onder/naast de weerbadge een tweede badge met event-icoon + kleur.
- Meerdere events op dezelfde dag: naast elkaar, met tooltip die alle labels toont.

**Overal waar dag/week getoond wordt**
- Kleine icoon-chip naast de datum/week-label in:
  - Periodes-tabel (weekrij)
  - Omzet/Klanten/Besteding tabellen (weekrij)
  - Verkoop-statistieken, Derving-periodes, Jaar/Pasen/Pinksteren pagina's
  - Week-detail popups
  - Weer-pagina (dagrijen)
- In grafieken: subtiele marker (dot met icoon) op de x-as of tooltip-regel bij die week/dag.

Om herhaling te voorkomen komt er één shared helper + component:
- `getEventsForDay(date)` en `getEventsForWeek(year, week)` — resolven jaarlijkse events automatisch naar het huidige jaar.
- `<EventBadges dayOrWeek={…} size="sm" />` — herbruikbaar component.

## Datamodel

Toegevoegd aan het KPI JSON-bestand (nieuwe top-level key `events`, migratie-safe: ontbreekt in oude bestanden ⇒ lege array).

```ts
type EventItem = {
  id: string;
  label: string;
  icon: string;              // Lucide icoonnaam
  bgColor: string;           // hex
  textColor: string;         // hex
  note?: string;
  scope:
    | { kind: 'day';  from: string; to?: string }  // ISO date(s), YYYY-MM-DD
    | { kind: 'week'; year: number | 'any'; week: number; weeks?: number }; // weeks=aantal aaneengesloten weken
  recurrence: 'once' | 'yearly';
};
```

Toelichting:
- `recurrence: 'yearly'` + `scope.kind: 'day'` ⇒ maand+dag wordt hergebruikt (Koningsdag = 04-27).
- `recurrence: 'yearly'` + `scope.kind: 'week'` ⇒ `year: 'any'`, gebruikt alleen weeknummer (schoolvakantie week 18).
- `recurrence: 'once'` ⇒ exacte datum of jaar+week.
- Beweegbare feestdagen (Pasen, Hemelvaart, Pinksteren) worden als **jaarlijks berekend** opgeslagen via een klein `holidays.ts` helper (bekend algoritme voor Pasen ⇒ afgeleiden), zodat één preset alle jaren dekt zonder handmatig invoeren.

## Opslag & migratie
- Uitbreiden van `kpi-file.ts` v6 → v7 met `events` array.
- Bij inladen van ouder bestand: `events = []` toevoegen, geen breaking change.
- Export/import blijft compact (positioneel array voor events).

## Bestandsoverzicht

Nieuw:
- `src/lib/events-types.ts` — `EventItem` + preset-definities.
- `src/lib/events-storage.ts` — CRUD + `getEventsForDay/Week` resolvers + jaarlijkse expansie + Pasen-algoritme.
- `src/lib/holidays.ts` — bereken NL feestdagen per jaar (Pasen, Hemelvaart, Pinksteren, Koningsdag, etc.).
- `src/components/EventBadges.tsx` — herbruikbare icoon-chip(s) met tooltip.
- `src/pages/Events.tsx` — beheerpagina met lijst, formulier en presets.

Gewijzigd:
- `src/App.tsx` — route `/events`.
- `src/components/AppMenu.tsx` — link naar Events.
- `src/lib/kpi-file.ts` — v7 migratie + events in export/import.
- `src/components/DashboardDailyPerformanceCard.tsx` — event-badge naast weer.
- Pagina's met week/dag-labels: `Periodes`, `Omzet`, `Klanten`, `Besteding`, `Jaar`, `Pasen`, `Pinksteren`, `Verkoop`, `VerkoopStatistieken`, `Derving*`, `Weer`, `WeerAnalyse`, `WeekDetailPopup`, `DervingWeekDetailPopup` — inline `<EventBadges />` naast bestaande dag/week-labels.

## Aanpak in stappen
1. Datamodel + storage + holidays-helper + v7-migratie.
2. Beheerpagina `/events` met CRUD en presets (feestdagen + schoolvakanties regio Zuid als startset).
3. `EventBadges` component + integratie in home dagtabel.
4. Uitrollen `EventBadges` naar alle week/dag-tabellen en popups.
5. Subtiele marker in grafieken (alleen tooltip-regel om visuele ruis te vermijden).