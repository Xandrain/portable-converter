// Remove metadata (images/remove-metadata/): ExifReader says what the file holds, strip.ts
// cuts it out without re-encoding the picture.
import ExifReader from "exifreader";
import { mountTool, type ToolOutput } from "../toolkit/tool";
import { strip } from "./strip";
import { list, t } from "../i18n";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const keepProfile = $<HTMLInputElement>("chk-profile");
const keepRotation = $<HTMLInputElement>("chk-rotation");

type Tags = ReturnType<typeof ExifReader.load> & Record<string, Record<string, { description?: string; value?: unknown }> | undefined>;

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
  accepts: ["jpg", "jpeg", "jpe", "jfif", "png", "webp"],
  zipName: "without-metadata.zip",
  totals: false,
  settings: () => ({ keepProfile: keepProfile.checked, keepRotation: keepRotation.checked }),
  async run(file, s): Promise<ToolOutput[]> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let tags: Tags = {} as Tags;
    try {
      tags = ExifReader.load(bytes.buffer, { expanded: true }) as Tags;
    } catch {
      // No metadata block ExifReader knows: strip anyway.
    }
    const orientation = s.keepRotation ? Number(tags.exif?.Orientation?.value ?? 1) : undefined;
    const stripped = strip(bytes, { keepProfile: s.keepProfile, orientation });
    const what = found(tags);
    const note = what.length ? t("Removed: {list}", { list: list(what) }) : stripped.length < bytes.length ? t("Removed: other metadata") : t("Nothing to remove");
    return [{ name: file.name, blob: new Blob([stripped as BlobPart], { type: file.type }), note }];
  },
});
