// The key of a score or an improvisation, in the words of each language.
import { expect, it, vi } from "vitest";

const names = async (lang: string) => {
  vi.resetModules();
  vi.stubGlobal("document", { documentElement: { lang } });
  const { keyName, keyText } = await import("../src/music/theory");
  const c = { tonic: 0, mode: "major", clarity: 1, fifths: 0 } as const;
  return [keyText(keyName(c)), ...["G major", "E♭ major", "F♯ minor", "B♭ minor", ""].map(keyText)];
};

it("names the keys", async () => {
  expect(await names("en")).toEqual(["C major", "G major", "E♭ major", "F♯ minor", "B♭ minor", ""]);
  expect(await names("fr")).toEqual(["do majeur", "sol majeur", "mi bémol majeur", "fa dièse mineur", "si bémol mineur", ""]);
});
