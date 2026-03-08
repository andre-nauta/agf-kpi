

## Plan: Gemiddelde besteding met centen tonen

**Wat:** Een tweede format-functie toevoegen in `src/pages/Periodes.tsx` specifiek voor de gemiddelde besteding, die wél centen toont (bijv. € 1,23).

**Hoe:**
1. Een nieuwe functie `formatBesteding` aanmaken met `minimumFractionDigits: 2, maximumFractionDigits: 2`
2. Alle plekken waar besteding wordt getoond (de 4 cellen: curr.besteding, prev.besteding in de rijen + totaalrij) wijzigen van `formatCurrency` naar `formatBesteding`

**Bestanden:** Alleen `src/pages/Periodes.tsx`

