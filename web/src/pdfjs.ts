// What pdf.js needs beside its worker: the decoders of scanned pages (JPEG 2000, JBIG2,
// CCITT), the character tables of Asian fonts and the 14 standard fonts. Without them
// these pages come out blank, with no error. Each file is only fetched when a PDF needs it.
// They are copied from node_modules by vite.config.ts.
declare const __PDFJS_BASE__: string;

export const PDF_RESOURCES = {
  wasmUrl: `${__PDFJS_BASE__}wasm/`,
  cMapUrl: `${__PDFJS_BASE__}cmaps/`,
  cMapPacked: true,
  standardFontDataUrl: `${__PDFJS_BASE__}standard_fonts/`,
};
