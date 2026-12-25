// The ways to give files to a page (#drop in shared/partials.mjs): its buttons, a drop
// anywhere, a paste, and those that another page hands over.
import { CAN_PICK_FOLDER } from "../device";
import { dropAnywhere } from "../drop";
import { fromFileList, type InputFile } from "../files";
import { takeFiles } from "../handoff";
import { t } from "../i18n";
import { unsupportedBrowser } from "../limits";

const button = (id: string) => document.getElementById(id) as HTMLButtonElement | null;

/** `add` gets the files. Returns what to call when the list must stay as it is (a run), and when it is free again. */
export function mountPicker(add: (found: InputFile[]) => void): (busy: boolean) => void {
  const files = button("btn-files")!;
  const folder = button("btn-folder");
  for (const [opener, id] of [[files, "pick-files"], [folder, "pick-folder"]] as const) {
    const picker = document.getElementById(id) as HTMLInputElement | null;
    if (!opener || !picker) continue;
    opener.addEventListener("click", () => picker.click());
    picker.addEventListener("change", () => {
      add(fromFileList(picker.files ?? []));
      picker.value = "";
    });
  }
  // Phones whose file picker cannot open a folder: the button would open single files.
  if (folder && !CAN_PICK_FOLDER) folder.hidden = true;
  dropAnywhere(document.getElementById("drop")!, add);
  document.addEventListener("paste", (event) => {
    if ((event.target as Element | null)?.closest("input, textarea")) return;
    const pasted = event.clipboardData?.files;
    if (!pasted?.length) return;
    event.preventDefault();
    add(fromFileList(pasted));
  });
  if (unsupportedBrowser()) {
    files.disabled = true;
    if (folder) folder.disabled = true;
    const note = document.getElementById("skipped")!;
    note.textContent = t("This browser can't run this tool. Use a recent Chrome, Edge, Firefox or Safari.");
    note.hidden = false;
  }
  void takeFiles(location.pathname).then((found) => found.length && add(found));
  return (busy) => {
    for (const b of [files, folder, button("btn-clear")]) if (b) b.disabled = busy;
  };
}
