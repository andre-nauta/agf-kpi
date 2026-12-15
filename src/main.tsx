import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initArticleStorage } from "./lib/article-storage";
import { initDervingStorage } from "./lib/derving-storage";
import { initArticleActies } from "./lib/article-actie-storage";
import { initArticleMetaStorage } from "./lib/article-meta-storage";
import { initOosStorage } from "./lib/oos-storage";
import { migrateArticleInfoToMeta, slimStoredWeekRowsOnce } from "./lib/article-info-migrate";


// TIJDELIJKE DIAGNOSE: toon runtime-fouten zichtbaar onderaan het scherm.
const toonFout = (soort: string, detail: string) => {
  try {
    let el = document.getElementById("fout-overlay");
    if (!el) {
      el = document.createElement("div");
      el.id = "fout-overlay";
      el.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#fef2f2;color:#7f1d1d;font:11px/1.4 ui-monospace,monospace;padding:8px 10px;white-space:pre-wrap;max-height:50vh;overflow:auto;border-top:2px solid #ef4444;";
      document.body.appendChild(el);
    }
    el.textContent += (el.textContent ? "\n\n" : "") + soort + ": " + detail;
  } catch { /* negeer */ }
};
window.addEventListener("error", (e) => {
  const err: any = e.error;
  toonFout("Fout", (err && (err.stack || err.message)) || e.message);
});
window.addEventListener("unhandledrejection", (e) => {
  const r: any = e.reason;
  toonFout("Promise-fout", (r && (r.stack || r.message)) || String(r));
});

const root = createRoot(document.getElementById("root")!);

Promise.all([initArticleStorage(), initDervingStorage(), initArticleActies(), initArticleMetaStorage(), initOosStorage()])
  .then(() => migrateArticleInfoToMeta())
  .then(() => { slimStoredWeekRowsOnce(); })
  .catch((e) => console.error("Storage init mislukt", e))
  .finally(() => {
    try {
      root.render(<App />);
    } catch (e: any) {
      toonFout("Render-fout", e?.stack || String(e));
    }
  });
