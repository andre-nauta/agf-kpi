"use client";

import { openFile } from "./local-db";
import { saveFile } from "./local-db";
import { exportFile } from "./local-db";

/**
 * Creates a new empty article file with a unique name.
 * The file is stored in IndexedDB via the local-db helper.
 */
export async function newFile() {
  const db = await openFile();
  const key = `new_${Date.now()}`;
  await saveFile(key, { title: "Nieuw bestand", content: "" });
  // Notify any listeners that the article metadata may have changed  window.dispatchEvent(new CustomEvent("article-meta-changed"));
  // Return the filename so callers can open it if they wish
  return { filename: key, weekCount: 0 };
}