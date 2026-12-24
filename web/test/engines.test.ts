import { expect, it } from "vitest";
import { magickPlan } from "../src/engines/magickPlan";
import { pageName } from "../src/output";
import { defaultSettings } from "../src/settings";

const s = defaultSettings();

it("plans ImageMagick like the desktop adapter", () => {
  expect(magickPlan("jpg", s)).toMatchObject({ flatten: true, quality: 85, defines: [["JPEG", "sampling-factor", "4:2:0"]] });
  expect(magickPlan("jpg", { ...s, quality: "high" }).defines).toEqual([["JPEG", "sampling-factor", "1x1"]]);
  expect(magickPlan("png", { ...s, compression: "maximum" })).toMatchObject({ flatten: false, quality: null, defines: [["PNG", "compression-level", "9"]] });
  expect(magickPlan("webp", s).defines).toEqual([["WEBP", "method", "4"]]);
  expect(magickPlan("tiff", { ...s, compression: "fast" }).compression).toBe("LZW");
  expect(magickPlan("tiff", s)).toMatchObject({ compression: "Zip", quality: 40 });
  expect(magickPlan("jpg", s).jsquash).toEqual({ codec: "jpeg", quality: 85, chromaSubsample: 2 });
  expect(magickPlan("jpg", { ...s, quality: "high" }).jsquash).toMatchObject({ quality: 95, chromaSubsample: 1 });
  expect(magickPlan("webp", s).jsquash).toEqual({ codec: "webp", quality: 85, method: 4 });
  expect(magickPlan("png", { ...s, compression: "maximum" }).jsquash).toEqual({ codec: "oxipng", level: 4 });
  expect(magickPlan("tiff", s).jsquash).toBeNull();
  expect(magickPlan("pdf", s)).toMatchObject({ flatten: true, compression: "JPEG", quality: 85 });
  expect(magickPlan("ico", s)).toMatchObject({ maxEdge: 256, defines: [["ICON", "auto-resize", "256,128,64,48,32,16"]] });
  expect(magickPlan("ico", { ...s, resolution: "480p" }).maxEdge).toBe(256);
  expect(magickPlan("png", { ...s, resolution: "720p" }).maxEdge).toBe(1280);
});

it("names PDF pages like pdftoppm", () => {
  expect(pageName("report", 3, 9, ".png")).toBe("report-3.png");
  expect(pageName("report", 3, 12, ".png")).toBe("report-03.png");
  expect(pageName("report", 7, 120, ".jpg")).toBe("report-007.jpg");
});
