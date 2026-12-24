// What every page of /tools does when it opens. It stores nothing.
import { dropStaleFiles } from "./handoff";
import { updateOffline } from "./sw";

export function openPage(): void {
  void dropStaleFiles();
  updateOffline();
}
