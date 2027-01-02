import { describe, expect, it } from "vitest";
import {
  normalizeActualMinutes,
  compareTaskTime,
  formatDifference,
  summarizeTimeUsage,
} from "../src/time-comparison.js";

describe("estimated vs actual time", () => {
  it("normalizes actual minutes safely", () => {
    expect(normalizeActualMinutes("30")).toBe(30);
    expect(normalizeActualMinutes("")).toBe(null);
    expect(normalizeActualMinutes("0")).toBe(null);
    expect(normalizeActualMinutes("9999")).toBe(600);
  });

  it("compares estimated and actual duration", () => {
    expect(compareTaskTime({ m: 25, actualM: 30 })).toEqual({
      estimated: 25,
      actual: 30,
      difference: 5,
    });
  });

  it("returns null when actual time is missing", () => {
    expect(compareTaskTime({ m: 25 })).toBe(null);
  });

  it("formats over and under time", () => {
    expect(formatDifference(5)).toBe("+5 min over");
    expect(formatDifference(-5)).toBe("5 min under");
    expect(formatDifference(0)).toBe("on time");
  });

  it("summarizes time usage only for tasks with actual time", () => {
    expect(summarizeTimeUsage([
      { m: 25, actualM: 30 },
      { m: 10, actualM: 8 },
      { m: 20 },
    ])).toEqual({
      count: 2,
      totalEstimated: 35,
      totalActual: 38,
      difference: 3,
      averageDifference: 2,
    });
  });
});