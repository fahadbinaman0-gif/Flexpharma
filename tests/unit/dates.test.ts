import { describe, expect, it } from "vitest";
import {
  daysInMonth,
  dobPick,
  formatDateBD,
  formatDateTimeBD,
  formatTimeBD,
  parseDateParts,
} from "@/lib/dates";

describe("Bangladesh date/time formatting (Asia/Dhaka)", () => {
  // 2026-11-29T00:00:00Z is 06:00 the same day in Dhaka (UTC+6).
  const utcMidnight = new Date("2026-11-29T00:00:00.000Z");

  it("formats the date in Dhaka time", () => {
    expect(formatDateBD(utcMidnight, "en")).toBe("29 Nov 2026");
  });

  it("formats date + time in Dhaka time, 24-hour", () => {
    expect(formatDateTimeBD(utcMidnight, "en")).toBe("29 Nov 2026, 06:00");
    expect(formatTimeBD(utcMidnight, "en")).toBe("06:00");
  });

  it("uses Bengali digits for the bn locale", () => {
    expect(formatDateBD(utcMidnight, "bn")).toContain("২৯");
    expect(formatTimeBD(utcMidnight, "bn")).toBe("০৬:০০");
  });

  it("accepts ISO strings as well as Date objects", () => {
    expect(formatDateBD("2026-11-29T00:00:00.000Z", "en")).toBe("29 Nov 2026");
  });
});

describe("Date-of-birth picking (Day / Month / Year)", () => {
  it("knows the days in each month, leap years included", () => {
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2027, 6)).toBe(30);
    expect(daysInMonth(2027, 12)).toBe(31);
  });

  it("keeps a half-picked date visible and emits only when complete", () => {
    // Day picked, month/year not yet: the dropdown keeps 15, but the
    // form value stays blank — this is the snap-back bug the local
    // part state exists to prevent.
    const half = dobPick({ day: "", month: "", year: "" }, { day: "15" });
    expect(half.parts).toEqual({ day: "15", month: "", year: "" });
    expect(half.value).toBe("");
    const done = dobPick(half.parts, { month: "12", year: "2000" });
    expect(done.value).toBe("2000-12-15");
    // Month then year, day last — same result, any order works.
    const other = dobPick(
      dobPick({ day: "", month: "", year: "" }, { month: "01" }).parts,
      { year: "1995" },
    );
    expect(other.value).toBe("");
    expect(dobPick(other.parts, { day: "01" }).value).toBe("1995-01-01");
  });

  it("clamps the day to the chosen month instead of an invalid date", () => {
    const feb28 = dobPick(
      { day: "31", month: "02", year: "" },
      { year: "2027" },
    );
    expect(feb28.value).toBe("2027-02-28");
    const feb29 = dobPick(
      { day: "31", month: "02", year: "" },
      { year: "2028" },
    );
    expect(feb29.value).toBe("2028-02-29");
  });
});

describe("parseDateParts (dropdown date fields)", () => {
  it("splits a full YYYY-MM-DD value into day/month/year parts", () => {
    expect(parseDateParts("2026-12-13")).toEqual({
      day: "13",
      month: "12",
      year: "2026",
    });
  });

  it("returns all-blank parts for an empty or malformed value", () => {
    expect(parseDateParts("")).toEqual({ day: "", month: "", year: "" });
    expect(parseDateParts("13/12/2026")).toEqual({
      day: "",
      month: "",
      year: "",
    });
    expect(parseDateParts("2026-12")).toEqual({
      day: "",
      month: "",
      year: "",
    });
  });

  it("round-trips through dobPick: parsed parts reassemble the same date", () => {
    const parts = parseDateParts("2026-12-04");
    expect(dobPick(parts, {}).value).toBe("2026-12-04");
  });
});
