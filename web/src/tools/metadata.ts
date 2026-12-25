// Remove metadata (images/remove-metadata/): ExifReader says what the file holds, strip.ts
// cuts it out without re-encoding the picture, and ExifReader reads the result again. A HEIC
// becomes a new JPEG, which every device opens.
import ExifReader from "exifreader";
import { mountTool, renamed, type ToolOutput } from "../toolkit/tool";
import { EXTRAS, extras, notClean, orientationOf, strip, stripFormat } from "./strip";
import { cutNote, inspect } from "../inspect";
import { asJpeg, isHeif } from "../picture";
import { list, t } from "../i18n";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const keepProfile = $<HTMLInputElement>("chk-profile");
const keepRotation = $<HTMLInputElement>("chk-rotation");

type Tags = ReturnType<typeof ExifReader.load> & Record<string, Record<string, { description?: string; value?: unknown }> | undefined>;

function read(bytes: Uint8Array): Tags {
  try {
    return ExifReader.load(bytes.buffer as ArrayBuffer, { expanded: true }) as Tags;
  } catch {
    return {} as Tags; // no metadata block ExifReader knows
  }
}

/** What a person would recognise in the metadata: "GPS position", "camera (Canon EOS R5)"... */
export function found(tags: Tags): string[] {
  const exif = tags.exif ?? {};
  const out: string[] = [];
  const has = (group: Record<string, unknown> | undefined) => !!group && Object.keys(group).length > 0;
  if (tags.gps?.Latitude !== undefined || exif.GPSLatitude) out.push(t("GPS position"));
  const make = exif.Make?.description ?? "";
  const model = exif.Model?.description ?? "";
  const camera = model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`.trim();
  if (camera) out.push(t("camera ({name})", { name: camera }));
  if (exif.LensModel?.description) out.push(t("lens ({name})", { name: exif.LensModel.description }));
  if (exif.BodySerialNumber || exif.LensSerialNumber || exif.SerialNumber) out.push(t("serial numbers"));
  if (exif.DateTimeOriginal || exif.DateTime || exif.DateTimeDigitized) out.push(t("date taken"));
  if (exif.Artist || exif.Copyright || tags.iptc?.["By-line"] || tags.iptc?.["Copyright Notice"]) out.push(t("author and copyright"));
  if (exif.Software?.description) out.push(t("software ({name})", { name: exif.Software.description }));
  if (has(tags.xmp)) out.push(t("XMP data (edits, keywords, ratings)"));
  if (has(tags.iptc)) out.push(t("IPTC data (captions, keywords)"));
  if (exif.ImageDescription || exif.UserComment || tags.Comment || tags.exif?.XPComment) out.push(t("comments"));
  if (exif.MakerNote) out.push(t("camera maker notes"));
  if (exif.Thumbnail || tags.Thumbnail) out.push(t("a hidden preview image"));
  return out;
}

mountTool({
  id: "remove-metadata",
  accepts: ["jpg", "jpeg", "jpe", "jfif", "png", "webp", "heic", "heif", "avif"],
  zipName: "without-metadata.zip",
  totals: false,
  settings: () => ({ keepProfile: keepProfile.checked, keepRotation: keepRotation.checked }),
  check: async (file) => ((await inspect(file)).cut ? cutNote() : ""),
  async run(file, s): Promise<ToolOutput[]> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const what = found(read(bytes));
    const heic = isHeif(bytes) && !stripFormat(bytes);
    const picture = heic ? await asJpeg(file, { quality: 0.95, wide: s.keepProfile }) : bytes;
    const stripped = strip(picture, { keepProfile: s.keepProfile, orientation: s.keepRotation ? orientationOf(picture) : undefined });
    // Checked by a reader that did not write the file: nothing left but the rotation.
    const { exif, gps, xmp, iptc } = read(stripped);
    if (gps || xmp || iptc || Object.keys(exif ?? {}).some((name) => name !== "Orientation")) throw notClean();
    const more = extras(bytes).map((x) => EXTRAS[x]);
    const notes = [
      heic ? t("Saved as a JPEG") : "",
      what.length || more.length ? t("Removed: {list}", { list: list(what.length ? what : more) }) : !heic && stripped.length < bytes.length ? t("Removed: other metadata") : t("Nothing to remove"),
      what.length && more.length ? t("Also removed: {list}", { list: list(more) }) : "",
    ].filter(Boolean);
    return [{ name: heic ? renamed(file.name, "jpg") : file.name, blob: new Blob([stripped as BlobPart], { type: heic ? "image/jpeg" : file.type }), note: notes.join(". ") }];
  },
});
