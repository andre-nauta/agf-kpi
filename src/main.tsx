import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initArticleStorage, migrateArticleMasterDataFromWeeks } from "./lib/article-storage";
import { initDervingStorage } from "./lib/derving-storage";
import { initArticleActies } from "./lib/article-actie-storage";
import { initArticleMetaStorage } from "./lib/article-meta-storage";

const root = createRoot(document.getElementById("root")!);

Promise.all([initArticleStorage(), initDervingStorage(), initArticleActies(), initArticleMetaStorage()])
  .catch((e) => console.error("Storage init mislukt", e))
  .finally(() => {
    migrateArticleMasterDataFromWeeks();
    root.render(<App />);
  });
