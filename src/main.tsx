import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initArticleStorage } from "./lib/article-storage";
import { initDervingStorage } from "./lib/derving-storage";
import { initArticleActies } from "./lib/article-actie-storage";
import { initArticleMetaStorage } from "./lib/article-meta-storage";
import { migrateArticleInfoToMeta, slimStoredWeekRowsOnce } from "./lib/article-info-migrate";

const root = createRoot(document.getElementById("root")!);

Promise.all([initArticleStorage(), initDervingStorage(), initArticleActies(), initArticleMetaStorage()])
  .then(() => migrateArticleInfoToMeta())
  .then(() => { slimStoredWeekRowsOnce(); })
  .catch((e) => console.error("Storage init mislukt", e))
  .finally(() => root.render(<App />));
