import { expect, it } from "vitest";
import { filterInputs } from "../src/files";

it("keeps known formats and drops subfolders unless asked", () => {
  const f = (name: string, folder: string) => ({ file: new File([""], name), folder });
  const inputs = [f("a.jpg", ""), f("b.png", "Photos"), f("c.mp4", "Photos/2024"), f("notes.xyz", "Photos")];
  expect(filterInputs(inputs, true).map((i) => i.file.name)).toEqual(["a.jpg", "b.png", "c.mp4"]);
  expect(filterInputs(inputs, false).map((i) => i.file.name)).toEqual(["a.jpg", "b.png"]);
});

import { readFileSync } from "node:fs";
import { identify, sniffBytes } from "../src/sniff";

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../e2e/fixtures/${name}`, import.meta.url)));

it("recognizes formats from their first bytes", () => {
  expect(sniffBytes(fixture("photo-gps.jpg"))).toBe("jpg");
  expect(sniffBytes(fixture("alpha.png"))).toBe("png");
  expect(sniffBytes(fixture("small.webp"))).toBe("webp");
  expect(sniffBytes(fixture("one-page.pdf"))).toBe("pdf");
  expect(sniffBytes(fixture("clip.webm"))).toBe("webm");
  expect(sniffBytes(fixture("iphone.heic"))).toBe("heic");
  expect(sniffBytes(fixture("light-gps.avif"))).toBe("avif");
  const named = Buffer.from("\0\0\0\x1cftypmif1\0\0\0\0mif1avifmiaf", "latin1");
  expect(sniffBytes(named)).toBe("avif"); // some programs name its family first
  expect(sniffBytes(Buffer.from(named.toString("latin1").replace("avif", "heic"), "latin1"))).toBe("heic");
  expect(sniffBytes(fixture("alpha.psd"))).toBe("psd");
  expect(sniffBytes(fixture("quiet.wav"))).toBe("wav");
  expect(sniffBytes(fixture("quiet.mp3"))).toBe("mp3");
  expect(sniffBytes(fixture("logo.svg"))).toBe("svg");
  expect(sniffBytes(fixture("letter.rtf"))).toBe("rtf");
  // ZIP-based documents and plain text keep what their name says.
  expect(sniffBytes(fixture("letter.docx"))).toBeNull();
  expect(sniffBytes(fixture("notes.md"))).toBeNull();
});

it("names files after what they hold", async () => {
  const jpeg = fixture("photo-gps.jpg");
  const named = (name: string) => ({ file: new File([jpeg], name), folder: "" });
  const out = await identify([named("IMG_0001"), named("photo.png"), named("photo.jpeg"), named("photo.JPG"), { file: new File([], "empty.png"), folder: "" }]);
  expect(out.map((i) => i.file.name)).toEqual(["IMG_0001.jpg", "photo.jpg", "photo.jpeg", "photo.JPG", "empty.png"]);
});
