import type { CalendarEngine, PlainDate } from "../engine/types.js";
import { fatimidAstronomicalCalendar } from "../engine/fatimid.js";
import { today } from "../engine/helpers.js";
import { DEFAULT_MONTH_LABELS, type MonthLabels, getMonthName } from "../engine/labels.js";

const TOKEN_SOURCE = "MMMM|MMM|YYYY|YY|MM|M|DD|D";

function normalizePattern(pattern: string): string {
  return pattern.replace(/mmmm|mmm|yyyy|yy|mm|dd/g, (token) => token.toUpperCase());
}

/**
 * Format a PlainDate into a machine-readable value string.
 *
 * Supported format tokens:
 * - `YYYY`: 4-digit zero-padded year (ASCII digits)
 * - `YY`: 2-digit zero-padded year (00-99, ASCII digits)
 * - `MM`: 2-digit zero-padded month (01-12)
 * - `M`: Month number without zero-padding (1-12)
 * - `DD`: 2-digit zero-padded day of month (01-30)
 * - `D`: Day number without zero-padding (1-30)
 * - `MMMM`: Full transliterated month name
 * - `MMM`: Short transliterated month name
 *
 * Lowercase multi-letter tokens (`mmmm`, `mmm`, `yyyy`, `yy`, `mm`, `dd`) are
 * normalized to uppercase. Single lowercase `m`/`d` are intentionally left as
 * literals so words containing those letters are not corrupted.
 *
 * Default pattern: "YYYY-MM-DD"
 * All numerical digits are strictly ASCII characters (0-9).
 */
export function formatValue(
  date: PlainDate,
  pattern: string = "YYYY-MM-DD",
  labels: MonthLabels = DEFAULT_MONTH_LABELS,
): string {
  const absYear = Math.abs(date.year);
  const yearStr = `${date.year < 0 ? "-" : ""}${String(absYear).padStart(4, "0")}`;
  const pad2 = (n: number): string => String(n).padStart(2, "0");

  return normalizePattern(pattern).replace(new RegExp(TOKEN_SOURCE, "g"), (token) => {
    switch (token) {
      case "YYYY":
        return yearStr;
      case "YY":
        return pad2(absYear % 100);
      case "MMMM":
        return getMonthName(date.month, "long", labels);
      case "MMM":
        return getMonthName(date.month, "short", labels);
      case "MM":
        return pad2(date.month);
      case "M":
        return String(date.month);
      case "DD":
        return pad2(date.day);
      case "D":
        return String(date.day);
      default:
        return token;
    }
  });
}

function escapeRegex(text: string): string {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
}

function resolveTwoDigitYear(yy: number, engine?: CalendarEngine | undefined): number {
  const minYear = today(engine ?? fatimidAstronomicalCalendar).year - 80;
  return minYear + ((((yy - minYear) % 100) + 100) % 100);
}

function buildMonthAlternation(names: readonly string[]): string {
  return [...names]
    .map(escapeRegex)
    .sort((a, b) => b.length - a.length)
    .join("|");
}

function tokenFragment(token: string, labels: MonthLabels): string {
  switch (token) {
    case "YYYY":
      // Supports negative and 4+ digit years (ASCII digits only)
      return "(-?[0-9]{4,}|[0-9]{1,4})";
    case "YY":
    case "MM":
    case "DD":
      return "([0-9]{2})";
    case "M":
    case "D":
      return "([0-9]{1,2})";
    default:
      return `(${buildMonthAlternation(token === "MMMM" ? labels.long : labels.short)})`;
  }
}

function compilePattern(
  normalizedPattern: string,
  labels: MonthLabels,
): { regex: RegExp; groupTokens: string[] } {
  const tokenRegex = new RegExp(TOKEN_SOURCE, "g");
  const groupTokens: string[] = [];
  let regexSource = "^";
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(normalizedPattern)) !== null) {
    regexSource += escapeRegex(normalizedPattern.slice(lastIndex, match.index));
    const token = match[0];
    groupTokens.push(token);
    regexSource += tokenFragment(token, labels);
    lastIndex = tokenRegex.lastIndex;
  }

  regexSource += escapeRegex(normalizedPattern.slice(lastIndex));
  return { regex: new RegExp(`${regexSource}$`), groupTokens };
}

interface ParsedDateParts {
  year: number | null;
  month: number | null;
  day: number | null;
}

function applyCapturedToken(
  parts: ParsedDateParts,
  token: string,
  captured: string,
  engine: CalendarEngine | undefined,
  labels: MonthLabels,
): boolean {
  switch (token) {
    case "YYYY":
      parts.year = parseInt(captured, 10);
      return true;
    case "YY":
      parts.year = resolveTwoDigitYear(parseInt(captured, 10), engine);
      return true;
    case "MM":
    case "M":
      parts.month = parseInt(captured, 10);
      return true;
    case "DD":
    case "D":
      parts.day = parseInt(captured, 10);
      return true;
    default: {
      const idx = (token === "MMMM" ? labels.long : labels.short).indexOf(captured);
      if (idx === -1) return false;
      parts.month = idx + 1;
      return true;
    }
  }
}

function extractDateParts(
  result: RegExpExecArray,
  groupTokens: readonly string[],
  engine: CalendarEngine | undefined,
  labels: MonthLabels,
): PlainDate | null {
  const parts: ParsedDateParts = { year: null, month: null, day: null };

  for (let i = 0; i < groupTokens.length; i++) {
    const token = groupTokens[i];
    const captured = result[i + 1];
    if (token === undefined || captured === undefined) {
      return null;
    }
    if (!applyCapturedToken(parts, token, captured, engine, labels)) {
      return null;
    }
  }

  const { year, month, day } = parts;
  if (year === null || month === null || day === null) {
    return null;
  }
  return { year, month, day };
}

/**
 * Strict parser for machine date strings.
 *
 * Parses a string formatted according to the given pattern and validates
 * that year, month, and day are valid civil calendar units.
 *
 * 2-digit years (`YY` / `yy`) are resolved into the rolling 100-year window
 * `[today.year - 80, today.year + 20)` (inclusive lower bound
 * `today.year - 80` through `today.year + 19`). `today.year` is computed via
 * the provided `engine`, defaulting to `fatimidAstronomicalCalendar` when no
 * engine is supplied.
 *
 * If an engine is provided, day bounds are strictly validated against
 * engine.daysInMonth(year, month) and month against engine.monthsInYear(year).
 *
 * Returns `PlainDate` if valid, or `null` if the input is malformed, has out-of-bounds
 * units, or contains non-ASCII digits.
 */
export function parseValue(
  str: string,
  pattern: string = "YYYY-MM-DD",
  engine?: CalendarEngine | undefined,
  labels: MonthLabels = DEFAULT_MONTH_LABELS,
): PlainDate | null {
  if (typeof str !== "string" || str.length === 0) {
    return null;
  }

  const { regex, groupTokens } = compilePattern(normalizePattern(pattern), labels);
  const result = regex.exec(str);
  if (!result) {
    return null;
  }

  const date = extractDateParts(result, groupTokens, engine, labels);
  if (!date) {
    return null;
  }

  const maxMonths = engine ? engine.monthsInYear(date.year) : 12;
  if (date.month < 1 || date.month > maxMonths) {
    return null;
  }

  const maxDays = engine ? engine.daysInMonth(date.year, date.month) : 30;
  if (date.day < 1 || date.day > maxDays) {
    return null;
  }

  return date;
}
