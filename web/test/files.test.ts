import { expect, it } from "vitest";
import { filterInputs } from "../src/files";

it("keeps known formats and drops subfolders unless asked", () => {
  const f = (name: string, folder: string) => ({ file: new File([""], name), folder });
  const inputs = [f("a.jpg", ""), f("b.png", "Photos"), f("c.mp4", "Photos/2024"), f("notes.xyz", "Photos")];
  expect(filterInputs(inputs, true).map((i) => i.file.name)).toEqual(["a.jpg", "b.png", "c.mp4"]);
  expect(filterInputs(inputs, false).map((i) => i.file.name)).toEqual(["a.jpg", "b.png"]);
});
