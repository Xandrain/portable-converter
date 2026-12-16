// Why the microphone did not open, in words a person can act on, on the device in hand.
// A refusal (NotAllowedError) has several causes the page cannot tell apart from the
// error alone: the person said no, the site is blocked in the browser, the phone gives
// the browser no microphone at all, or the page runs inside another app's built-in
// browser (Instagram, Gmail, Messenger...), which never asks. The permission state, the
// platform and the browser narrow it down; the advice names the exact place to tap.
import { t } from "../i18n";

export interface Device {
  ios: boolean;
  android: boolean;
  /** Another app's built-in browser: it gives pages no microphone and asks nothing. */
  inApp: boolean;
  /** The browser's name as the phone's settings list it ("Chrome", "Safari"...). */
  browser: string;
}

export function detectDevice(
  ua = navigator.userAgent,
  touchPoints = navigator.maxTouchPoints ?? 0,
  // Brave writes the same user agent as Safari or Chrome, but adds navigator.brave.
  brave = typeof navigator !== "undefined" && "brave" in navigator,
): Device {
  // iPadOS presents itself as a Mac, with a touch screen.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const android = /Android/.test(ua);
  const inApp =
    /FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|Line\/|MicroMessenger|Snapchat|Pinterest|GSA\/|TikTok|musical_ly|BytedanceWebview|Twitter/i.test(ua) ||
    (android && /; wv\)/.test(ua)) ||
    // Safari, and the browsers built on it, write "Safari/" in their name; a bare
    // WebView inside an app does not.
    (ios && !/Safari\//.test(ua));
  const browser = ios
    ? /CriOS/.test(ua) ? "Chrome" : /FxiOS/.test(ua) ? "Firefox" : /EdgiOS/.test(ua) ? "Edge" : /OPiOS|OPT\//.test(ua) ? "Opera" : "Safari"
    : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /EdgA?\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : "Chrome";
  return { ios, android, inApp, browser: brave ? "Brave" : browser };
}

/** "granted", "denied", "prompt", or "" where the browser does not say. */
export async function micPermission(): Promise<string> {
  try {
    return (await navigator.permissions.query({ name: "microphone" as PermissionName })).state;
  } catch {
    return "";
  }
}

/** The advice for an error of getUserMedia, `state` being micPermission() after it. */
export function micAdvice(name: string, state: string, d: Device): string {
  if (name === "NotFoundError" || name === "OverconstrainedError") return t("No microphone found.");
  if (name === "NotReadableError" || name === "AbortError") {
    return t("Another app is using the microphone (a call, a recording, a voice assistant). Close it, then press Start.");
  }
  if (name !== "NotAllowedError" && name !== "SecurityError") return "";
  if (d.inApp) {
    return t("This app's built-in browser gives pages no microphone. Open this page in {browser} (menu ⋯ › Open in browser), then press Start.", {
      browser: d.ios ? "Safari" : "Chrome",
    });
  }
  // No question was asked, or the person said no: one more Start asks again.
  const ask = state === "prompt" ? t("Press Start again and choose Allow.") + " " : "";
  if (d.ios && d.browser === "Safari") {
    return (
      ask +
      (state === "prompt" ? "" : t("In the address bar, open the page menu (aA), then Website Settings › Microphone › Allow, and press Start.") + " ") +
      t("If Safari never asks: iPhone Settings › Apps › Safari › Microphone › Ask.")
    );
  }
  if (d.ios) {
    // Chrome, Firefox and Edge on iPhone get the microphone from the phone's settings.
    return ask + t("Open iPhone Settings › Apps › {browser}, turn Microphone on, then come back and press Start.", { browser: d.browser });
  }
  if (d.android) {
    return (
      ask +
      (state === "prompt" ? "" : t("Tap the icon to the left of the address, then Permissions › Microphone › Allow, and press Start.") + " ") +
      t("If {browser} never asks: Android Settings › Apps › {browser} › Permissions › Microphone › Allow only while using the app. “Ask every time” can keep the question from showing.", { browser: d.browser })
    );
  }
  return (
    ask +
    (state === "prompt" ? "" : t("The microphone is blocked. Allow it for this page in the browser's address bar, then press Start.") + " ") +
    t("On a Mac or Windows, the system's privacy settings must also let the browser use the microphone.")
  );
}
