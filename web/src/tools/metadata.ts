// Remove metadata (images/remove-metadata/): ExifReader says what the file holds, strip.ts
// cuts it out without re-encoding the picture.
import ExifReader from "exifreader";
import { mountTool, type ToolOutput } from "../toolkit/tool";
import { strip } from "./strip";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const keepProfile = $<HTMLInputElement>("chk-profile");
const keepRotation = $<HTMLInputElement>("chk-rotation");

type Tags = ReturnType<typeof ExifReader.load> & Record<string, Record<string, { description?: string; value?: unknown }> | undefined>;

/** What a person would recognise in the metadata: "GPS position", "camera (Canon EOS R5)"... */
export function found(tags: Tags): string[] {
  const exif = tags.exif ?? {};
  const out: string[] = [];
  const has = (group: Record<string, unknown> | undefined) => !!group && Object.keys(group).length > 0;
  if (tags.gps?.Latitude !== undefined || exif.GPSLatitude) out.push("GPS position");
  const make = exif.Make?.description ?? "";
  const model = exif.Model?.description ?? "";
  const camera = model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`.trim();
  if (camera) out.push(`camera (${camera})`);
  if (exif.LensModel?.description) out.push(`lens (${exif.LensModel.description})`);
  if (exif.BodySerialNumber || exif.LensSerialNumber || exif.SerialNumber) out.push("serial numbers");
  if (exif.DateTimeOriginal || exif.DateTime || exif.DateTimeDigitized) out.push("date taken");
  if (exif.Artist || exif.Copyright || tags.iptc?.["By-line"] || tags.iptc?.["Copyright Notice"]) out.push("author and copyright");
  if (exif.Software?.description) out.push(`software (${exif.Software.description})`);
  if (has(tags.xmp)) out.push("XMP data (edits, keywords, ratings)");
  if (has(tags.iptc)) out.push("IPTC data (captions, keywords)");
  if (exif.ImageDescription || exif.UserComment || tags.Comment || tags.exif?.XPComment) out.push("comments");
  if (exif.MakerNote) out.push("camera maker notes");
  if (exif.Thumbnail || tags.Thumbnail) out.push("a hidden preview image");
  return out;
}

function list(items: string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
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
    const note = what.length ? `Removed: ${list(what)}` : stripped.length < bytes.length ? "Removed: other metadata" : "Nothing to remove";
    return [{ name: file.name, blob: new Blob([stripped as BlobPart], { type: file.type }), note }];
  },
});
