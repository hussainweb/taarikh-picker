import type { CalendarEngine, PlainDate } from "@taarikh/core";
import {
  addMonths,
  fatimidAstronomicalCalendar,
  formatMonthHeading,
  formatValue,
  formatYear,
  getMonthName,
  isAfter,
  isBefore,
  parseValue,
  today,
} from "@taarikh/core";
import { CALENDAR_SVG_ICON, DEFAULT_LABELS, nextUniqueId } from "./dom.js";
import { MonthGrid } from "./grid.js";
import type { DialogElements, DialogShellOptions, ResolvedPickerLabels } from "./types.js";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  attrs?: Record<string, string>,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  for (const k in attrs) {
    node.setAttribute(k, attrs[k]!);
  }
  return node;
}

function makeButton(className: string, text?: string, ariaLabel?: string): HTMLButtonElement {
  const btn = el("button", className, ariaLabel ? { "aria-label": ariaLabel } : undefined);
  btn.type = "button";
  if (text) {
    btn.textContent = text;
  }
  return btn;
}

/**
 * Accessible calendar dialog shell implementing WAI-ARIA APG Date Picker Dialog.
 *
 * Provides:
 * - Native <dialog> opened with showModal() (top layer, inert background, Esc dismiss).
 * - Sibling trigger button next to the input (does not open on input focus).
 * - CSS Anchor Positioning relative to the input with centered fallback.
 * - Header with previous/next month buttons, month/year selects, and polite live region.
 * - Month grid (<table role="grid">) with roving tabindex and APG keyboard navigation.
 * - Footer with Today, Clear, and Close buttons.
 * - Complete, idempotent destroy() method unbinding listeners and removing DOM nodes.
 */
export class DialogShell {
  private readonly input: HTMLInputElement;
  private readonly options: DialogShellOptions;
  private readonly engine: CalendarEngine;
  private readonly labels: ResolvedPickerLabels;
  private readonly abortController: AbortController = new AbortController();
  private readonly elements: DialogElements;
  private readonly grid: MonthGrid;
  private readonly valuePattern: string;
  private visibleDate: PlainDate;
  private selectedDate: PlainDate | undefined;
  private destroyed: boolean = false;
  private previousAnchorName: string = "";
  private isProgrammaticChange: boolean = false;
  private hasValidationError: boolean = false;

  public constructor(input: HTMLInputElement, options?: DialogShellOptions) {
    this.input = input;
    this.options = options ?? {};
    this.engine = this.options.calendarEngine ?? fatimidAstronomicalCalendar;
    this.valuePattern = this.options.valuePattern ?? "YYYY-MM-DD";

    const isRtl = this.options.isRtl ?? this.options.dir === "rtl";
    const optLabels = this.options.labels;

    this.labels = {
      chooseDate:
        optLabels?.chooseDate ?? optLabels?.trigger ?? optLabels?.open ?? DEFAULT_LABELS.chooseDate,
      previousMonth: optLabels?.previousMonth ?? optLabels?.prev ?? DEFAULT_LABELS.previousMonth,
      prev: optLabels?.prev ?? (isRtl ? "›" : DEFAULT_LABELS.prev),
      nextMonth: optLabels?.nextMonth ?? optLabels?.next ?? DEFAULT_LABELS.nextMonth,
      next: optLabels?.next ?? (isRtl ? "‹" : DEFAULT_LABELS.next),
      monthSelect: optLabels?.monthSelect ?? DEFAULT_LABELS.monthSelect,
      yearSelect: optLabels?.yearSelect ?? DEFAULT_LABELS.yearSelect,
      today: optLabels?.today ?? DEFAULT_LABELS.today,
      clear: optLabels?.clear ?? DEFAULT_LABELS.clear,
      close: optLabels?.close ?? DEFAULT_LABELS.close,
      dialogTitle: optLabels?.dialogTitle ?? DEFAULT_LABELS.dialogTitle,
      months: optLabels?.months ?? DEFAULT_LABELS.months,
      weekdays: optLabels?.weekdays,
      invalidDate: optLabels?.invalidDate ?? DEFAULT_LABELS.invalidDate,
      outOfRange: optLabels?.outOfRange ?? DEFAULT_LABELS.outOfRange,
      liveRegion: optLabels?.liveRegion,
    };

    // Determine initial date & validity from input.value or options
    const initialRaw = this.input.value.trim();
    if (initialRaw) {
      const parsed = parseValue(initialRaw, this.valuePattern, this.engine, this.labels.months);
      if (parsed && !this.isOutOfRange(parsed)) {
        this.selectedDate = parsed;
        this.visibleDate = parsed;
      } else {
        this.setValidity(parsed ? this.labels.outOfRange : this.labels.invalidDate);
        this.visibleDate = this.options.initialDate ?? today(this.engine);
      }
    } else {
      this.selectedDate = this.options.selectedDate;
      this.visibleDate = this.selectedDate ?? this.options.initialDate ?? today(this.engine);
    }

    const prefix = this.options.idPrefix ?? "tp";
    const uniqueId = nextUniqueId(prefix);
    const dialogId = `${uniqueId}-dialog`;
    const titleId = `${uniqueId}-title`;
    const anchorName = `--tp-anchor-${uniqueId}`;

    // Anchor positioning on the input
    this.previousAnchorName = input.style.getPropertyValue("anchor-name");
    input.style.setProperty("anchor-name", anchorName);

    // Sibling trigger button
    const trigger = makeButton("tp-btn-trigger", undefined, this.labels.chooseDate);
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", dialogId);
    trigger.title = this.labels.chooseDate;
    trigger.innerHTML = `<span class="tp-icon-wrapper" aria-hidden="true">${CALENDAR_SVG_ICON}</span>`;

    // Native <dialog> element
    const dialog = el("dialog", "tp-dialog", {
      id: dialogId,
      "aria-labelledby": titleId,
      closedby: "any",
    });
    dialog.style.setProperty("position-anchor", anchorName);
    if (isRtl) {
      dialog.setAttribute("dir", "rtl");
    }

    // Dialog title (accessible label for aria-labelledby)
    const title = el("h2", "tp-dialog-title tp-visually-hidden", { id: titleId });
    title.textContent = this.labels.dialogTitle;

    // Header container
    const header = el("header", "tp-dialog-header");
    const nav = el("div", "tp-header-nav");
    const btnPrev = makeButton("tp-btn-prev", this.labels.prev, this.labels.previousMonth);
    const selectors = el("div", "tp-header-selectors");
    const selectMonth = el("select", "tp-select-month", { "aria-label": this.labels.monthSelect });
    const selectYear = el("select", "tp-select-year", { "aria-label": this.labels.yearSelect });
    selectors.append(selectMonth, selectYear);
    const btnNext = makeButton("tp-btn-next", this.labels.next, this.labels.nextMonth);
    nav.append(btnPrev, selectors, btnNext);

    // Polite live region announcing the visible month and year
    const liveRegion = el("div", "tp-live-region", {
      "aria-live": "polite",
      "aria-atomic": "true",
    });
    header.append(nav, liveRegion);

    // Grid container
    const gridContainer = el("div", "tp-grid-container");

    // Month grid with APG keyboard navigation
    this.grid = new MonthGrid({
      calendarEngine: this.engine,
      visibleDate: this.visibleDate,
      selectedDate: this.selectedDate,
      minDate: this.options.minDate,
      maxDate: this.options.maxDate,
      locale: this.options.locale,
      firstDayOfWeek: this.options.firstDayOfWeek,
      isRtl,
      labels: this.labels,
      labelledBy: titleId,
      onSelect: (date) => {
        this.selectDate(date);
      },
      onNavigate: (date) => {
        this.setVisibleDate(date, date.day);
      },
    });
    gridContainer.appendChild(this.grid.getElement());

    // Footer container: Today on inline-start, Clear + Close grouped on inline-end
    const footer = el("footer", "tp-dialog-footer");
    const btnToday = makeButton("tp-btn-today", this.labels.today);
    const footerActions = el("div", "tp-footer-actions");
    const btnClear = makeButton("tp-btn-clear", this.labels.clear);
    const btnClose = makeButton("tp-btn-close", this.labels.close);
    footerActions.append(btnClear, btnClose);
    footer.append(btnToday, footerActions);

    dialog.append(title, header, gridContainer, footer);

    this.elements = {
      trigger,
      dialog,
      title,
      header,
      btnPrev,
      btnNext,
      selectMonth,
      selectYear,
      liveRegion,
      gridContainer,
      grid: this.grid.getElement(),
      footer,
      btnToday,
      btnClear,
      btnClose,
    };

    // Insert trigger and dialog next to the input as siblings (not appended to <body>)
    input.after(trigger, dialog);

    // Initialize select options & live region
    this.populateYearOptions();
    this.updateVisibleDisplay();

    // Bind event listeners with AbortSignal for clean teardown
    this.bindEvents();
  }

  public getElements(): DialogElements {
    return this.elements;
  }

  public getGrid(): MonthGrid {
    return this.grid;
  }

  public getVisibleDate(): PlainDate {
    return this.visibleDate;
  }

  public getSelectedDate(): PlainDate | undefined {
    return this.selectedDate;
  }

  public setSelectedDate(date: PlainDate | undefined): void {
    this.selectedDate = date;
    this.grid.setSelectedDate(date);
  }

  public isOpen(): boolean {
    return this.elements.dialog.open;
  }

  public open(): void {
    if (this.destroyed || this.isOpen()) {
      return;
    }
    this.syncFromInputValue();
    this.elements.dialog.showModal();
    this.elements.trigger.setAttribute("aria-expanded", "true");
    this.grid.focusActiveDay();
    this.options.onOpen?.();
  }

  private syncFromInputValue(): void {
    const raw = this.input.value.trim();
    if (!raw) {
      if (this.selectedDate) {
        this.setSelectedDate(undefined);
      }
      return;
    }
    const parsed = parseValue(raw, this.valuePattern, this.engine, this.labels.months);
    if (!parsed || this.isOutOfRange(parsed)) {
      return;
    }
    this.selectedDate = parsed;
    this.visibleDate = parsed;
    this.grid.setSelectedDate(parsed);
    this.grid.setVisibleDate(parsed, parsed.day);
    this.updateVisibleDisplay();
  }

  public close(): void {
    if (this.destroyed || !this.isOpen()) {
      return;
    }
    this.elements.dialog.close();
    this.elements.trigger.setAttribute("aria-expanded", "false");
    this.elements.trigger.focus();
  }

  public setVisibleDate(date: PlainDate, focusDay?: number): void {
    if (this.destroyed) {
      return;
    }
    this.visibleDate = date;
    this.updateVisibleDisplay();
    this.grid.setVisibleDate(date, focusDay);
    if (this.isOpen() && focusDay !== undefined) {
      this.grid.focusActiveDay();
    }
    this.options.onMonthChange?.(date);
  }

  public getDate(): PlainDate | null {
    if (this.destroyed) {
      return null;
    }
    return this.selectedDate ?? null;
  }

  public setDate(date: PlainDate | null | undefined): void {
    if (this.destroyed) {
      return;
    }
    if (!date) {
      this.clear();
      return;
    }
    this.setVisibleDate(date, date.day);
    this.selectDate(date);
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.abortController.abort();

    if (this.isOpen()) {
      try {
        this.elements.dialog.close();
      } catch {
        // Suppress errors during destroy
      }
    }

    this.grid.destroy();
    this.elements.trigger.remove();
    this.elements.dialog.remove();

    if (this.hasValidationError) {
      this.setValidity("");
    }

    if (this.previousAnchorName) {
      this.input.style.setProperty("anchor-name", this.previousAnchorName);
    } else {
      this.input.style.removeProperty("anchor-name");
    }
  }

  public selectDate(date: PlainDate): void {
    if (this.destroyed || this.isOutOfRange(date)) {
      return;
    }

    this.selectedDate = date;
    this.grid.setSelectedDate(date);

    const formatted = formatValue(date, this.valuePattern, this.labels.months);
    this.input.value = formatted;
    this.setValidity("");
    this.emitValueEvents(date, formatted);

    this.options.onSelect?.(date);
    this.close();
  }

  public clear(): void {
    if (this.destroyed) {
      return;
    }
    this.selectedDate = undefined;
    this.grid.setSelectedDate(undefined);
    this.input.value = "";
    this.setValidity("");
    this.emitValueEvents(null, "");

    this.options.onClear?.();
  }

  public handleInputChange(): void {
    if (this.destroyed || this.isProgrammaticChange) {
      return;
    }
    const raw = this.input.value.trim();
    if (!raw) {
      this.selectedDate = undefined;
      this.grid.setSelectedDate(undefined);
      this.setValidity("");
      this.dispatchTaarikhChange(null, "");
      return;
    }

    const parsed = parseValue(raw, this.valuePattern, this.engine, this.labels.months);
    if (!parsed || this.isOutOfRange(parsed)) {
      this.setValidity(parsed ? this.labels.outOfRange : this.labels.invalidDate);
      return;
    }

    // Valid and within range
    this.setValidity("");
    this.setSelectedDate(parsed);
    this.setVisibleDate(parsed, parsed.day);
    this.dispatchTaarikhChange(parsed, this.input.value);
  }

  public [Symbol.dispose](): void {
    this.destroy();
  }

  private bindEvents(): void {
    const signal = this.abortController.signal;
    const on = <K extends keyof HTMLElementEventMap>(
      target: HTMLElement,
      event: K,
      handler: (e: HTMLElementEventMap[K]) => void,
    ): void => {
      target.addEventListener(event, handler, { signal });
    };
    const {
      trigger,
      dialog,
      btnPrev,
      btnNext,
      selectMonth,
      selectYear,
      btnToday,
      btnClear,
      btnClose,
    } = this.elements;

    // Trigger toggle
    on(trigger, "click", () => {
      if (this.isOpen()) {
        this.close();
      } else {
        this.open();
      }
    });

    // Backdrop click dismiss
    on(dialog, "click", (e: MouseEvent) => {
      if (e.target === dialog) {
        const rect = dialog.getBoundingClientRect();
        if (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        ) {
          this.close();
        }
      }
    });

    // Native Esc or dialog close
    on(dialog, "close", () => {
      if (!this.isOpen() && trigger.getAttribute("aria-expanded") === "true") {
        trigger.setAttribute("aria-expanded", "false");
        trigger.focus();
      }
      this.options.onClose?.();
    });

    // Input change event for typed input
    on(this.input, "change", () => {
      this.handleInputChange();
    });

    // Month select change
    on(selectMonth, "change", () => {
      const month = parseInt(selectMonth.value, 10);
      if (!Number.isNaN(month)) {
        const year = this.visibleDate.year;
        const day = Math.min(this.visibleDate.day, this.engine.daysInMonth(year, month));
        const target = this.clampDate({ year, month, day });
        this.setVisibleDate(target, target.day);
      }
    });

    // Year select change
    on(selectYear, "change", () => {
      const year = parseInt(selectYear.value, 10);
      if (!Number.isNaN(year)) {
        const { minDate, maxDate } = this.options;
        const minMonth = minDate?.year === year ? minDate.month : 1;
        const maxMonth = maxDate?.year === year ? maxDate.month : this.engine.monthsInYear(year);
        const month = Math.max(minMonth, Math.min(this.visibleDate.month, maxMonth));
        const day = Math.min(this.visibleDate.day, this.engine.daysInMonth(year, month));
        const target = this.clampDate({ year, month, day });
        this.setVisibleDate(target, target.day);
      }
    });

    // Previous and next month buttons
    on(btnPrev, "click", () => {
      this.navigateByMonth(-1);
    });
    on(btnNext, "click", () => {
      this.navigateByMonth(1);
    });

    // Today, Clear, and Close buttons
    on(btnToday, "click", () => {
      const todayDate = today(this.engine);
      this.setVisibleDate(todayDate, todayDate.day);
      this.selectDate(todayDate);
      this.options.onToday?.(todayDate);
    });
    on(btnClear, "click", () => {
      this.clear();
    });
    on(btnClose!, "click", () => {
      this.close();
    });
  }

  private isOutOfRange(date: PlainDate): boolean {
    const { minDate, maxDate } = this.options;
    return Boolean((minDate && isBefore(date, minDate)) || (maxDate && isAfter(date, maxDate)));
  }

  private dispatchTaarikhChange(date: PlainDate | null, value: string): void {
    this.input.dispatchEvent(
      new CustomEvent("taarikh:change", { bubbles: true, detail: { date, value } }),
    );
  }

  private emitValueEvents(date: PlainDate | null, value: string): void {
    this.isProgrammaticChange = true;
    try {
      this.input.dispatchEvent(new Event("input", { bubbles: true }));
      this.input.dispatchEvent(new Event("change", { bubbles: true }));
      this.dispatchTaarikhChange(date, value);
    } finally {
      this.isProgrammaticChange = false;
    }
  }

  private setDisabled(btn: HTMLButtonElement, disabled: boolean): void {
    btn.disabled = disabled;
    if (disabled) {
      btn.setAttribute("aria-disabled", "true");
    } else {
      btn.removeAttribute("aria-disabled");
    }
  }

  private setValidity(message: string): void {
    this.hasValidationError = Boolean(message);
    this.input.setCustomValidity(message);
    if (message) {
      this.input.setAttribute("aria-invalid", "true");
    } else {
      this.input.removeAttribute("aria-invalid");
    }
  }

  private clampDate(date: PlainDate): PlainDate {
    if (this.options.minDate && isBefore(date, this.options.minDate)) {
      return this.options.minDate;
    }
    if (this.options.maxDate && isAfter(date, this.options.maxDate)) {
      return this.options.maxDate;
    }
    return date;
  }

  private navigateByMonth(delta: number): void {
    if (this.destroyed) {
      return;
    }
    const next = this.clampDate(addMonths(this.visibleDate, delta, this.engine));
    const isBoundedMonth =
      (this.options.minDate !== undefined &&
        next.year === this.options.minDate.year &&
        next.month === this.options.minDate.month) ||
      (this.options.maxDate !== undefined &&
        next.year === this.options.maxDate.year &&
        next.month === this.options.maxDate.month);
    this.visibleDate = next;
    this.updateVisibleDisplay();
    this.grid.setVisibleDate(next, isBoundedMonth ? next.day : undefined);
    this.options.onMonthChange?.(next);
  }

  private populateYearOptions(): void {
    const { selectYear } = this.elements;
    selectYear.innerHTML = "";

    let minYear = this.options.minDate?.year ?? Math.min(this.visibleDate.year - 50, 1300);
    let maxYear = this.options.maxDate?.year ?? Math.max(this.visibleDate.year + 50, 1500);

    if (this.visibleDate.year < minYear) {
      minYear = this.options.minDate ? this.options.minDate.year : this.visibleDate.year;
    }
    if (this.visibleDate.year > maxYear) {
      maxYear = this.options.maxDate ? this.options.maxDate.year : this.visibleDate.year;
    }

    for (let y = minYear; y <= maxYear; y += 1) {
      const opt = document.createElement("option");
      opt.value = String(y);
      opt.textContent = formatYear(y, this.options.locale);
      selectYear.appendChild(opt);
    }
  }

  private updateVisibleDisplay(): void {
    const { selectMonth, selectYear, liveRegion, btnPrev, btnNext } = this.elements;
    const year = this.visibleDate.year;
    const month = this.visibleDate.month;

    // Check if selectYear has an option for year; if not, regenerate options
    if (!selectYear.querySelector(`option[value="${year}"]`)) {
      this.populateYearOptions();
    }

    // Update month select options bounded by minDate/maxDate for current year
    const monthsCount = this.engine.monthsInYear(year);
    let minMonth = 1;
    let maxMonth = monthsCount;
    if (this.options.minDate && year === this.options.minDate.year) {
      minMonth = this.options.minDate.month;
    }
    if (this.options.maxDate && year === this.options.maxDate.year) {
      maxMonth = this.options.maxDate.month;
    }

    selectMonth.innerHTML = "";
    for (let m = minMonth; m <= maxMonth; m += 1) {
      const opt = document.createElement("option");
      opt.value = String(m);
      opt.textContent = this.getMonthName(m);
      selectMonth.appendChild(opt);
    }
    selectMonth.value = String(month);
    selectYear.value = String(year);

    // Announce visible month & year via polite live region
    const monthName = this.getMonthName(month);
    const yearDisplay = formatYear(year, this.options.locale);

    if (typeof this.labels.liveRegion === "function") {
      liveRegion.textContent = this.labels.liveRegion(monthName, yearDisplay);
    } else if (typeof this.labels.liveRegion === "string") {
      liveRegion.textContent = this.labels.liveRegion
        .replace("{month}", monthName)
        .replace("{year}", yearDisplay);
    } else {
      liveRegion.textContent = formatMonthHeading(this.visibleDate, this.engine, {
        locale: this.options.locale,
        labels: this.labels.months,
      });
    }

    // Update bounded navigation and Today buttons
    const { minDate, maxDate } = this.options;
    this.setDisabled(
      btnPrev,
      Boolean(
        minDate && (year < minDate.year || (year === minDate.year && month <= minDate.month)),
      ),
    );
    this.setDisabled(
      btnNext,
      Boolean(
        maxDate && (year > maxDate.year || (year === maxDate.year && month >= maxDate.month)),
      ),
    );
    this.setDisabled(this.elements.btnToday, this.isOutOfRange(today(this.engine)));
  }

  private getMonthName(monthNumber: number): string {
    const name = getMonthName(monthNumber, "long", this.labels.months);
    return name || `Month ${monthNumber}`;
  }
}
