import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initArticleStorage } from "./lib/article-storage";
import { initDervingStorage } from "./lib/derving-storage";
import { initArticleActies } from "./lib/article-actie-storage";
import { initKpiStorage } from "./lib/kpi-storage";
import { initArticleMetaStorage } from "./lib/article-meta-storage";
import { initWeatherStorage } from "./lib/weather-storage";
import { initWeatherColorsStorage } from "./lib/weather-colors-storage";
import { initWeatherWmoStorage } from "./lib/weather-wmo-storage";
import { initEventsStorage } from "./lib/events-storage";
import { initFileSettingsStorage } from "./lib/kpi-file";

const root = createRoot(document.getElementById("root")!);

Promise.all([
  initArticleStorage(),
  initDervingStorage(),
  initArticleActies(),
  initKpiStorage(),
  initArticleMetaStorage(),
  initWeatherStorage(),
  initWeatherColorsStorage(),
  initWeatherWmoStorage(),
  initEventsStorage(),
  initFileSettingsStorage(),
])
  .catch((e) => console.error("Storage init mislukt", e))
  .finally(() => root.render(<App />));
