import { describe, expect, it } from "vitest";
import { maySelfPublish, parseVerdict } from "./screening";

describe("parseVerdict", () => {
  it("publishes only on an explicit hold false", () => {
    expect(parseVerdict('{"hold": false, "reason": "none"}').hold).toBe(false);
    expect(parseVerdict('```json\n{"hold": false}\n```').hold).toBe(false);
  });

  it("holds on anything else", () => {
    for (const text of ["", "yes", "{}", '{"hold": "false"}', '{"hold": true, "reason": "person"}']) {
      expect(parseVerdict(text).hold).toBe(true);
    }
  });
});

describe("maySelfPublish", () => {
  it("never lets rights or strike damage posts publish without a person", () => {
    for (const category of ["protest", "detention", "abuse", "harassment", "strike_damage"] as const) {
      expect(maySelfPublish({ category })).toBe(false);
    }
    expect(maySelfPublish({ category: "water" })).toBe(true);
  });
});
