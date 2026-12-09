// "About 2 min left": shown during long runs, once the estimate is worth anything
// (after 3 seconds and 3 % of the work) and only when more than 5 seconds remain.
import { t } from "./i18n";

export class Eta {
  private readonly start = performance.now();

  text(fraction: number): string {
    const elapsed = (performance.now() - this.start) / 1000;
    if (elapsed < 3 || fraction < 0.03 || fraction >= 1) return "";
    const left = (elapsed / fraction) * (1 - fraction);
    if (left < 5) return "";
    return t("About {time} left", { time: left < 60 ? t("{n} s", { n: Math.round(left / 5) * 5 || 5 }) : t("{n} min", { n: Math.round(left / 60) }) });
  }
}
