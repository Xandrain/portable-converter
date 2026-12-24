// An engine, a model or a voice that was not downloaded: how pages and workers know. Apart
// from errors.ts, whose texts the workers do not need.

/** The text of anything thrown: Error, string, or an object with a message. */
export function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") return err.message;
  return "";
}

/**
 * As told by fetch() and import() in Chrome, Firefox and Safari, by Emscripten and by the model
 * libraries. Some only give the HTTP status, or fail on the web page that a server sent
 * instead of the file.
 */
export const DOWNLOAD =
  /failed to fetch|load failed|network ?error|(internet|network) connection|imported module|module script failed|import ffmpeg|request failed|with status code|status code is not|ok status|HTTP [45]\d\d|\b[45]\d\d : http|fetching of the wasm|expected magic word|match magic number|\\0asm|trying to load file|locate file|access to file|config\.publicPath/i;

/**
 * The server had too many requests: in these words, or by the status of a file of the last
 * minute, which most libraries lose and the browser keeps (Chrome and Firefox).
 */
export function tooMany(text: string): boolean {
  if (/(HTTP |code:? |Error:? \(?)429\b/.test(text)) return true;
  const since = performance.now() - 60_000;
  return performance.getEntriesByType("resource").some((e) => e.startTime > since && (e as PerformanceResourceTiming).responseStatus === 429);
}

/** What a worker answers when it fails. The page cannot see the HTTP status of the files of a worker: it goes with the words. */
export async function reason(err: unknown): Promise<string> {
  const text = errorText(err) || String(err);
  if (!DOWNLOAD.test(text)) return text;
  await new Promise((resolve) => setTimeout(resolve, 50)); // the browser notes the status a little later
  return tooMany(text) && !text.includes("429") ? `HTTP 429: ${text}` : text;
}
