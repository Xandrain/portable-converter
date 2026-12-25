// "About 2 min left": shown during long runs, once the estimate is worth anything
// (after 3 seconds and 3 % of the work) and only when more than 5 seconds remain.
import { t } from "./i18n";

export class Eta {
  private start = performance.now();
  private from = 0;
  private last = 0;

  text(fraction: number): string {
    // Back to the start: a download is over, the work itself begins and has its own pace.
    if (fraction < this.last) {
      this.start = performance.now();
      this.from = fraction;
    }
    this.last = fraction;
    const elapsed = (performance.now() - this.start) / 1000;
    const done = fraction - this.from;
    if (elapsed < 3 || done < 0.03 || fraction >= 1) return "";
    const left = (elapsed / done) * (1 - fraction);
    if (left < 5) return "";
    return t("About {time} left", { time: left < 60 ? t("{n} s", { n: Math.round(left / 5) * 5 || 5 }) : t("{n} min", { n: Math.round(left / 60) }) });
  }
}
