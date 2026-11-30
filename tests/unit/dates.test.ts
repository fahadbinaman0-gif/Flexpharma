import { describe, expect, it } from "vitest";
import { formatDateBD, formatDateTimeBD, formatTimeBD } from "@/lib/dates";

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
