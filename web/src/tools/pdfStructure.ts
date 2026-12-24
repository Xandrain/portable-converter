// What a page leaves behind when it is taken out of a PDF (Split, Organize), and what a
// PDF needs before it joins another one (Merge).
// qpdf empties the page itself, but the rest of the document still holds what was on it:
// bookmark titles, answers of a form, notes, attached files, descriptions for screen
// readers. That would travel unseen in the new file. From the structure of the document
// (qpdf --json-output), these functions work out what to change before qpdf takes the
// pages (--update-from-json). Only dictionaries are read here, never the streams.

export type Json = null | boolean | number | string | Json[] | Dict;
export interface Dict {
  [key: string]: Json;
}
interface Entry {
  value?: Json;
  stream?: { dict: Dict; data?: string };
}
/** The JSON of qpdf: a header, then the objects ("obj:12 0 R", "trailer"). */
export interface Structure {
  qpdf: [Dict, Record<string, Entry>];
}

/** "12 0 R". Names start with "/", texts with "u:", bytes with "b:". */
const isRef = (v: Json | undefined): v is string => typeof v === "string" && /^\d/.test(v);
const isDict = (v: Json | undefined): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);

class Pdf {
  /** The page objects, in order. */
  readonly pages: string[] = [];
  readonly catalog: Dict;
  /** The page objects and the nodes above them: a walk stops there. */
  private readonly tree = new Set<string>();
  private readonly inherited: Json[] = [];
  private readonly objects: Record<string, Entry>;
  private readonly changes = new Map<string, Json>();
  private named: Map<string, Json> | null = null;
  /** The lists given to drawn fonts (drawnFonts). */
  private readonly lent = new Map<string, Dict>();
  /** What is on the pages that stay (protect). */
  private shown = new Set<string>();
  /** The highest object number, once objects are added. */
  private last?: number;

  constructor(private readonly file: Structure) {
    this.objects = file.qpdf[1];
    const catalog = this.open(this.dict(this.objects.trailer?.value)["/Root"]);
    if (!catalog) throw new Error("no catalog");
    this.catalog = catalog;
    this.readTree(catalog["/Pages"]);
  }

  private readTree(node: Json): void {
    if (!isRef(node)) throw new Error("a page is not an object of its own");
    const { "/Kids": kids, "/Resources": resources } = this.dict(node);
    if (kids === undefined) {
      this.pages.push(node);
      this.tree.add(node);
      return;
    }
    if (this.tree.has(node)) throw new Error("the page tree has a loop");
    this.tree.add(node);
    if (resources) this.inherited.push(resources);
    for (const kid of this.list(kids)) if (isDict(this.get(kid))) this.readTree(kid);
  }

  /** What a reference points at; any other value is itself. */
  get(v: Json | undefined): Json {
    if (!isRef(v)) return v ?? null;
    if (this.changes.has(v)) return this.changes.get(v)!;
    const entry = this.objects[`obj:${v}`];
    return entry?.value ?? entry?.stream?.dict ?? null;
  }

  dict(v: Json | undefined): Dict {
    const d = this.get(v);
    return isDict(d) ? d : {};
  }

  list(v: Json | undefined): Json[] {
    const l = this.get(v);
    return Array.isArray(l) ? l : l === null ? [] : [v!];
  }

  /** A dictionary to change. One written inside another needs that one opened first. */
  open(v: Json | undefined): Dict | null {
    if (!isRef(v)) return isDict(v) ? v : null;
    if (!this.changes.has(v)) {
      const value = this.objects[`obj:${v}`]?.value;
      if (!isDict(value)) return null;
      this.changes.set(v, structuredClone(value));
    }
    return this.changes.get(v) as Dict | null;
  }

  /** Gives a value an object of its own. */
  add(value: Json): string {
    this.last ??= Number(this.file.qpdf[0].maxobjectid);
    const ref = `${++this.last} 0 R`;
    this.changes.set(ref, value);
    return ref;
  }

  /** A page, or a node above the pages: in a damaged file a field or a bookmark may lead there. */
  inTree(v: Json | undefined): boolean {
    return isRef(v) && this.tree.has(v);
  }

  /**
   * Whatever a damaged form or list of bookmarks says, what these pages show is never
   * emptied: their text, pictures and fonts, and the look of their notes and fields.
   */
  protect(pages: Iterable<string>): void {
    const shown = [...pages].flatMap((page) => {
      const { "/Contents": text, "/Resources": resources } = this.dict(page);
      return [text, resources, ...this.list(this.dict(page)["/Annots"]).map((a) => this.dict(a)["/AP"])];
    });
    this.shown = this.reach([], [...shown, ...this.inherited]);
  }

  /** Empties an object: nothing of it stays, wherever it is still mentioned. The pages are for qpdf. */
  drop(ref: string): void {
    if (!this.inTree(ref) && !this.shown.has(ref)) this.changes.set(ref, null);
  }

  dropped(v: Json | undefined): boolean {
    return isRef(v) && this.changes.get(v) === null;
  }

  /** The notes, links and form fields of a page (those that are objects of their own). */
  annotations(page: string): string[] {
    return this.list(this.dict(page)["/Annots"]).filter(isRef);
  }

  /** Every object the page leads to, without going through another page. */
  reach(pages: Iterable<string>, more: (Json | undefined)[] = []): Set<string> {
    const seen = new Set<string>();
    const todo: (Json | undefined)[] = [...more];
    for (const page of pages) todo.push(...Object.values(this.dict(page)));
    while (todo.length) {
      const v = todo.pop();
      if (isRef(v)) {
        if (seen.has(v) || this.tree.has(v)) continue;
        seen.add(v);
        todo.push(this.get(v));
      } else if (typeof v === "object" && v !== null) {
        for (const child of Object.values(v)) if (typeof child === "object" || isRef(child)) todo.push(child);
      }
    }
    return seen;
  }

  /** The resources every page may use. */
  shared(): (Json | undefined)[] {
    const names = this.dict(this.catalog["/Names"]);
    return [...this.inherited, this.dict(this.catalog["/AcroForm"])["/DR"], this.catalog["/OCProperties"], this.catalog["/OutputIntents"], names["/JavaScript"]];
  }

  /** Text, pictures and files are streams, or the card of an attached file. */
  hasContent(ref: string): boolean {
    return this.objects[`obj:${ref}`]?.stream !== undefined || this.dict(ref)["/EF"] !== undefined;
  }

  /** The [name, value] pairs of a name tree. */
  entries(tree: Json | undefined): [Json, Json][] {
    const found: [Json, Json][] = [];
    const seen = new Set<Json>();
    const todo = [tree ?? null];
    while (todo.length) {
      const v = todo.shift()!;
      if (v === null || seen.has(v)) continue;
      seen.add(v);
      const node = this.dict(v);
      const names = this.list(node["/Names"]);
      for (let i = 0; i + 1 < names.length; i += 2) found.push([names[i], names[i + 1]]);
      todo.unshift(...this.list(node["/Kids"]));
    }
    return found;
  }

  /** A destination written out ([page, "/XYZ", x, y, zoom]), or null when it leads nowhere. */
  destination(v: Json | undefined): Json[] | null {
    this.named ??= new Map([
      ...Object.entries(this.dict(this.catalog["/Dests"])),
      ...this.entries(this.dict(this.catalog["/Names"])["/Dests"]).map(([name, value]) => [String(this.get(name)), value] as [string, Json]),
    ]);
    let dest = this.get(v);
    if (typeof dest === "string") dest = this.get(this.named.get(dest));
    if (isDict(dest)) dest = this.get(dest["/D"]);
    if (!Array.isArray(dest)) return null;
    const page = typeof dest[0] === "number" ? this.pages[dest[0]] : dest[0];
    return isRef(page) && this.tree.has(page) ? [page, ...dest.slice(1)] : null;
  }

  /**
   * The link, bookmark or opening action under `key`: to a page that stays, it is written
   * out (a name could be spelt another way once the list of names is rewritten); to
   * another page, it goes. False when it went.
   */
  settle(holder: Dict, key: string, stays: (page: string) => boolean): boolean {
    const value = this.get(holder[key]);
    if (isDict(value) && value["/S"] !== "/GoTo") return true;
    const dest = this.destination(isDict(value) ? value["/D"] : value);
    if (!dest) return true;
    if (!stays(dest[0] as string)) {
      delete holder[key];
      return false;
    }
    holder[key] = isDict(value) ? { ...value, "/D": dest } : dest;
    return true;
  }

  /** The links and the actions of a page. */
  settlePage(ref: string, stays: (page: string) => boolean): void {
    const page = this.open(ref)!;
    // A list kept apart from the page, with links written inside it: they are changed in a copy.
    const annotations = this.list(page["/Annots"]);
    if (isRef(page["/Annots"]) && annotations.some(isDict)) page["/Annots"] = structuredClone(annotations);
    for (const holder of [page, ...this.list(page["/Annots"]).map((a) => this.open(a))]) {
      if (!holder) continue;
      if (holder["/Dest"] !== undefined) this.settle(holder, "/Dest", stays);
      if (holder["/A"] !== undefined) this.settle(holder, "/A", stays);
      const more = this.open(holder["/AA"]);
      for (const key of Object.keys(more ?? {})) this.settle(more!, key, stays);
    }
  }

  /**
   * What holds other pages beside the page itself: article threads, print records, and the
   * private copy of the whole document that Illustrator and others add.
   */
  untie(ref: string): void {
    const page = this.open(ref)!;
    for (const key of ["/B", "/DPart", "/PieceInfo"]) delete page[key];
  }

  /**
   * The letters of a font drawn in the document (Type 3) may use the other fonts of the page
   * without saying so: qpdf would take those for unused, and the letters would vanish. The
   * font gets a list of its own, without the pictures: they could be those of another page.
   * False when the font already had the list of a page with other fonts.
   */
  drawnFonts(page: string): boolean {
    let alone = true;
    let node = this.dict(page);
    for (let up = 0; up < 100 && node["/Resources"] === undefined; up++) node = this.dict(node["/Parent"]);
    const lists = [node, ...[...this.reach([page])].map((ref) => this.dict(ref))].map((holder) => this.dict(holder["/Resources"]));
    for (const { "/XObject": _, ...list } of lists) {
      for (const ref of Object.values(this.dict(list["/Font"]))) {
        const font = this.dict(ref);
        if (!isRef(ref) || font["/Subtype"] !== "/Type3") continue;
        const given = this.lent.get(ref);
        if (!given && font["/Resources"]) continue;
        const fonts = { ...this.dict(given?.["/Font"]), ...this.dict(list["/Font"]) };
        alone &&= !given || Object.keys(fonts).length === Object.keys(this.dict(given["/Font"])).length;
        const all = given ? { ...given, ...list, "/Font": fonts } : list;
        this.lent.set(ref, all);
        this.open(ref)!["/Resources"] = all;
      }
    }
    return alone;
  }

  /** What --update-from-json reads: the objects that changed. */
  update(): Structure {
    const changed: Record<string, Entry> = {};
    for (const [ref, value] of this.changes) {
      const before = this.objects[`obj:${ref}`];
      if (before ? before.stream || JSON.stringify(before.value) !== JSON.stringify(value) : value !== null) changed[`obj:${ref}`] = { value };
    }
    return { qpdf: [this.last ? { ...this.file.qpdf[0], maxobjectid: this.last } : this.file.qpdf[0], changed] };
  }
}

export const pageCount = (file: Structure): number => new Pdf(file).pages.length;
/** Its objects are packed together, as modern programs do to save room. */
export const isPacked = (file: Structure): boolean => Object.values(file.qpdf[1]).some((o) => o.stream?.dict["/Type"] === "/ObjStm");
export const isTagged = (file: Structure): boolean => new Pdf(file).catalog["/StructTreeRoot"] !== undefined;
export function hasBookmarks(file: Structure): boolean {
  const pdf = new Pdf(file);
  return isRef(pdf.dict(pdf.catalog["/Outlines"])["/First"]);
}
export function attachments(file: Structure): number {
  const pdf = new Pdf(file);
  return pdf.entries(pdf.dict(pdf.catalog["/Names"])["/EmbeddedFiles"]).length;
}
/** The description of the document (XMP), or null. */
export function metadata(file: Structure): string | null {
  const ref = new Pdf(file).catalog["/Metadata"];
  return isRef(ref) && file.qpdf[1][`obj:${ref}`]?.stream ? ref : null;
}

/** The changes that leave nothing of the pages outside `keep` (numbers from 1). */
export function withoutPages(file: Structure, keep: number[]): Structure {
  const pdf = new Pdf(file);
  const { catalog } = pdf;
  const kept = new Set(keep.map((n) => pdf.pages[n - 1]));
  const gone = new Set(pdf.pages.filter((p) => !kept.has(p)));
  if (!gone.size) return pdf.update();
  const stays = (page: string) => !gone.has(page);

  pdf.protect(kept);
  // Everything the removed pages lead to, before anything changes.
  const removed = pdf.reach(gone);
  const onKept = new Set([...kept].flatMap((p) => pdf.annotations(p)));
  const offKept = [...gone].flatMap((p) => pdf.annotations(p)).filter((a) => !onKept.has(a));

  // Form fields: one tree of names for the whole document, whose leaves are on the pages.
  const top = (field: string): string => {
    for (let i = 0; i < 100; i++) {
      const parent = pdf.dict(field)["/Parent"];
      if (!isRef(parent) || pdf.inTree(parent)) break;
      field = parent;
    }
    return field;
  };
  const form = pdf.open(catalog["/AcroForm"]);
  const roots = new Set([...pdf.list(form?.["/Fields"]), ...[...onKept, ...offKept].filter((a) => pdf.dict(a)["/Subtype"] === "/Widget").map(top)]);
  for (const a of offKept) pdf.drop(a);
  const fields = new Map<Json, boolean>();
  const keepField = (field: Json): boolean => {
    if (!isRef(field) || pdf.inTree(field)) return false;
    const known = fields.get(field);
    if (known !== undefined) return known;
    fields.set(field, false); // a loop stops here
    const kids = pdf.list(pdf.dict(field)["/Kids"]);
    const left = kids.filter(keepField);
    const staying = kids.length ? left.length > 0 : onKept.has(field);
    if (!staying) pdf.drop(field);
    else if (left.length < kids.length) pdf.open(field)!["/Kids"] = left;
    fields.set(field, staying);
    return staying;
  };
  for (const field of roots) keepField(field);
  if (form) {
    delete form["/XFA"]; // the same form a second time, answers included
    form["/Fields"] = pdf.list(form["/Fields"]).filter(keepField);
    if (form["/CO"]) form["/CO"] = pdf.list(form["/CO"]).filter((f) => !pdf.dropped(f));
    if (!form["/Fields"].length) delete catalog["/AcroForm"];
  }

  for (const page of kept) {
    pdf.untie(page);
    pdf.drawnFonts(page);
    pdf.settlePage(page, stays);
  }
  tags(pdf, stays);
  bookmarks(pdf, stays);
  pdf.settle(catalog, "/OpenAction", stays);
  for (const key of ["/Threads", "/DPartRoot", "/PieceInfo"]) delete catalog[key];

  // What only the removed pages used is emptied, whoever still mentions it.
  const used = pdf.reach(kept, pdf.shared());
  for (const ref of removed) if (!used.has(ref) && pdf.hasContent(ref)) pdf.drop(ref);

  // The lists of names: places in the document, attached files.
  const leadsAway = (dest: Json) => gone.has(String(pdf.destination(dest)?.[0]));
  const dests = pdf.open(catalog["/Dests"]);
  for (const name of Object.keys(dests ?? {})) if (leadsAway(name)) delete dests![name];
  const names = pdf.open(catalog["/Names"]);
  if (names) {
    sift(pdf, names, "/Dests", leadsAway);
    // The card of a file is an object of its own, or written in the list and on the page.
    sift(pdf, names, "/EmbeddedFiles", (card) => pdf.dropped(card) || Object.values(pdf.dict(pdf.dict(card)["/EF"])).some((file) => pdf.dropped(file)));
  }
  return pdf.update();
}

/** A name tree without some of its entries, as one list. */
function sift(pdf: Pdf, holder: Dict, key: string, goes: (value: Json) => boolean): void {
  const all = pdf.entries(holder[key]);
  const left = all.filter(([, value]) => !goes(value));
  if (left.length === all.length) return;
  if (left.length) holder[key] = { "/Names": left.flat() };
  else delete holder[key];
}

/** The bookmarks of the removed pages go; those under them move up. */
function bookmarks(pdf: Pdf, stays: (page: string) => boolean): void {
  const seen = new Set<string>();
  const chain = (ref: Json, node: Dict, items: string[], open: boolean): void => {
    for (const key of ["/First", "/Last", "/Count"]) delete node[key];
    if (!items.length) return;
    node["/First"] = items[0];
    node["/Last"] = items.at(-1)!;
    let shown = 0;
    items.forEach((v, i) => {
      const item = pdf.open(v)!;
      item["/Parent"] = ref;
      delete item["/Prev"];
      delete item["/Next"];
      if (i) item["/Prev"] = items[i - 1];
      if (i < items.length - 1) item["/Next"] = items[i + 1];
      shown += 1 + Math.max(0, Number(item["/Count"] ?? 0));
    });
    node["/Count"] = open ? shown : -shown; // negative: closed
  };
  const under = (node: Dict): string[] => {
    const left: string[] = [];
    let next: Json | undefined = node["/First"];
    while (isRef(next) && !seen.has(next) && !pdf.inTree(next)) {
      seen.add(next);
      const ref = next;
      const item = pdf.open(ref);
      if (!item) break;
      next = item["/Next"];
      const had = item["/First"] !== undefined;
      const open = Number(item["/Count"] ?? 0) > 0;
      const children = under(item);
      const empty = had && !children.length && item["/Dest"] === undefined && item["/A"] === undefined;
      if (pdf.settle(item, "/Dest", stays) && pdf.settle(item, "/A", stays) && !pdf.dropped(item["/SE"]) && !empty) {
        chain(ref, item, children, open);
        left.push(ref);
      } else {
        pdf.drop(ref);
        left.push(...children);
      }
    }
    return left;
  };
  const { catalog } = pdf;
  const root = pdf.open(catalog["/Outlines"]);
  if (!root) return;
  const left = under(root);
  if (left.length) return chain(catalog["/Outlines"], root, left, true);
  delete catalog["/Outlines"];
  if (catalog["/PageMode"] === "/UseOutlines") delete catalog["/PageMode"];
}

/** The tags for screen readers: those of the removed pages go, with their texts. */
function tags(pdf: Pdf, stays: (page: string) => boolean): void {
  const { catalog } = pdf;
  const root = pdf.open(catalog["/StructTreeRoot"]);
  if (!root) return;
  const seen = new Set<Json>();
  const TEXTS = ["/ActualText", "/Alt", "/E", "/T"];
  const keep = (kid: Json, inherited: string | null): boolean => {
    if (typeof kid === "number") return inherited !== null && stays(inherited);
    const tag = pdf.dict(kid);
    const page = isRef(tag["/Pg"]) ? tag["/Pg"] : inherited;
    const here = page !== null && stays(page);
    if (tag["/Type"] === "/MCR") return here;
    if (tag["/Type"] === "/OBJR") return here && !pdf.dropped(tag["/Obj"]);
    if (!isRef(kid) || seen.has(kid)) return false;
    seen.add(kid);
    const kids = pdf.list(tag["/K"]);
    const left = kids.filter((k) => keep(k, page));
    if (kids.length ? !left.length : page !== null && !here) {
      pdf.drop(kid);
      return false;
    }
    if (left.length === kids.length && (here || kids.length)) return true;
    // Part of it is gone, or nothing says where it was: its texts may be about what left.
    const open = pdf.open(kid)!;
    if (kids.length) open["/K"] = left;
    for (const key of TEXTS) delete open[key];
    return true;
  };
  const left = pdf.list(root["/K"]).filter((k) => keep(k, null));
  if (!left.length) {
    delete catalog["/StructTreeRoot"];
    delete catalog["/MarkInfo"];
    return;
  }
  root["/K"] = left;
  sift(pdf, root, "/IDTree", (tag) => pdf.dropped(tag));
}

/**
 * The changes for one file per page: the ties between pages go. Null when a page leads to
 * the fields or the notes of another one (a form over several pages), or shares a drawn font
 * with it: then each page needs changes of its own (withoutPages).
 */
export function pagesApart(file: Structure): Structure | null {
  const pdf = new Pdf(file);
  const owner = new Map<string, string>();
  for (const page of pdf.pages) for (const a of pdf.annotations(page)) owner.set(a, page);
  for (const page of new Set(pdf.pages)) {
    pdf.untie(page);
    if (!pdf.drawnFonts(page)) return null;
    pdf.settlePage(page, (p) => p === page);
    for (const ref of pdf.reach([page])) if ((owner.get(ref) ?? page) !== page) return null;
  }
  return pdf.update();
}

/**
 * The changes before a PDF is merged with others. Links by name are written out: the same
 * name may be another place in another PDF. The tags for screen readers go: they would
 * cover the pages of one PDF only, and the pages without tags would not be read at all.
 * Attached files get cards of their own: qpdf stops on those written in the list.
 */
export function joining(file: Structure): Structure {
  const pdf = new Pdf(file);
  for (const page of new Set(pdf.pages)) pdf.settlePage(page, () => true);
  for (const key of ["/StructTreeRoot", "/MarkInfo"]) delete pdf.catalog[key];
  const form = pdf.open(pdf.catalog["/AcroForm"]);
  if (form) delete form["/XFA"];
  const names = pdf.open(pdf.catalog["/Names"]);
  const files = pdf.entries(names?.["/EmbeddedFiles"]);
  if (files.some(([, card]) => !isRef(card))) names!["/EmbeddedFiles"] = { "/Names": files.flatMap(([name, card]) => [name, isRef(card) ? card : pdf.add(card)]) };
  return pdf.update();
}
