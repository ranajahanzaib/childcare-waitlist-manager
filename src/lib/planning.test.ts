import { describe, expect, it } from "vitest";
import { compare, creditUnits, isExpired, overlap } from "./planning";
describe("coverage", () => {
  it("counts only intersecting days and minutes", () => {
    expect(
      compare(
        { days: ["Mon", "Tue"], start: "08:30", end: "17:00" },
        { days: ["Mon"], start: "09:00", end: "16:00" },
      ),
    ).toEqual({
      requiredMinutes: 1020,
      covered: 420,
      uncovered: 600,
      percent: 41,
    });
  });
  it("handles touching and disjoint intervals", () => {
    expect(overlap(0, 10, 10, 20)).toBe(0);
    expect(overlap(0, 10, 20, 30)).toBe(0);
  });
  it("expires at the deadline", () => {
    expect(isExpired(new Date(100), 100)).toBe(true);
    expect(isExpired(new Date(101), 100)).toBe(false);
  });
  it("rounds credit units up to quarter hours", () => {
    expect(creditUnits(61)).toBe(5);
    expect(creditUnits(0)).toBe(0);
    expect(() => creditUnits(-1)).toThrow();
  });
});

import {
  canTransition,
  gaps,
  mergeIntervals,
  validInvitation,
} from "./planning";
describe("coverage and membership boundaries", () => {
  it("merges overlapping and adjacent care without double counting", () => {
    expect(
      mergeIntervals([
        { start: 10, end: 20 },
        { start: 15, end: 25 },
        { start: 25, end: 30 },
      ]),
    ).toEqual([{ start: 10, end: 30 }]);
  });
  it("clips care to requirements and reports every gap", () => {
    expect(
      gaps({ start: 510, end: 1020 }, [
        { start: 400, end: 600 },
        { start: 590, end: 700 },
        { start: 800, end: 1100 },
      ]),
    ).toEqual([{ start: 700, end: 800 }]);
    expect(gaps({ start: 0, end: 60 }, [])).toEqual([{ start: 0, end: 60 }]);
  });
  it("rejects used and expired invitations", () => {
    expect(validInvitation(new Date(100), false, 100)).toBe(false);
    expect(validInvitation(new Date(101), true, 100)).toBe(false);
    expect(validInvitation(new Date(101), false, 100)).toBe(true);
  });
  it("prevents skipping mutual acceptance", () => {
    expect(canTransition("Open", "Confirmed")).toBe(false);
    expect(canTransition("Offer received", "Confirmed")).toBe(true);
    expect(canTransition("Completed", "Confirmed")).toBe(false);
  });
});
