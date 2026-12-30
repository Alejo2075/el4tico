import { describe, expect, it } from "vitest";
import { remaining } from "./time";

describe("remaining", () => {
  const now = Date.parse("2027-01-01T00:00:00Z");
  const after = (minutes: number) => new Date(now + minutes * 60_000).toISOString();

  it("uses the largest useful unit", () => {
    expect([1, 90, 47 * 60, 72 * 60].map((m) => remaining(after(m), now))).toEqual(["1 min", "1 h", "47 h", "3 d"]);
  });

  it("is empty once closed", () => {
    expect(remaining(after(0), now)).toBe("");
    expect(remaining(after(-5), now)).toBe("");
  });
});
