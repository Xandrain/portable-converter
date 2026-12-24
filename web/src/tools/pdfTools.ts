// The PDF tools built on qpdf: merge, split, protect, unlock. One script, the page
// says which tool it is with <main data-tool="...">.
import { mountTool, type ToolOutput } from "../toolkit/tool";
import { stem } from "../output";
import { pageRanges, pdfBlob, QpdfError, qpdfEngine, runQpdf } from "./qpdf";
import { t, tn } from "../i18n";
import { Told } from "../errors";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const tool = document.querySelector("main")!.dataset.tool;

const IN = (i: number) => `/in/${i}.pdf`;

function merge(): void {
  mountTool({
    id: "merge-pdf",
    accepts: ["pdf"],
    zipName: "merged.zip",
    reorderable: true,
    engine: qpdfEngine,
    settings: () => ({}),
    async runAll(files, _s, progress): Promise<ToolOutput[]> {
      if (files.length < 2) throw new Told(t("Add at least two PDFs."));
      progress(null);
      const [out] = await runQpdf({
        inputs: files.map((data, i) => ({ name: `${i}.pdf`, data })),
        args: ["--empty", "--pages", ...files.flatMap((_, i) => [IN(i), "1-z"]), "--", "/out/merged.pdf"],
      }).catch((err: Error) => {
        throw err instanceof QpdfError && /invalid password/i.test(err.details) ? new Told(t("A PDF of the list has a password: unlock it first.")) : err;
      });
      return [{ name: `${stem(files[0].name)} (merged).pdf`, blob: pdfBlob(out.data) }];
    },
  });
}

function split(): void {
  const ranges = $<HTMLInputElement>("txt-ranges");
  const rangesError = $("ranges-error");
  const modeOf = () => (document.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value ?? "every");
  const sync = () => {
    ranges.disabled = modeOf() === "every";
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
    settings: () => ({ mode: modeOf(), ranges: ranges.value }),
    async run(file, s, progress): Promise<ToolOutput[]> {
      progress(null);
      const base = stem(file.name);
      const inputs = [{ name: "0.pdf", data: file }];
      if (s.mode === "every") {
        const outs = await runQpdf({ inputs, args: [IN(0), "--split-pages", "/out/page-%d.pdf"] });
        return outs.map((o, i) => ({ name: `${base} - ${t("page {n}", { n: i + 1 })}.pdf`, blob: pdfBlob(o.data), note: t("{n} files, one per page", { n: outs.length }) }));
      }
      const parsed = pageRanges(s.ranges);
      if (!parsed) {
        rangesError.hidden = false;
        throw new Told(t("Type pages like 1-3, 5, 8-."));
      }
      if (s.mode === "extract") {
        const [out] = await runQpdf({ inputs, args: [IN(0), "--pages", ".", parsed, "--", "/out/x.pdf"] });
        return [{ name: `${base} - ${t("pages {range}", { range: parsed.replace(/z/g, t("end")) })}.pdf`, blob: pdfBlob(out.data) }];
      }
      const results: ToolOutput[] = [];
      const parts = parsed.split(",");
      for (const [i, range] of parts.entries()) {
        progress(i / parts.length);
        const [out] = await runQpdf({ inputs, args: [IN(0), "--pages", ".", range, "--", "/out/x.pdf"] });
        results.push({ name: `${base} - ${t("pages {range}", { range: range.replace(/z/g, t("end")) })}.pdf`, blob: pdfBlob(out.data), note: tn(parts.length, "{n} file", "{n} files") });
      }
      return results;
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
      error.hidden = true;
      return { password: password.value, confirm: confirm.value, print: print.checked, copy: copy.checked, edit: edit.checked };
    },
    async run(file, s): Promise<ToolOutput[]> {
      if (!s.password || s.password !== s.confirm) {
        error.textContent = s.password ? t("The two passwords are different.") : t("Type a password.");
        error.hidden = false;
        throw new Told(error.textContent);
      }
      // The owner password (to change the permissions) is random: nobody needs it.
      const owner = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const [out] = await runQpdf({
        inputs: [{ name: "0.pdf", data: file }],
        args: [
          IN(0), "/out/x.pdf", "--encrypt", `--user-password=${s.password}`, `--owner-password=${owner}`, "--bits=256",
          `--print=${s.print ? "full" : "none"}`, `--extract=${s.copy ? "y" : "n"}`, `--modify=${s.edit ? "all" : "none"}`, "--",
        ],
      });
      return [{ name: file.name, blob: pdfBlob(out.data), note: t("Protected (AES-256)") }];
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
      const [out] = await runQpdf({
        inputs: [{ name: "0.pdf", data: file }],
        args: [`--password=${s.password}`, "--decrypt", IN(0), "/out/x.pdf"],
      });
      return [{ name: file.name, blob: pdfBlob(out.data), note: t("Unlocked") }];
    },
  });
}

({ merge, split, protect, unlock })[tool as "merge"]?.();
