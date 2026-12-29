import { describe, expect, it } from "vitest";
import { negotiateLocale } from "./locales";

describe("negotiateLocale", () => {
  it("falls back to Spanish", () => {
    expect(negotiateLocale(null)).toBe("es");
    expect(negotiateLocale("fr-FR,de;q=0.8")).toBe("es");
  });

  it("follows the browser ranking", () => {
    expect(negotiateLocale("en-US,en;q=0.9,es;q=0.8")).toBe("en");
    expect(negotiateLocale("en;q=0.5,es-CU;q=0.9")).toBe("es");
  });

  it("ignores languages the browser refuses", () => {
    expect(negotiateLocale("en;q=0,es;q=0.1")).toBe("es");
  });
});
