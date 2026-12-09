// After `vite build`: put the Cloudflare headers file at the root of the assets folder.
import { copyFileSync } from "node:fs";

copyFileSync(new URL("./_headers", import.meta.url), new URL("../dist/_headers", import.meta.url));
console.log("dist/_headers written");
