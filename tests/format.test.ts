import { describe, expect, it } from "vitest";
import { formatDateRange, formatResult } from "../src/format";

describe("formatResult", () => {
  it("formats times like WCA Live", () => {
    expect(formatResult(5639, "555")).toBe("56.39");
    expect(formatResult(6559, "555")).toBe("1:05.59");
    expect(formatResult(795, "clock")).toBe("7.95");
    expect(formatResult(372345, "666")).toBe("1:02:03.45");
  });
  it("formats DNF, DNS and empty attempts", () => {
    expect(formatResult(-1, "333")).toBe("DNF");
    expect(formatResult(-2, "333")).toBe("DNS");
    expect(formatResult(0, "333")).toBe("");
    expect(formatResult(null, "333")).toBe("");
  });
  it("formats fewest moves singles and means", () => {
    expect(formatResult(28, "333fm")).toBe("28");
    expect(formatResult(2833, "333fm", "average")).toBe("28.33");
  });
  it("formats multi-blind", () => {
    // 11/13 in 58:23: points 9 → DD 90, time 3503 s, missed 2
    expect(formatResult(900350302, "333mbf")).toBe("11/13 58:23");
  });
});

describe("formatDateRange", () => {
  it("collapses shared month and year", () => {
    expect(formatDateRange("2026-11-21", "2026-11-21")).toBe("21 Nov 2026");
    expect(formatDateRange("2026-11-21", "2026-11-22")).toBe("21 – 22 Nov 2026");
    expect(formatDateRange("2026-11-30", "2026-12-01")).toBe("30 Nov – 1 Dec 2026");
  });
});
