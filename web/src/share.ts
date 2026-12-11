// On a phone, a downloaded photo or video goes to the Files app, not to the photo
// library. A "Share…" button beside Download opens the phone's share sheet instead:
// "Save Image", "Save Video", or straight to another app. The result stays on the device
// (the sheet hands it to apps on the phone; nothing goes through this site).
import { MOBILE } from "./device";
import { t } from "./i18n";

/** Adds the button after `download` (an <a download>), following its file and visibility. */
export function shareBeside(download: HTMLAnchorElement): void {
  if (!MOBILE || typeof navigator.canShare !== "function") return;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = t("Share…");
  button.hidden = true;
  download.after(button);
  // The file is read as soon as the link is ready: the share sheet only opens straight
  // from the tap, with nothing awaited before it.
  let file: File | null = null;
  let href = "";
  const update = () => {
    if (download.hidden || !download.href) {
      button.hidden = true;
      return;
    }
    if (download.href === href && file) return;
    href = download.href;
    file = null;
    button.hidden = true;
    const name = download.download || "file";
    void fetch(href)
      .then((r) => r.blob())
      .then((blob) => {
        if (href !== download.href) return;
        const candidate = new File([blob], name, { type: blob.type });
        if (!navigator.canShare({ files: [candidate] })) return;
        file = candidate;
        button.hidden = download.hidden;
      })
      .catch(() => undefined);
  };
  new MutationObserver(update).observe(download, { attributes: true, attributeFilter: ["href", "hidden", "download"] });
  button.addEventListener("click", () => {
    if (file) void navigator.share({ files: [file] }).catch(() => undefined);
  });
}
