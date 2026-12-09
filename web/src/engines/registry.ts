import type { Engine } from "./types";

/**
 * Engines of the web app, by the name used in spec/routes.json ("web" key).
 * Routes whose engine is not registered here are hidden like a missing engine in the
 * desktop app. The engines arrive in steps 2 to 4 of the web plan (images, media,
 * Markdown); they are loaded lazily, so registering one costs nothing until it runs.
 */
const ENGINES = new Map<string, Engine>();

export function registerEngine(engine: Engine): void {
  ENGINES.set(engine.id, engine);
}

export function getEngine(id: string): Engine | undefined {
  return ENGINES.get(id);
}

/** A chained route ("svg+image") is its own engine, which uses the others it names. */
export function engineAvailable(id: string): boolean {
  return ENGINES.has(id);
}
