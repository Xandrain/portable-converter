import { describe, expect, it } from "vitest";
import { httpsRedirect, oldConverterRedirect } from "../cloudflare/redirects";

describe("httpsRedirect", () => {
  it("sends plain HTTP on haineaux.com to HTTPS, keeping path and query", () => {
    expect(httpsRedirect(new URL("http://haineaux.com/tools/"))).toBe("https://haineaux.com/tools/");
    expect(httpsRedirect(new URL("http://haineaux.com/tools/converters/png-to-jpg/?a=1&b=2"))).toBe(
      "https://haineaux.com/tools/converters/png-to-jpg/?a=1&b=2",
    );
    expect(httpsRedirect(new URL("http://haineaux.com/tools"))).toBe("https://haineaux.com/tools");
    expect(httpsRedirect(new URL("http://www.haineaux.com/tools/sitemap.xml"))).toBe(
      "https://www.haineaux.com/tools/sitemap.xml",
    );
  });

  it("leaves HTTPS and local previews alone", () => {
    expect(httpsRedirect(new URL("https://haineaux.com/tools/"))).toBeNull();
    expect(httpsRedirect(new URL("http://localhost:8787/tools/"))).toBeNull();
    expect(httpsRedirect(new URL("http://nothaineaux.com/tools/"))).toBeNull();
  });
});

describe("oldConverterRedirect", () => {
  it("still moves the old converter address", () => {
    expect(oldConverterRedirect(new URL("https://haineaux.com/tools/convert/"))).toBe(
      "https://haineaux.com/tools/converters/",
    );
    expect(oldConverterRedirect(new URL("https://haineaux.com/tools/convert/sw.js"))).toBeNull();
  });
});
