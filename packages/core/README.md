# @taarikh/core

Pure, headless calendar arithmetic, Fatimid Astronomical Hijri engine, Julian Day Number (JDN) conversions, and date formatting for JavaScript and TypeScript.

[![npm version](https://img.shields.io/npm/v/@taarikh/core.svg)](https://www.npmjs.com/package/@taarikh/core)
[![CI](https://github.com/hussainweb/taarikh-picker/actions/workflows/ci.yml/badge.svg)](https://github.com/hussainweb/taarikh-picker/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/hussainweb/taarikh-picker/blob/main/LICENSE)

---

## Features

- **Zero Runtime Dependencies**: Pure vanilla TypeScript compiled to lightweight, tree-shakeable ESM (`"sideEffects": false`). ~22 KB uncompressed (~6.8 KB gzipped).
- **Strictly Headless**: Zero DOM or browser dependencies (`window`, `document`, and `HTMLElement` are not used). Runs in Node.js (>= 18), Deno, Bun, Cloudflare Workers, React Native, or browser applications.
- **Fatimid Astronomical Hijri Engine**: Astronomical calculation based on the Fatimid tabular calendar, with decoupled Julian Day Number (JDN) conversions matching `hussainweb/date-converter`.
- **Date Arithmetic**: Addition and subtraction across days, months, and leap years (`addDays`, `addMonths`, `addYears`), date comparison (`compareDates`, `isBefore`, `isAfter`, `isSameDay`), and weekday resolution (`weekday`, `weekdayFromJdn`).
- **Formatting & Parsing**: Format to standard zero-padded ASCII values (`formatValue`), parse strings (`parseValue`), render localized display strings (`formatDisplay`), format month headings (`formatMonthHeading`), and retrieve localized weekday names (`getWeekdayNames`).
- **Pluggable Calendar Architecture**: Strongly typed `CalendarEngine` interface allowing custom or non-Gregorian calendar implementations.

---

## Installation

```bash
npm install @taarikh/core
```

---

## Quick Start

### Basic Usage

```ts
import {
  fatimidAstronomicalCalendar,
  formatDisplay,
  formatValue,
  parseValue,
  today,
} from "@taarikh/core";

// Today's Hijri date
const now = today(fatimidAstronomicalCalendar);
console.log(now);
// => { year: 1448, month: 4, day: 22 }

// Format as ISO ASCII value (default "YYYY-MM-DD")
console.log(formatValue(now));
// => "1448-04-22"

// Parse an ASCII string back to PlainDate
const parsed = parseValue("1448-04-22");
console.log(parsed);
// => { year: 1448, month: 4, day: 22 }

// Format for human display (uses transliterated month names by default)
console.log(formatDisplay(now, fatimidAstronomicalCalendar, { locale: "en" }));
// => "22 Rabi' al-Aakhar 1448"

// Pass custom `labels` for Arabic-script month names
const arabicMonths = {
  long: [
    "محرم",
    "صفر",
    "ربيع الأول",
    "ربيع الآخر",
    "جمادى الأولى",
    "جمادى الآخرة",
    "رجب",
    "شعبان",
    "رمضان",
    "شوال",
    "ذو القعدة",
    "ذو الحجة",
  ],
  short: [
    "محرم",
    "صفر",
    "ربيع ١",
    "ربيع ٢",
    "جمادى ١",
    "جمادى ٢",
    "رجب",
    "شعبان",
    "رمضان",
    "شوال",
    "ذو القعدة",
    "ذو الحجة",
  ],
};
console.log(
  formatDisplay(now, fatimidAstronomicalCalendar, { locale: "ar", labels: arabicMonths }),
);
// => "22 ربيع الآخر 1448" (use locale "ar-u-nu-arab" for Arabic-Indic digits)
```

### Gregorian ↔ Hijri Conversion via Julian Day Number

All calendar conversions in `@taarikh/core` are decoupled through Julian Day Numbers (JDN):

```ts
import { fatimidAstronomicalCalendar, gregorianToJulianDay } from "@taarikh/core";

// 1. Convert Gregorian date (2026-10-14) to Julian Day Number
const jdn = gregorianToJulianDay(2026, 10, 14);
console.log("Julian Day:", jdn); // => 2461328

// 2. Convert JDN to Hijri PlainDate
const hijriDate = fatimidAstronomicalCalendar.fromJulianDay(jdn);
console.log("Hijri Date:", hijriDate);
// => { year: 1448, month: 5, day: 4 }

// 3. Convert Hijri PlainDate back to JDN
const convertedJdn = fatimidAstronomicalCalendar.toJulianDay(hijriDate);
console.log("Roundtrip JDN:", convertedJdn); // => 2461328
```

### Date Arithmetic

```ts
import {
  addDays,
  addMonths,
  addYears,
  compareDates,
  fatimidAstronomicalCalendar,
  isBefore,
} from "@taarikh/core";

const date = { year: 1446, month: 9, day: 29 }; // 29th Ramadan 1446

// Add days (handles month rollover and leap years)
const nextDay = addDays(date, 1, fatimidAstronomicalCalendar);
// => { year: 1446, month: 9, day: 30 } (Ramadan has 30 days)

// Add months (clamps days if target month has fewer days)
const nextMonth = addMonths(date, 1, fatimidAstronomicalCalendar);
// => { year: 1446, month: 10, day: 29 }

// Add years
const nextYear = addYears(date, 1, fatimidAstronomicalCalendar);
// => { year: 1447, month: 9, day: 29 }

// Comparison
console.log(compareDates(date, nextDay)); // => -1
console.log(isBefore(date, nextDay)); // => true
```

### Localized Formatting & Weekdays

```ts
import { fatimidAstronomicalCalendar, formatMonthHeading, getWeekdayNames } from "@taarikh/core";

const ramadan = { year: 1448, month: 9, day: 1 };

// Month headings (uses transliterated month names unless custom `labels` are passed)
console.log(formatMonthHeading(ramadan, fatimidAstronomicalCalendar, { locale: "en" }));
// => "Ramadan al-Moazzam 1448"

console.log(
  formatMonthHeading(ramadan, fatimidAstronomicalCalendar, {
    locale: "ar",
    labels: arabicMonths,
  }),
);
// => "رمضان 1448"

// Weekday names derived from Intl or customized
const weekdays = getWeekdayNames("ar", "short", 6); // 6 = Saturday
console.log(weekdays);
// => ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"]
```

---

## API Reference

### Calendar Engine

#### `fatimidAstronomicalCalendar`

An instance of `FatimidAstronomicalCalendar` implementing `CalendarEngine`:

- `toJulianDay(date: PlainDate): number`: Converts a Hijri date to Julian Day Number.
- `fromJulianDay(jdn: number): PlainDate`: Converts a Julian Day Number to a Hijri date.
- `daysInMonth(year: number, month: number): number`: Returns the number of days in the specified month (29 or 30).
- `isKabisa(year: number): boolean`: Returns true if the Hijri year is a leap (kabisa) year (years `[2, 5, 8, 10, 13, 16, 19, 21, 24, 27, 29]` in a 30-year cycle). Defined on `FatimidAstronomicalCalendar`, not on the base `CalendarEngine` interface.
- `monthsInYear(year: number): number`: Returns 12.

### Functions

#### Date Arithmetic & Queries

- `today(engine: CalendarEngine, date?: Date): PlainDate`: Returns current date in the specified calendar.
- `addDays(date: PlainDate, days: number, engine: CalendarEngine): PlainDate`
- `addMonths(date: PlainDate, months: number, engine: CalendarEngine): PlainDate`
- `addYears(date: PlainDate, years: number, engine: CalendarEngine): PlainDate`
- `weekday(jdn: number): number` / `weekday(date: PlainDate, engine: CalendarEngine): number`: Returns weekday (0 = Sunday .. 6 = Saturday).
- `weekdayFromJdn(jdn: number): number`: Returns weekday from Julian Day Number.
- `compareDates(a: PlainDate, b: PlainDate): number`: Returns negative if `a < b`, 0 if `a === b`, positive if `a > b`.
- `isSameDay(a: PlainDate, b: PlainDate): boolean`
- `isBefore(a: PlainDate, b: PlainDate): boolean`
- `isAfter(a: PlainDate, b: PlainDate): boolean`
- `gregorianToJulianDay(year: number, month: number, day: number): number`

#### Formatting & Parsing

- `formatValue(date: PlainDate, pattern?: string, labels?: MonthLabels): string`: Formats a date into an ASCII value string (default `"YYYY-MM-DD"`).
- `parseValue(str: string, pattern?: string, engine?: CalendarEngine, labels?: MonthLabels): PlainDate | null`: Parses an ASCII value string into a `PlainDate` or `null`.
- `formatDisplay(date: PlainDate, engine: CalendarEngine, options?: DisplayOptions): string`: Formats a date for human display with localized numerals and month names (defaults to transliterated month names unless `options.labels` is provided).
- `formatMonthHeading(date: PlainDate, engine: CalendarEngine, options?: { month?: "long" | "short"; locale?: string; labels?: MonthLabels; order?: "dmy" | "mdy" | "ymd" }): string`
- `getWeekdayNames(locale?: string, format?: "long" | "short" | "narrow" | "min", firstDay?: number, customWeekdays?: WeekdayLabels | readonly string[]): string[]`
- `getMonthName(month: number, format?: "long" | "short", labels?: MonthLabels): string`

---

## TypeScript Types

```ts
export interface PlainDate {
  readonly year: number;
  readonly month: number; // 1-indexed (1..12)
  readonly day: number; // 1-indexed (1..30)
}

export interface CalendarEngine {
  readonly id: string;
  monthsInYear(year: number): number;
  daysInMonth(year: number, month: number): number;
  toJulianDay(date: PlainDate): number;
  fromJulianDay(jdn: number): PlainDate;
}
```

---

## Related Packages

- [`@taarikh/picker`](https://www.npmjs.com/package/@taarikh/picker): Accessible HTML/DOM Hijri date picker component with zero third-party dependencies, built on `@taarikh/core`.

---

## License

MIT © [Hussain Abbas](https://github.com/hussainweb)
