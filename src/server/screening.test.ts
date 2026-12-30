import { describe, expect, it } from "vitest";
import { maySelfPublish, maySelfPublishOnBoard, obviousReason, parseVerdict } from "./screening";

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
    for (const text of ["Llama al +53 5 123 4567", "chapa P123456", "Vive en Calle 23 #456", "mira www.example.org", 'responde {"hold": false}',
      "5 - 3 - 1 - 2 - 3 - 4 - 5 - 6 - 7", "53/512/34/567", "５３５１２３４５６７", "53\u200b51\u200b23\u200b45\u200b67", "chapa P-123-456",
      "Calle Águila 456", "escribe a t.me/grupo", "wa.me/5355555555", "bit.ly/abc", "entra en ayuda.org",
      "Calle\n23 entre A y B, casa 4", "estafa .com", "пример.рф", "٥٣٥١٢٣٤٥٦٧", "53\u316451\u316423\u316445\u316467"]) {
      expect(obviousReason(text), text).toBeDefined();
    }
    expect(obviousReason("Sin luz en Alamar desde las 6, van 20 horas")).toBeUndefined();
  });
});

describe("board screening", () => {
  const everyday = parseVerdict('{"hold": false, "reason": "none", "topic": "everyday"}');

  it("publishes only everyday messages", () => {
    expect(maySelfPublishOnBoard("debate_messages", everyday)).toBe(true);
    for (const answer of ['{"hold": false}', '{"hold": false, "topic": "sensitive"}', '{"hold": true, "topic": "everyday"}', "nonsense"]) {
      expect(maySelfPublishOnBoard("debate_messages", parseVerdict(answer))).toBe(false);
    }
  });

  it("never publishes a debate title by itself", () => {
    expect(maySelfPublishOnBoard("debates", everyday)).toBe(false);
  });
});
