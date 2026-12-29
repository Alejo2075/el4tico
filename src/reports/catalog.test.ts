import { describe, expect, it } from "vitest";
import { hidesLocation, insideCuba, needsReview, roundCoordinate } from "./catalog";

describe("report rules", () => {
  it("rounds coordinates to the database grid", () => {
    expect(roundCoordinate(23.11359)).toBe(23.12);
    expect(roundCoordinate(-82.36659)).toBe(-82.36);
  });

  it("never sends a location with a rights report", () => {
    expect(hidesLocation("detention")).toBe(true);
    expect(hidesLocation("water")).toBe(false);
  });

  it("holds rights and strike damage reports for review", () => {
    expect(needsReview("strike_damage")).toBe(true);
    expect(needsReview("protest")).toBe(true);
    expect(needsReview("urgent_help")).toBe(false);
  });

  it("drops positions outside Cuba", () => {
    expect(insideCuba(23.1, -82.4)).toBe(true);
    expect(insideCuba(25.8, -80.2)).toBe(false);
  });
});
