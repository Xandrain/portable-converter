// Files can be dropped anywhere on a tool page, not only on its drop zone: the zone
// lights up as soon as a file is dragged over the window, and the drop lands in it.
import { fromDataTransfer, type InputFile } from "./files";

const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");

export function dropAnywhere(zone: HTMLElement, onFiles: (files: InputFile[]) => void): void {
  let depth = 0;
  const off = () => {
    depth = 0;
    zone.classList.remove("over");
  };
  window.addEventListener("dragenter", (e: DragEvent) => {
    if (!hasFiles(e)) return;
    depth++;
    zone.classList.add("over");
  });
  window.addEventListener("dragleave", (e: DragEvent) => {
    if (!hasFiles(e)) return;
    if (--depth <= 0) off();
  });
  window.addEventListener("dragover", (e: DragEvent) => {
    // Always: a file dropped beside the zone must not open in the tab instead.
    e.preventDefault();
    if (e.dataTransfer && hasFiles(e)) e.dataTransfer.dropEffect = "copy";
  });
  window.addEventListener("drop", (e: DragEvent) => {
    e.preventDefault();
    off();
    if (e.dataTransfer && hasFiles(e)) void fromDataTransfer(e.dataTransfer).then((files) => files.length && onFiles(files));
  });
}
