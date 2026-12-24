import { describe, expect, it } from "vitest";
import { mergeClusters } from "../src/access/clusters";

const german = { vowel_clusters: [["a", "ɪ"], ["a", "ʊ"]] as [string, string][], phoneme_id_map: { a: [14], ɪ: [74], ʊ: [100], aɪ: [161], aʊ: [162] } };

describe("sounds a voice learned as one", () => {
  it("sends them as one, stress mark kept", () => {
    // ^ d ɾ ˈ a ɪ $ : "drei"
    expect(mergeClusters([1, 0, 17, 0, 92, 0, 120, 0, 14, 0, 74, 0, 2], german)).toEqual([1, 0, 17, 0, 92, 0, 120, 0, 161, 0, 2]);
  });
  it("leaves other sounds and other voices alone", () => {
    expect(mergeClusters([1, 0, 14, 0, 26, 0, 2], german)).toEqual([1, 0, 14, 0, 26, 0, 2]);
    expect(mergeClusters([1, 0, 14, 0, 74, 0, 2], {})).toEqual([1, 0, 14, 0, 74, 0, 2]);
  });
});
