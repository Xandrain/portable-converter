// Phones and tablets: what changes for them in the tools. Memory first (a tab is stopped
// far earlier than on a computer), then what their browsers lack (folders, MIDI).

const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
const touch = typeof navigator !== "undefined" ? navigator.maxTouchPoints ?? 0 : 0;

/** iPhone, iPad (which presents itself as a Mac with a touch screen) or iPod. */
export const IOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
export const ANDROID = /Android/.test(ua);
/** A phone or a tablet. */
export const MOBILE = IOS || ANDROID || (typeof navigator !== "undefined" && (navigator as { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile === true);

/** iOS version as a number (18.4), 0 elsewhere. */
export const IOS_VERSION = IOS ? Number((/OS (\d+)_(\d+)/.exec(ua) ?? /Version\/(\d+)\.(\d+)/.exec(ua) ?? [0, 0, 0]).slice(1, 3).join(".")) : 0;

/**
 * Whether a folder can be picked with <input webkitdirectory>: Safari on iPhone and
 * iPad since iOS 18.4; never on Android, whose file picker opens single files.
 */
export const CAN_PICK_FOLDER = !ANDROID && (!IOS || IOS_VERSION >= 18.4);
