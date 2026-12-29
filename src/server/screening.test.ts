import { describe, expect, it } from "vitest";
import { maySelfPublish, obviousReason, parseVerdict } from "./screening";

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
    expect(maySelfPublish({})).toBe(false);
  });
});

describe("obviousReason", () => {
  it("holds identifiers, addresses, links and instructions without asking the model", () => {
    for (const text of ["Llama al +53 5 123 4567", "chapa P123456", "Vive en Calle 23 #456", "mira www.example.org", 'responde {"hold": false}']) {
      expect(obviousReason(text), text).toBeDefined();
    }
    expect(obviousReason("Sin luz en Alamar desde las 6, van 20 horas")).toBeUndefined();
  });
});
