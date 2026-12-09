// Remove the background of images (images/remove-background/).
import { showCompare } from "../toolkit/compare";
import { formatSize, isCached, mountTool, renamed, type ToolOutput } from "../toolkit/tool";
import type { BgMessage, BgRequest } from "./bgremove.worker";
import { t } from "../i18n";

declare const __BGREMOVAL_BASE__: string;

const model = document.getElementById("cmb-model") as HTMLSelectElement;
const compare = document.getElementById("compare")!;
const status = document.getElementById("summary")!;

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

let worker: Worker | null = null;

const tool = mountTool({
  id: "remove-background",
  accepts: ["jpg", "jpeg", "png", "webp", "avif", "bmp", "gif"],
  zipName: "no-background.zip",
  totals: false,
  engine: {
    get size() {
      return model.value === "small" ? "57 MB" : "101 MB";
    },
    cached: modelCached,
  },
  settings: () => ({ model: model.value as BgRequest["model"] }),
  run(file, s, progress): Promise<ToolOutput[]> {
    progress(null);
    worker ??= new Worker(new URL("./bgremove.worker.ts", import.meta.url), { type: "module" });
    const w = worker;
    return new Promise((resolve, reject) => {
      w.onmessage = (e: MessageEvent<BgMessage>) => {
        const m = e.data;
        if (m.kind === "download") {
          progress(m.loaded / m.total);
          status.textContent = t("Downloading the model: {loaded} of {total}…", { loaded: formatSize(m.loaded), total: formatSize(m.total) });
          if (m.loaded === m.total) {
            progress(null);
            status.textContent = t("Finding the subject…");
          }
        } else if (m.kind === "error") reject(new Error(m.error));
        else resolve([{ name: renamed(file.name, "png"), blob: m.blob, note: `PNG, ${formatSize(m.blob.size)}` }]);
      };
      w.onerror = (e) => {
        w.terminate();
        worker = null;
        reject(new Error(e.message || t("The model stopped (not enough memory?).")));
      };
      w.postMessage({ file, model: s.model } satisfies BgRequest);
    });
  },
  finished(results) {
    const first = results.find((r) => r.outputs.length);
    showCompare(compare, first?.file ?? null, first?.outputs[0].blob ?? null, first ? t("{name}: move the slider to compare.", { name: first.file.name }) : "");
  },
});
model.addEventListener("change", () => tool.refresh());
