import { describe, expect, it } from "vitest";
import { syllables } from "../src/access/syllables";

const cut = (w: string) => syllables(w).join("-");

describe("French written syllables", () => {
  it("cuts as taught at school", () => {
    expect(cut("chocolat")).toBe("cho-co-lat");
    expect(cut("table")).toBe("ta-ble");
    expect(cut("parapluie")).toBe("pa-ra-pluie");
    expect(cut("maison")).toBe("mai-son");
    expect(cut("arbre")).toBe("ar-bre");
    expect(cut("construction")).toBe("cons-truc-tion");
    expect(cut("école")).toBe("é-co-le");
    expect(cut("théâtre")).toBe("thé-â-tre");
    expect(cut("poète")).toBe("po-è-te");
    expect(cut("ballon")).toBe("bal-lon");
    expect(cut("montagne")).toBe("mon-ta-gne");
    expect(cut("éléphant")).toBe("é-lé-phant");
    expect(cut("question")).toBe("ques-tion");
    expect(cut("guitare")).toBe("gui-ta-re");
    expect(cut("Bateau")).toBe("Ba-teau");
  });
  it("leaves short words whole", () => {
    expect(syllables("le")).toEqual(["le"]);
    expect(syllables("trois")).toEqual(["trois"]);
    expect(syllables("pff")).toEqual(["pff"]);
  });
});
