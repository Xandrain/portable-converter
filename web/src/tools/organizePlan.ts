// The pages of "Organize a PDF" as qpdf takes them: the kept pages in their new order,
// then the rotations, numbered in the new order.
import { t } from "../i18n";
import { Told } from "../errors";
export interface PageState {
  /** Page number in the original PDF, from 1. */
  source: number;
  /** Quarter turns clockwise added: 0, 90, 180, 270. */
  rotate: number;
  deleted: boolean;
}

export function organizePlan(pages: PageState[]): { range: string; turns: string[] } {
  const kept = pages.filter((p) => !p.deleted);
  if (!kept.length) throw new Told(t("Every page is deleted."));
  const turns: string[] = [];
  for (const angle of [90, 180, 270]) {
    const at = kept.flatMap((p, i) => (p.rotate === angle ? [i + 1] : []));
    if (at.length) turns.push(`--rotate=+${angle}:${at.join(",")}`);
  }
  return { range: kept.map((p) => p.source).join(","), turns };
}

/** Nothing changed: same pages, same order, no rotation. */
export function unchanged(pages: PageState[]): boolean {
  return pages.every((p, i) => p.source === i + 1 && !p.rotate && !p.deleted);
}
