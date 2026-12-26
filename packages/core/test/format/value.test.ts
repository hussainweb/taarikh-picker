import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { type CalendarEngine, fatimidAstronomicalCalendar, today } from "../../src/engine/index.js";
import { formatValue, parseValue } from "../../src/format/index.js";

describe("formatValue", () => {
  it("formats date to default YYYY-MM-DD pattern with zero-padding", () => {
    expect(formatValue({ year: 1445, month: 9, day: 1 })).toBe("1445-09-01");
    expect(formatValue({ year: 1445, month: 12, day: 29 })).toBe("1445-12-29");
    expect(formatValue({ year: 1, month: 1, day: 1 })).toBe("0001-01-01");
    expect(formatValue({ year: 25, month: 10, day: 5 })).toBe("0025-10-05");
  });

  it("always outputs ASCII digits (0-9)", () => {
    const formatted = formatValue({ year: 1445, month: 9, day: 1 });
    for (const char of formatted) {
      if (char !== "-") {
        const code = char.charCodeAt(0);
        expect(code).toBeGreaterThanOrEqual(48); // '0'
        expect(code).toBeLessThanOrEqual(57); // '9'
      }
    }
  });

  it("handles negative and astronomical year 0", () => {
    expect(formatValue({ year: 0, month: 1, day: 1 })).toBe("0000-01-01");
    expect(formatValue({ year: -5, month: 2, day: 10 })).toBe("-0005-02-10");
    expect(formatValue({ year: -1445, month: 9, day: 1 })).toBe("-1445-09-01");
  });

  it("supports custom date patterns", () => {
    const date = { year: 1445, month: 9, day: 1 };
    expect(formatValue(date, "YYYY/MM/DD")).toBe("1445/09/01");
    expect(formatValue(date, "DD/MM/YYYY")).toBe("01/09/1445");
    expect(formatValue(date, "DD-MM-YYYY")).toBe("01-09-1445");
    expect(formatValue(date, "D/M/YYYY")).toBe("1/9/1445");
    expect(formatValue(date, "YYYY-M-D")).toBe("1445-9-1");
  });

  it("supports month name tokens MMMM and MMM", () => {
    const date = { year: 1445, month: 9, day: 1 };
    expect(formatValue(date, "D MMMM YYYY")).toBe("1 Ramadan al-Moazzam 1445");
    expect(formatValue(date, "D MMM YYYY")).toBe("1 Ramadan 1445");
  });

  it("respects custom month labels for MMMM and MMM", () => {
    const customLabels = {
      long: [
        "M1",
        "M2",
        "M3",
        "M4",
        "M5",
        "M6",
        "M7",
        "M8",
        "Ramadanul Mubarak",
        "M10",
        "M11",
        "M12",
      ],
      short: ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "Ram", "S10", "S11", "S12"],
    };
    const date = { year: 1445, month: 9, day: 1 };
    expect(formatValue(date, "D MMMM YYYY", customLabels)).toBe("1 Ramadanul Mubarak 1445");
    expect(formatValue(date, "D MMM YYYY", customLabels)).toBe("1 Ram 1445");
  });

  it("supports YY and lowercase yy 2-digit year tokens", () => {
    expect(formatValue({ year: 1445, month: 9, day: 1 }, "DD/MM/YY")).toBe("01/09/45");
    expect(formatValue({ year: 1445, month: 9, day: 1 }, "dd/mm/yy")).toBe("01/09/45");
    expect(formatValue({ year: 1405, month: 9, day: 1 }, "YY-MM-DD")).toBe("05-09-01");
    expect(formatValue({ year: 1400, month: 1, day: 1 }, "D MMM yy")).toBe("1 Moharram 00");
    expect(formatValue({ year: 5, month: 2, day: 10 }, "DD-MM-YY")).toBe("10-02-05");
    expect(formatValue({ year: 0, month: 1, day: 1 }, "YY")).toBe("00");
    expect(formatValue({ year: -5, month: 2, day: 10 }, "YY")).toBe("05");
    expect(formatValue({ year: -1445, month: 9, day: 1 }, "YY")).toBe("45");
    // Ensure YYYY is still matched as a 4-digit year rather than two YY tokens
    expect(formatValue({ year: 1445, month: 9, day: 1 }, "YYYY/YY")).toBe("1445/45");
  });

  it("does not corrupt single lowercase m or d in literal words", () => {
    const date = { year: 1445, month: 9, day: 1 };
    expect(formatValue(date, "day dd of month mm, yy")).toBe("day 01 of month 09, 45");
    expect(formatValue(date, "dated dd-mm-yy")).toBe("dated 01-09-45");
    expect(formatValue(date, "made D/M/YY")).toBe("made 1/9/45");
  });
});

describe("parseValue", () => {
  it("parses valid YYYY-MM-DD strings to PlainDate", () => {
    expect(parseValue("1445-09-01")).toEqual({ year: 1445, month: 9, day: 1 });
    expect(parseValue("0001-01-01")).toEqual({ year: 1, month: 1, day: 1 });
    expect(parseValue("-0005-02-10")).toEqual({ year: -5, month: 2, day: 10 });
    expect(parseValue("0000-01-01")).toEqual({ year: 0, month: 1, day: 1 });
  });

  it("validates day against calendar engine", () => {
    // Safar (month 2) has 29 days
    expect(parseValue("1445-02-29", "YYYY-MM-DD", fatimidAstronomicalCalendar)).toEqual({
      year: 1445,
      month: 2,
      day: 29,
    });
    expect(parseValue("1445-02-30", "YYYY-MM-DD", fatimidAstronomicalCalendar)).toBeNull();

    // 1445 is kabisa: month 12 has 30 days
    expect(parseValue("1445-12-30", "YYYY-MM-DD", fatimidAstronomicalCalendar)).toEqual({
      year: 1445,
      month: 12,
      day: 30,
    });

    // 1444 is non-kabisa: month 12 has 29 days
    expect(parseValue("1444-12-29", "YYYY-MM-DD", fatimidAstronomicalCalendar)).toEqual({
      year: 1444,
      month: 12,
      day: 29,
    });
    expect(parseValue("1444-12-30", "YYYY-MM-DD", fatimidAstronomicalCalendar)).toBeNull();
  });

  it("rejects out-of-range dates", () => {
    // Month out of range
    expect(parseValue("1445-00-01")).toBeNull();
    expect(parseValue("1445-13-01")).toBeNull();

    // Day out of range
    expect(parseValue("1445-09-00")).toBeNull();
    expect(parseValue("1445-09-31")).toBeNull();
  });

  it("strictly rejects malformed or mismatching strings", () => {
    expect(parseValue("")).toBeNull();
    expect(parseValue("invalid")).toBeNull();
    expect(parseValue("1445-09")).toBeNull();
    expect(parseValue("1445/09/01", "YYYY-MM-DD")).toBeNull();
    // In YYYY-MM-DD, MM and DD require 2 digits
    expect(parseValue("1445-9-1", "YYYY-MM-DD")).toBeNull();
    // Trailing or leading garbage
    expect(parseValue("1445-09-01 ")).toBeNull();
    expect(parseValue(" 1445-09-01")).toBeNull();
    expect(parseValue("1445-09-01extra")).toBeNull();
  });

  it("strictly rejects non-ASCII digits", () => {
    // Arabic-Indic digits must not parse as valid value format
    expect(parseValue("١٤٤٥-٠٩-٠١")).toBeNull();
  });

  it("supports parsing custom patterns", () => {
    expect(parseValue("1/9/1445", "D/M/YYYY")).toEqual({ year: 1445, month: 9, day: 1 });
    expect(parseValue("01/09/1445", "DD/MM/YYYY")).toEqual({ year: 1445, month: 9, day: 1 });
    expect(parseValue("1445/09/01", "YYYY/MM/DD")).toEqual({ year: 1445, month: 9, day: 1 });
    expect(parseValue("1445-9-1", "YYYY-M-D")).toEqual({ year: 1445, month: 9, day: 1 });
  });

  it("supports parsing MMMM and MMM tokens", () => {
    expect(parseValue("1 Ramadan al-Moazzam 1445", "D MMMM YYYY")).toEqual({
      year: 1445,
      month: 9,
      day: 1,
    });
    expect(parseValue("1 Ramadan 1445", "D MMM YYYY")).toEqual({
      year: 1445,
      month: 9,
      day: 1,
    });
    expect(parseValue("1 FakeMonth 1445", "D MMMM YYYY")).toBeNull();
  });

  it("normalizes lowercase pattern tokens (yyyy-mm-dd, dd/mm/yyyy)", () => {
    const date = { year: 1445, month: 9, day: 1 };
    expect(formatValue(date, "yyyy-mm-dd")).toBe("1445-09-01");
    expect(formatValue(date, "dd/mm/yyyy")).toBe("01/09/1445");
    expect(parseValue("1445-09-01", "yyyy-mm-dd", fatimidAstronomicalCalendar)).toEqual(date);
    expect(parseValue("01/09/1445", "dd/mm/yyyy", fatimidAstronomicalCalendar)).toEqual(date);
  });

  it("round-trips formatValue and parseValue for valid dates", () => {
    const dates = [
      { year: 1445, month: 9, day: 1 },
      { year: 1445, month: 12, day: 30 },
      { year: 1444, month: 12, day: 29 },
      { year: 1, month: 1, day: 1 },
      { year: 0, month: 5, day: 15 },
      { year: -10, month: 7, day: 20 },
    ];

    for (const date of dates) {
      const formatted = formatValue(date);
      const parsed = parseValue(formatted, "YYYY-MM-DD", fatimidAstronomicalCalendar);
      expect(parsed).toEqual(date);
    }
  });

  describe("YY / yy 2-digit year parsing", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    function createFixedPivotEngine(fixedYear: number): CalendarEngine {
      return {
        id: `fixed-pivot-${fixedYear}`,
        toJulianDay: (date) => fatimidAstronomicalCalendar.toJulianDay(date),
        fromJulianDay: () => ({ year: fixedYear, month: 1, day: 1 }),
        daysInMonth: (year, month) => fatimidAstronomicalCalendar.daysInMonth(year, month),
        monthsInYear: (year) => fatimidAstronomicalCalendar.monthsInYear(year),
      };
    }

    it("round-trips trailing yy and YY patterns", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
      const date = { year: 1445, month: 9, day: 1 };

      for (const pattern of ["DD/MM/YY", "dd/mm/yy", "YY-MM-DD", "yy-mm-dd", "D MMM yy"]) {
        const formatted = formatValue(date, pattern);
        expect(parseValue(formatted, pattern, fatimidAstronomicalCalendar)).toEqual(date);
      }
    });

    it("resolves 2-digit years across the rolling [today.year - 80, today.year + 20) window", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
      const pivotYear = today(fatimidAstronomicalCalendar).year;
      const minYear = pivotYear - 80;
      const maxInclusiveYear = pivotYear + 19;

      const formatYY = (y: number): string => String(((y % 100) + 100) % 100).padStart(2, "0");

      // Exact boundaries and anchor points
      expect(
        parseValue(`${formatYY(minYear)}-01-01`, "yy-mm-dd", fatimidAstronomicalCalendar),
      ).toEqual({ year: minYear, month: 1, day: 1 });
      expect(
        parseValue(`${formatYY(minYear + 1)}-01-01`, "yy-mm-dd", fatimidAstronomicalCalendar),
      ).toEqual({ year: minYear + 1, month: 1, day: 1 });
      expect(
        parseValue(`${formatYY(pivotYear)}-01-01`, "yy-mm-dd", fatimidAstronomicalCalendar),
      ).toEqual({ year: pivotYear, month: 1, day: 1 });
      expect(
        parseValue(`${formatYY(maxInclusiveYear)}-01-01`, "yy-mm-dd", fatimidAstronomicalCalendar),
      ).toEqual({ year: maxInclusiveYear, month: 1, day: 1 });

      // Bijection over all 100 two-digit values 00..99
      const resolvedYears = new Set<number>();
      for (let yy = 0; yy < 100; yy++) {
        const parsed = parseValue(
          `01-01-${String(yy).padStart(2, "0")}`,
          "dd-mm-yy",
          fatimidAstronomicalCalendar,
        );
        expect(parsed).not.toBeNull();
        if (parsed === null) {
          throw new Error(`Expected parsed date for yy=${yy}`);
        }
        expect(parsed.year).toBeGreaterThanOrEqual(minYear);
        expect(parsed.year).toBeLessThan(pivotYear + 20);
        expect(((parsed.year % 100) + 100) % 100).toBe(yy);
        resolvedYears.add(parsed.year);
      }
      expect(resolvedYears.size).toBe(100);
    });

    it("handles century-aligned and astronomical-year-zero pivot boundaries", () => {
      // Pivot 1480 -> window [1400, 1500)
      const engine1480 = createFixedPivotEngine(1480);
      expect(parseValue("01/01/00", "DD/MM/YY", engine1480)).toEqual({
        year: 1400,
        month: 1,
        day: 1,
      });
      expect(parseValue("01/01/80", "DD/MM/YY", engine1480)).toEqual({
        year: 1480,
        month: 1,
        day: 1,
      });
      expect(parseValue("01/01/99", "DD/MM/YY", engine1480)).toEqual({
        year: 1499,
        month: 1,
        day: 1,
      });

      // Pivot 50 -> window [-30, 70)
      const engine50 = createFixedPivotEngine(50);
      expect(parseValue("01/01/70", "DD/MM/YY", engine50)).toEqual({
        year: -30,
        month: 1,
        day: 1,
      });
      expect(parseValue("01/01/00", "DD/MM/YY", engine50)).toEqual({
        year: 0,
        month: 1,
        day: 1,
      });
      expect(parseValue("01/01/50", "DD/MM/YY", engine50)).toEqual({
        year: 50,
        month: 1,
        day: 1,
      });
      expect(parseValue("01/01/69", "DD/MM/YY", engine50)).toEqual({
        year: 69,
        month: 1,
        day: 1,
      });
    });

    it("defaults to fatimidAstronomicalCalendar when no engine is passed and honors explicit engine", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
      const fatimidTodayYear = today(fatimidAstronomicalCalendar).year;

      // Without engine, defaults to Fatimid Astronomical today.year
      expect(parseValue("01/09/45", "DD/MM/YY")).toEqual({ year: 1445, month: 9, day: 1 });
      expect(
        parseValue(`01/09/${String(fatimidTodayYear % 100).padStart(2, "0")}`, "DD/MM/YY"),
      ).toEqual({ year: fatimidTodayYear, month: 9, day: 1 });

      // With an explicit engine reporting a different century, uses that engine's pivot
      const engine2026 = createFixedPivotEngine(2026);
      expect(parseValue("01/09/45", "DD/MM/YY", engine2026)).toEqual({
        year: 2045,
        month: 9,
        day: 1,
      });
      expect(parseValue("01/09/46", "DD/MM/YY", engine2026)).toEqual({
        year: 1946,
        month: 9,
        day: 1,
      });
    });

    it("validates day bounds against the resolved year in the engine", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));

      // 1445 is kabisa (month 12 has 30 days)
      expect(parseValue("30-12-45", "DD-MM-YY", fatimidAstronomicalCalendar)).toEqual({
        year: 1445,
        month: 12,
        day: 30,
      });
      // 1444 is non-kabisa (month 12 has 29 days)
      expect(parseValue("30-12-44", "DD-MM-YY", fatimidAstronomicalCalendar)).toBeNull();
    });

    it("strictly rejects non-2-digit or non-ASCII YY inputs", () => {
      expect(parseValue("01/09/5", "DD/MM/YY")).toBeNull();
      expect(parseValue("01/09/1445", "DD/MM/YY")).toBeNull();
      expect(parseValue("01/09/-45", "DD/MM/YY")).toBeNull();
      expect(parseValue("01/09/٤٥", "DD/MM/YY")).toBeNull();
    });

    it("preserves single lowercase m and d literals when parsing", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
      const date = { year: 1445, month: 9, day: 1 };

      expect(
        parseValue("day 01 of month 09, 45", "day dd of month mm, yy", fatimidAstronomicalCalendar),
      ).toEqual(date);
      expect(parseValue("dated 01-09-45", "dated dd-mm-yy", fatimidAstronomicalCalendar)).toEqual(
        date,
      );
      expect(parseValue("made 1/9/45", "made D/M/YY", fatimidAstronomicalCalendar)).toEqual(date);
      // Mismatched literal text fails strictly
      expect(
        parseValue("xxx 01 of month 09, 45", "day dd of month mm, yy", fatimidAstronomicalCalendar),
      ).toBeNull();
    });
  });
});
