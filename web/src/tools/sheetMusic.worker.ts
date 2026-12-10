// Loads the sheet music index and answers the searches of the page, off the main thread
// (building the search strings of ~300,000 works takes a moment).
import type { SheetIndex } from "../../shared/sheetmusic.mjs";
import { SheetSearch } from "./sheetMusicSearch";

let engine: SheetSearch | undefined;

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data as { type: "load"; url: string } | { type: "search"; id: number; query: string; limit: number; viewable: boolean };
  if (msg.type === "load") {
    try {
      const res = await fetch(msg.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const index = (await res.json()) as SheetIndex;
      engine = new SheetSearch(index);
      postMessage({ type: "ready", works: engine.size, date: index.date, lieder: index.lieder ?? null, viewable: engine.viewableCount });
    } catch (err) {
      postMessage({ type: "error", message: String(err) });
    }
  } else if (engine) {
    postMessage({ type: "results", id: msg.id, ...engine.search(msg.query, msg.limit, msg.viewable) });
  }
};
