// Sound on phones. iPhone Safari only lets a sound context play when it is made (or
// resumed) by a tap, and mutes the Web Audio API when the ringer switch is on silent,
// unless the page says it plays media (navigator.audioSession, Safari 17+).

/** Says this page plays sound, like a music app: it plays even on silent. */
export function playbackSession(): void {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) {
    try {
      session.type = "playback";
    } catch {
      // Not allowed in this state: the default stays.
    }
  }
}

/** A sound context, made now: call it in the tap's handler, before anything is awaited. */
export function newAudioContext(options?: AudioContextOptions): AudioContext {
  playbackSession();
  const context = new AudioContext(options);
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  return context;
}
