// Remove the background of images (images/remove-background/).
import { formatSize, isCached, mountTool, renamed, type ToolOutput } from "../toolkit/tool";
import type { BgMessage, BgRequest } from "./bgremove.worker";
import { t } from "../i18n";
import { readable } from "../picture";
import { Runner } from "../worker";

declare const __BGREMOVAL_BASE__: string;

const model = document.getElementById("cmb-model") as HTMLSelectElement;

/** Last chunk of each model in resources.json: cached once the model is complete. */
async function modelCached(): Promise<boolean> {
  try {
    const resources = await (await fetch(`${__BGREMOVAL_BASE__}resources.json`)).json();
    const key = model.value === "small" ? "/models/isnet_quint8" : "/models/isnet_fp16";
    const chunks: { name: string }[] = resources[key].chunks;
    return isCached(new URL(__BGREMOVAL_BASE__ + chunks[chunks.length - 1].name, location.href).href);
  } catch {
    return false;
  }
}

const finder = new Runner<BgRequest, BgMessage>(
  () => new Worker(new URL("./bgremove.worker.ts", import.meta.url), { type: "module" }),
  () => t("The model stopped (not enough memory?)."),
);

const tool = mountTool({
  id: "remove-background",
  accepts: ["jpg", "jpeg", "jpe", "jfif", "png", "webp", "heic", "heif", "avif", "bmp", "gif"],
  zipName: "no-background.zip",
  totals: false,
  engine: {
    get size() {
      return model.value === "small" ? "57 MB" : "101 MB";
    },
    cached: modelCached,
  },
  settings: () => ({ model: model.value as BgRequest["model"] }),
  async run(file, s, progress, signal): Promise<ToolOutput[]> {
    progress(null);
    const read = (m: BgMessage): ToolOutput[] | undefined => {
      if (m.kind === "error") throw new Error(m.error);
      if (m.kind === "done") return [{ name: renamed(file.name, "png"), blob: m.blob, note: `PNG, ${formatSize(m.blob.size)}` }];
      if (m.loaded < m.total) progress(m.loaded / m.total, t("Downloading the model: {loaded} of {total}…", { loaded: formatSize(m.loaded), total: formatSize(m.total) }));
      else progress(null, t("Finding the subject…"));
    };
    // Before the model is downloaded: a file that does not open needs none.
    return finder.run({ file: await readable(file), model: s.model }, read, { signal });
  },
  preview: (file) => t("{name}: move the slider to compare.", { name: file.name }),
});
model.addEventListener("change", () => tool.refresh());
