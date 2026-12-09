// After `vite build`: the Cloudflare headers file at the root of the assets folder and
// the tools hub page at /tools/.
import { copyFileSync, mkdirSync } from "node:fs";

const here = (p) => new URL(p, import.meta.url);
copyFileSync(here("./_headers"), here("../dist/_headers"));
mkdirSync(here("../dist/tools"), { recursive: true });
copyFileSync(here("./hub/index.html"), here("../dist/tools/index.html"));
console.log("dist/_headers and dist/tools/index.html written");
