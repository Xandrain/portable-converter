// Files the browser may not manage to hold in memory. Engines work on whole files in
// memory; iPhones and iPads stop a tab far earlier than desktops. The user is told
// before starting, not after a crash.
import { t } from "./i18n";

const IOS = typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/** Size from which a file is likely too big for this device. */
export const LARGE_FILE = IOS ? 300e6 : 2e9;

/** The warning for the biggest file over the limit, or "". */
export function largeFileNote(files: File[], formatSize: (n: number) => string): string {
  const big = files.filter((f) => f.size >= LARGE_FILE).sort((a, b) => b.size - a.size)[0];
  return big ? t("{name} is very large ({size}): this browser may run out of memory.", { name: big.name, size: formatSize(big.size) }) : "";
}

/** Missing what every tool needs: an old browser. */
export function unsupportedBrowser(): boolean {
  return typeof WebAssembly !== "object" || typeof Worker !== "function" || typeof Blob !== "function";
}
