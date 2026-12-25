// The PDF tools built on qpdf: merge, split, protect, unlock. One script, the page
// says which tool it is with <main data-tool="...">.
import { mountTool, type ToolOutput } from "../toolkit/tool";
import { stem } from "../output";
import { needsPassword, notKept, pageRanges, QpdfError, qpdfEngine, runQpdf } from "./qpdf";
import { t, tn } from "../i18n";
import { BadSetting, Told } from "../errors";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const tool = document.querySelector("main")!.dataset.tool;

/** The same failure said otherwise when the password is what is wrong. */
const passwordError = (message: string) => (err: Error): never => {
  throw err instanceof QpdfError && needsPassword(err.details) ? new Told(message) : err;
};

function merge(): void {
  const tool = mountTool({
    id: "merge-pdf",
    accepts: ["pdf"],
    zipName: "merged.zip",
    reorderable: true,
    engine: qpdfEngine,
    settings: () => {
      if (tool.entries().length < 2) throw new BadSetting(t("Add at least two PDFs."));
    },
    async runAll(files, _s, progress): Promise<ToolOutput[]> {
      progress(null);
      const { pdfs, lost } = await runQpdf(files, { merge: true });
      return [{ name: `${stem(files[0].name)} (merged).pdf`, blob: pdfs[0], note: notKept(lost) }];
    },
  });
}

function split(): void {
  const ranges = $<HTMLInputElement>("txt-ranges");
  const rangesError = $("ranges-error");
  const modeOf = () => (document.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value ?? "every");
  const sync = () => {
    $("ranges").hidden = modeOf() === "every";
    rangesError.hidden = true;
  };
  for (const r of document.querySelectorAll<HTMLInputElement>('input[name="mode"]')) r.addEventListener("change", sync);
  sync();
  mountTool({
    id: "split-pdf",
    accepts: ["pdf"],
    zipName: "split.zip",
    engine: qpdfEngine,
    totals: false,
    settings: () => {
      const mode = modeOf();
      const parsed = mode === "every" ? "" : pageRanges(ranges.value);
      rangesError.hidden = parsed !== null;
      if (parsed === null) throw new BadSetting(t("Type pages like 1-3, 5, 8-."), ranges);
      return { mode, parts: mode === "extract" ? [parsed] : parsed.split(",") };
    },
    async run(file, { mode, parts }, progress): Promise<ToolOutput[]> {
      progress(null);
      const base = stem(file.name);
      if (mode === "every") {
        const { pdfs, lost } = await runQpdf([file], { each: true }, progress);
        const note = notKept(lost) ?? tn(pdfs.length, "{n} file, one per page", "{n} files, one per page");
        return pdfs.map((blob, i) => ({ name: `${base} - ${t("page {n}", { n: i + 1 })}.pdf`, blob, note }));
      }
      const { pdfs, lost } = await runQpdf([file], { take: parts }, progress);
      const note = notKept(lost) ?? (mode === "extract" ? undefined : tn(parts.length, "{n} file", "{n} files"));
      return pdfs.map((blob, i) => ({ name: `${base} - ${t("pages {range}", { range: parts[i].replace(/z/g, t("end")) })}.pdf`, blob, note }));
    },
  });
}

function protect(): void {
  const password = $<HTMLInputElement>("txt-password");
  const confirm = $<HTMLInputElement>("txt-confirm");
  const print = $<HTMLInputElement>("chk-print");
  const copy = $<HTMLInputElement>("chk-copy");
  const edit = $<HTMLInputElement>("chk-edit");
  const error = $("password-error");
  mountTool({
    id: "protect-pdf",
    accepts: ["pdf"],
    zipName: "protected.zip",
    engine: qpdfEngine,
    totals: false,
    settings: () => {
      error.textContent = !password.value ? t("Type a password.") : password.value !== confirm.value ? t("The two passwords are different.") : "";
      error.hidden = !error.textContent;
      if (error.textContent) throw new BadSetting(error.textContent, password.value ? confirm : password);
      return { password: password.value, print: print.checked, copy: copy.checked, edit: edit.checked };
    },
    async run(file, s): Promise<ToolOutput[]> {
      // The owner password (to change the permissions) is random: nobody needs it.
      const owner = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const args = [
        "/in/0.pdf", "/out/x.pdf", "--encrypt", `--user-password=${s.password}`, `--owner-password=${owner}`, "--bits=256",
        `--print=${s.print ? "full" : "none"}`, `--extract=${s.copy ? "y" : "n"}`, `--modify=${s.edit ? "all" : "none"}`, "--",
      ];
      const already = passwordError(t("This PDF already has a password. Remove it first with “Unlock a PDF”."));
      const { pdfs } = await runQpdf([file], { args }).catch(already);
      return [{ name: file.name, blob: pdfs[0], note: t("Protected (AES-256)") }];
    },
  });
}

function unlock(): void {
  const password = $<HTMLInputElement>("txt-password");
  mountTool({
    id: "unlock-pdf",
    accepts: ["pdf"],
    zipName: "unlocked.zip",
    engine: qpdfEngine,
    totals: false,
    settings: () => ({ password: password.value }),
    async run(file, s): Promise<ToolOutput[]> {
      const wrong = passwordError(s.password ? t("Wrong password.") : t("This PDF has a password: type it in the settings."));
      const { pdfs } = await runQpdf([file], { password: s.password }).catch(wrong);
      // Nothing to unlock: the file goes back as it is, so that a batch stays complete.
      if (!pdfs.length) return [{ name: file.name, blob: file, unchanged: true, note: t("This PDF was not protected") }];
      return [{ name: file.name, blob: pdfs[0], note: t("Unlocked") }];
    },
  });
}

({ merge, split, protect, unlock })[tool as "merge"]?.();
