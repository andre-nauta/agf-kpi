import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initArticleStorage } from "./lib/article-storage";
import { initDervingStorage } from "./lib/derving-storage";
import { initArticleActies } from "./lib/article-actie-storage";

const root = createRoot(document.getElementById("root")!);

Promise.all([initArticleStorage(), initDervingStorage(), initArticleActies()])
  .catch((e) => console.error("Storage init mislukt", e))
  .finally(() => root.render(<App />));
