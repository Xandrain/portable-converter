// Registers the engines available in this version of the web app.
import { imageEngine } from "./image";
import { mediaEngine } from "./media";
import { markdownPdfEngine, officeEngine } from "./office";
import { pandocEngine } from "./pandoc";
import { pdfEngine } from "./pdf";
import { registerEngine } from "./registry";
import { svgEngine, svgImageEngine } from "./svg";

for (const engine of [imageEngine, svgEngine, svgImageEngine, pdfEngine, mediaEngine, pandocEngine, officeEngine, markdownPdfEngine]) registerEngine(engine);
