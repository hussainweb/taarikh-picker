import { DEFAULT_MONTH_LABELS, DEFAULT_MONTH_LABELS as DEFAULT_MONTH_LABELS$1, FATIMID_MONTH_NAMES, FATIMID_MONTH_NAMES_SHORT, FatimidAstronomicalCalendar, addDays, addDays as addDays$1, addMonths, addMonths as addMonths$1, addYears, addYears as addYears$1, clearFormatterCache, compareDates, compareDates as compareDates$1, fatimidAstronomicalCalendar, fatimidAstronomicalCalendar as fatimidAstronomicalCalendar$1, formatDayAriaLabel, formatDayAriaLabel as formatDayAriaLabel$1, formatDisplay, formatMonthHeading, formatMonthHeading as formatMonthHeading$1, formatValue, formatValue as formatValue$1, formatYear, formatYear as formatYear$1, getDateTimeFormatter, getMonthName, getMonthName as getMonthName$1, getNumberFormatter, getWeekdayNames, getWeekdayNames as getWeekdayNames$1, gregorianToJulianDay, inferDateOrder, isAfter, isAfter as isAfter$1, isArabicScriptLocale, isBefore, isBefore as isBefore$1, isSameDay, isSameDay as isSameDay$1, parseValue, parseValue as parseValue$1, today, today as today$1, weekday, weekday as weekday$1, weekdayFromJdn } from "@taarikh/core";
//#region src/ui/dom.ts
let idCounter = 0;
/**
* Generate a sequential unique identifier.
*/
function nextUniqueId(prefix = "tp") {
	idCounter += 1;
	return `${prefix}-${idCounter}`;
}
/**
* Default resolved labels for the datepicker UI.
*/
const DEFAULT_LABELS = {
	chooseDate: "Choose date",
	previousMonth: "Previous month",
	prev: "‹",
	nextMonth: "Next month",
	next: "›",
	monthSelect: "Select month",
	yearSelect: "Select year",
	today: "Today",
	clear: "Clear",
	close: "Close",
	dialogTitle: "Choose date",
	months: DEFAULT_MONTH_LABELS$1,
	invalidDate: "Please enter a valid date",
	outOfRange: "Date is out of range"
};
/**
* Inline SVG calendar icon for the trigger button.
*/
const CALENDAR_SVG_ICON = "<svg class=\"tp-icon-calendar\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"18\" rx=\"2\" ry=\"2\"></rect><line x1=\"16\" y1=\"2\" x2=\"16\" y2=\"6\"></line><line x1=\"8\" y1=\"2\" x2=\"8\" y2=\"6\"></line><line x1=\"3\" y1=\"10\" x2=\"21\" y2=\"10\"></line></svg>";
//#endregion
//#region src/ui/grid.ts
/**
* Accessible month grid implementing the WAI-ARIA APG Date Picker Dialog grid pattern.
*
* Provides:
* - <table role="grid"> with 7 column headers (short weekday, full name in abbr).
* - Roving tabindex: exactly one focusable day button (tabindex="0"); all others tabindex="-1".
* - Full APG keyboard navigation:
*   - ArrowLeft / ArrowRight: previous / next day (mirrored in RTL).
*   - ArrowUp / ArrowDown: previous / next week (-7 / +7 days).
*   - Home / End: start / end of current week.
*   - PageUp / PageDown: previous / next month.
*   - Shift+PageUp / Shift+PageDown: previous / next year.
*   - Enter / Space: select focused date and trigger onSelect.
* - ARIA states:
*   - aria-selected="true" on selected date, "false" on others.
*   - aria-current="date" on today.
*   - aria-disabled="true" on dates outside minDate / maxDate.
* - Each day button's accessible name is the full date via formatDayAriaLabel.
*/
var MonthGrid = class {
	options;
	engine;
	table;
	thead;
	tbody;
	abortController = new AbortController();
	dayButtons = /* @__PURE__ */ new Map();
	visibleDate;
	selectedDate;
	focusedDate;
	minDate;
	maxDate;
	firstDayOfWeek;
	isRtl;
	constructor(options) {
		this.options = options;
		this.engine = options.calendarEngine;
		this.visibleDate = options.visibleDate;
		this.selectedDate = options.selectedDate;
		this.minDate = options.minDate;
		this.maxDate = options.maxDate;
		this.firstDayOfWeek = (options.firstDayOfWeek ?? 0) % 7;
		this.isRtl = Boolean(options.isRtl);
		this.focusedDate = this.computeInitialFocusedDate(this.visibleDate);
		this.table = document.createElement("table");
		this.table.className = "tp-grid-table";
		this.table.setAttribute("role", "grid");
		if (options.labelledBy) this.table.setAttribute("aria-labelledby", options.labelledBy);
		this.thead = document.createElement("thead");
		this.thead.className = "tp-grid-head";
		this.table.appendChild(this.thead);
		this.tbody = document.createElement("tbody");
		this.tbody.className = "tp-grid-body";
		this.tbody.setAttribute("role", "rowgroup");
		this.table.appendChild(this.tbody);
		this.renderHeaders();
		this.renderBody();
		this.bindEvents();
	}
	getElement() {
		return this.table;
	}
	getVisibleDate() {
		return this.visibleDate;
	}
	getFocusedDate() {
		return this.focusedDate;
	}
	getSelectedDate() {
		return this.selectedDate;
	}
	setSelectedDate(date) {
		this.selectedDate = date;
		this.updateSelectedState();
	}
	setMinDate(minDate) {
		this.minDate = minDate;
		this.renderBody();
	}
	setMaxDate(maxDate) {
		this.maxDate = maxDate;
		this.renderBody();
	}
	setVisibleDate(date, focusDay) {
		this.visibleDate = date;
		const daysInMonth = this.engine.daysInMonth(date.year, date.month);
		const day = focusDay !== void 0 ? Math.max(1, Math.min(focusDay, daysInMonth)) : void 0;
		if (day !== void 0) this.focusedDate = {
			year: date.year,
			month: date.month,
			day
		};
		else this.focusedDate = this.computeInitialFocusedDate(date);
		this.renderBody();
	}
	focusActiveDay() {
		const btn = this.dayButtons.get(this.focusedDate.day);
		if (btn) btn.focus();
	}
	isDateDisabled(date) {
		if (this.minDate && compareDates$1(date, this.minDate) < 0) return true;
		if (this.maxDate && compareDates$1(date, this.maxDate) > 0) return true;
		return false;
	}
	destroy() {
		this.abortController.abort();
		this.dayButtons.clear();
		this.table.remove();
	}
	computeInitialFocusedDate(monthDate) {
		const daysInMonth = this.engine.daysInMonth(monthDate.year, monthDate.month);
		if (this.selectedDate && this.selectedDate.year === monthDate.year && this.selectedDate.month === monthDate.month) {
			const day = Math.max(1, Math.min(this.selectedDate.day, daysInMonth));
			return {
				year: monthDate.year,
				month: monthDate.month,
				day
			};
		}
		const todayDate = today$1(this.engine);
		if (todayDate.year === monthDate.year && todayDate.month === monthDate.month) {
			const day = Math.max(1, Math.min(todayDate.day, daysInMonth));
			return {
				year: monthDate.year,
				month: monthDate.month,
				day
			};
		}
		const day = Math.max(1, Math.min(monthDate.day || 1, daysInMonth));
		return {
			year: monthDate.year,
			month: monthDate.month,
			day
		};
	}
	renderHeaders() {
		this.thead.replaceChildren();
		const row = document.createElement("tr");
		row.className = "tp-grid-head-row";
		row.setAttribute("role", "row");
		const shortNames = getWeekdayNames$1(this.options.locale, "short", this.firstDayOfWeek, this.options.labels?.weekdays);
		const longNames = getWeekdayNames$1(this.options.locale, "long", this.firstDayOfWeek, this.options.labels?.weekdays);
		for (let i = 0; i < 7; i++) {
			const th = document.createElement("th");
			th.className = "tp-grid-head-cell";
			th.setAttribute("role", "columnheader");
			th.setAttribute("scope", "col");
			th.setAttribute("abbr", longNames[i] ?? shortNames[i] ?? "");
			const span = document.createElement("span");
			span.textContent = shortNames[i] ?? "";
			th.appendChild(span);
			row.appendChild(th);
		}
		this.thead.appendChild(row);
	}
	renderBody() {
		this.tbody.replaceChildren();
		this.dayButtons.clear();
		const year = this.visibleDate.year;
		const month = this.visibleDate.month;
		const daysInMonth = this.engine.daysInMonth(year, month);
		const todayDate = today$1(this.engine);
		const leadingEmptyCells = ((weekday$1({
			year,
			month,
			day: 1
		}, this.engine) - this.firstDayOfWeek) % 7 + 7) % 7;
		let currentRow = document.createElement("tr");
		currentRow.className = "tp-grid-row";
		currentRow.setAttribute("role", "row");
		for (let i = 0; i < leadingEmptyCells; i++) {
			const td = document.createElement("td");
			td.className = "tp-grid-cell tp-grid-cell-empty";
			td.setAttribute("role", "gridcell");
			currentRow.appendChild(td);
		}
		let colCount = leadingEmptyCells;
		for (let day = 1; day <= daysInMonth; day++) {
			if (colCount === 7) {
				this.tbody.appendChild(currentRow);
				currentRow = document.createElement("tr");
				currentRow.className = "tp-grid-row";
				currentRow.setAttribute("role", "row");
				colCount = 0;
			}
			const date = {
				year,
				month,
				day
			};
			const td = document.createElement("td");
			td.className = "tp-grid-cell";
			td.setAttribute("role", "gridcell");
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "tp-day-btn";
			btn.textContent = String(day);
			btn.dataset.date = formatValue$1(date);
			const ariaLabel = formatDayAriaLabel$1(date, this.engine, this.options.locale, this.options.labels?.months, this.options.labels?.weekdays);
			btn.setAttribute("aria-label", ariaLabel);
			const isSelected = this.selectedDate !== void 0 && isSameDay$1(date, this.selectedDate);
			td.setAttribute("aria-selected", isSelected ? "true" : "false");
			btn.dataset.selected = isSelected ? "true" : "false";
			if (isSameDay$1(date, todayDate)) btn.setAttribute("aria-current", "date");
			if (this.isDateDisabled(date)) {
				btn.setAttribute("aria-disabled", "true");
				btn.classList.add("tp-day-disabled");
			}
			if (day === this.focusedDate.day) btn.tabIndex = 0;
			else btn.tabIndex = -1;
			this.dayButtons.set(day, btn);
			td.appendChild(btn);
			currentRow.appendChild(td);
			colCount++;
		}
		if (colCount > 0) {
			while (colCount < 7) {
				const td = document.createElement("td");
				td.className = "tp-grid-cell tp-grid-cell-empty";
				td.setAttribute("role", "gridcell");
				currentRow.appendChild(td);
				colCount++;
			}
			this.tbody.appendChild(currentRow);
		}
	}
	updateSelectedState() {
		for (const [day, btn] of this.dayButtons.entries()) {
			const date = {
				year: this.visibleDate.year,
				month: this.visibleDate.month,
				day
			};
			const isSelected = this.selectedDate !== void 0 && isSameDay$1(date, this.selectedDate);
			btn.dataset.selected = isSelected ? "true" : "false";
			const cell = btn.parentElement;
			if (cell) cell.setAttribute("aria-selected", isSelected ? "true" : "false");
		}
	}
	updateFocusedDay(newDay) {
		const daysInMonth = this.engine.daysInMonth(this.visibleDate.year, this.visibleDate.month);
		const clampedDay = Math.max(1, Math.min(newDay, daysInMonth));
		const oldBtn = this.dayButtons.get(this.focusedDate.day);
		if (oldBtn) oldBtn.tabIndex = -1;
		this.focusedDate = {
			year: this.visibleDate.year,
			month: this.visibleDate.month,
			day: clampedDay
		};
		const newBtn = this.dayButtons.get(clampedDay);
		if (newBtn) {
			newBtn.tabIndex = 0;
			newBtn.focus();
		}
	}
	clampDate(date) {
		if (this.minDate && compareDates$1(date, this.minDate) < 0) return this.minDate;
		if (this.maxDate && compareDates$1(date, this.maxDate) > 0) return this.maxDate;
		return date;
	}
	selectDate(date) {
		if (this.isDateDisabled(date)) return;
		this.selectedDate = date;
		this.updateSelectedState();
		this.options.onSelect?.(date);
	}
	bindEvents() {
		const signal = this.abortController.signal;
		this.tbody.addEventListener("click", (e) => {
			const btn = e.target?.closest(".tp-day-btn");
			if (!btn) return;
			const dateStr = btn.dataset.date;
			if (!dateStr) return;
			const date = parseValue$1(dateStr, "YYYY-MM-DD", this.engine);
			if (!date) return;
			this.updateFocusedDay(date.day);
			this.selectDate(date);
		}, { signal });
		this.table.addEventListener("keydown", (e) => {
			let handled = false;
			let targetDate = null;
			switch (e.key) {
				case "ArrowLeft": {
					const delta = this.isRtl ? 1 : -1;
					targetDate = addDays$1(this.focusedDate, delta, this.engine);
					handled = true;
					break;
				}
				case "ArrowRight": {
					const delta = this.isRtl ? -1 : 1;
					targetDate = addDays$1(this.focusedDate, delta, this.engine);
					handled = true;
					break;
				}
				case "ArrowUp":
					targetDate = addDays$1(this.focusedDate, -7, this.engine);
					handled = true;
					break;
				case "ArrowDown":
					targetDate = addDays$1(this.focusedDate, 7, this.engine);
					handled = true;
					break;
				case "Home": {
					const col = (weekday$1(this.focusedDate, this.engine) - this.firstDayOfWeek + 7) % 7;
					targetDate = addDays$1(this.focusedDate, -col, this.engine);
					handled = true;
					break;
				}
				case "End": {
					const col = (weekday$1(this.focusedDate, this.engine) - this.firstDayOfWeek + 7) % 7;
					targetDate = addDays$1(this.focusedDate, 6 - col, this.engine);
					handled = true;
					break;
				}
				case "PageUp":
					if (e.shiftKey) targetDate = addYears$1(this.focusedDate, -1, this.engine);
					else targetDate = addMonths$1(this.focusedDate, -1, this.engine);
					handled = true;
					break;
				case "PageDown":
					if (e.shiftKey) targetDate = addYears$1(this.focusedDate, 1, this.engine);
					else targetDate = addMonths$1(this.focusedDate, 1, this.engine);
					handled = true;
					break;
				case "Enter":
				case " ":
					handled = true;
					this.selectDate(this.focusedDate);
			}
			if (handled) e.preventDefault();
			if (targetDate) {
				targetDate = this.clampDate(targetDate);
				if (targetDate.year === this.visibleDate.year && targetDate.month === this.visibleDate.month) this.updateFocusedDay(targetDate.day);
				else {
					this.focusedDate = targetDate;
					this.options.onNavigate?.(targetDate);
				}
			}
		}, { signal });
	}
};
//#endregion
//#region src/ui/dialog.ts
function el(tag, className, attrs) {
	const node = document.createElement(tag);
	node.className = className;
	for (const k in attrs) node.setAttribute(k, attrs[k]);
	return node;
}
function makeButton(className, text, ariaLabel) {
	const btn = el("button", className, ariaLabel ? { "aria-label": ariaLabel } : void 0);
	btn.type = "button";
	if (text) btn.textContent = text;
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
var DialogShell = class {
	input;
	options;
	engine;
	labels;
	abortController = new AbortController();
	elements;
	grid;
	valuePattern;
	visibleDate;
	selectedDate;
	destroyed = false;
	previousAnchorName = "";
	isProgrammaticChange = false;
	hasValidationError = false;
	constructor(input, options) {
		this.input = input;
		this.options = options ?? {};
		this.engine = this.options.calendarEngine ?? fatimidAstronomicalCalendar$1;
		this.valuePattern = this.options.valuePattern ?? "YYYY-MM-DD";
		const isRtl = this.options.isRtl ?? this.options.dir === "rtl";
		const optLabels = this.options.labels;
		this.labels = {
			chooseDate: optLabels?.chooseDate ?? optLabels?.trigger ?? optLabels?.open ?? DEFAULT_LABELS.chooseDate,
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
			liveRegion: optLabels?.liveRegion
		};
		const initialRaw = this.input.value.trim();
		if (initialRaw) {
			const parsed = parseValue$1(initialRaw, this.valuePattern, this.engine, this.labels.months);
			if (parsed && !this.isOutOfRange(parsed)) {
				this.selectedDate = parsed;
				this.visibleDate = parsed;
			} else {
				this.setValidity(parsed ? this.labels.outOfRange : this.labels.invalidDate);
				this.visibleDate = this.options.initialDate ?? today$1(this.engine);
			}
		} else {
			this.selectedDate = this.options.selectedDate;
			this.visibleDate = this.selectedDate ?? this.options.initialDate ?? today$1(this.engine);
		}
		const uniqueId = nextUniqueId(this.options.idPrefix ?? "tp");
		const dialogId = `${uniqueId}-dialog`;
		const titleId = `${uniqueId}-title`;
		const anchorName = `--tp-anchor-${uniqueId}`;
		this.previousAnchorName = input.style.getPropertyValue("anchor-name");
		input.style.setProperty("anchor-name", anchorName);
		const trigger = makeButton("tp-btn-trigger", void 0, this.labels.chooseDate);
		trigger.setAttribute("aria-haspopup", "dialog");
		trigger.setAttribute("aria-expanded", "false");
		trigger.setAttribute("aria-controls", dialogId);
		trigger.title = this.labels.chooseDate;
		trigger.innerHTML = `<span class="tp-icon-wrapper" aria-hidden="true">${CALENDAR_SVG_ICON}</span>`;
		const dialog = el("dialog", "tp-dialog", {
			id: dialogId,
			"aria-labelledby": titleId,
			closedby: "any"
		});
		dialog.style.setProperty("position-anchor", anchorName);
		if (isRtl) dialog.setAttribute("dir", "rtl");
		const title = el("h2", "tp-dialog-title tp-visually-hidden", { id: titleId });
		title.textContent = this.labels.dialogTitle;
		const header = el("header", "tp-dialog-header");
		const nav = el("div", "tp-header-nav");
		const btnPrev = makeButton("tp-btn-prev", this.labels.prev, this.labels.previousMonth);
		const selectors = el("div", "tp-header-selectors");
		const selectMonth = el("select", "tp-select-month", { "aria-label": this.labels.monthSelect });
		const selectYear = el("select", "tp-select-year", { "aria-label": this.labels.yearSelect });
		selectors.append(selectMonth, selectYear);
		const btnNext = makeButton("tp-btn-next", this.labels.next, this.labels.nextMonth);
		nav.append(btnPrev, selectors, btnNext);
		const liveRegion = el("div", "tp-live-region", {
			"aria-live": "polite",
			"aria-atomic": "true"
		});
		header.append(nav, liveRegion);
		const gridContainer = el("div", "tp-grid-container");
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
			}
		});
		gridContainer.appendChild(this.grid.getElement());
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
			btnClose
		};
		input.after(trigger, dialog);
		this.populateYearOptions();
		this.updateVisibleDisplay();
		this.bindEvents();
	}
	getElements() {
		return this.elements;
	}
	getGrid() {
		return this.grid;
	}
	getVisibleDate() {
		return this.visibleDate;
	}
	getSelectedDate() {
		return this.selectedDate;
	}
	setSelectedDate(date) {
		this.selectedDate = date;
		this.grid.setSelectedDate(date);
	}
	isOpen() {
		return this.elements.dialog.open;
	}
	open() {
		if (this.destroyed || this.isOpen()) return;
		this.syncFromInputValue();
		this.elements.dialog.showModal();
		this.elements.trigger.setAttribute("aria-expanded", "true");
		this.grid.focusActiveDay();
		this.options.onOpen?.();
	}
	syncFromInputValue() {
		const raw = this.input.value.trim();
		if (!raw) {
			if (this.selectedDate) this.setSelectedDate(void 0);
			return;
		}
		const parsed = parseValue$1(raw, this.valuePattern, this.engine, this.labels.months);
		if (!parsed || this.isOutOfRange(parsed)) return;
		this.selectedDate = parsed;
		this.visibleDate = parsed;
		this.grid.setSelectedDate(parsed);
		this.grid.setVisibleDate(parsed, parsed.day);
		this.updateVisibleDisplay();
	}
	close() {
		if (this.destroyed || !this.isOpen()) return;
		this.elements.dialog.close();
		this.elements.trigger.setAttribute("aria-expanded", "false");
		this.elements.trigger.focus();
	}
	setVisibleDate(date, focusDay) {
		if (this.destroyed) return;
		this.visibleDate = date;
		this.updateVisibleDisplay();
		this.grid.setVisibleDate(date, focusDay);
		if (this.isOpen() && focusDay !== void 0) this.grid.focusActiveDay();
		this.options.onMonthChange?.(date);
	}
	getDate() {
		if (this.destroyed) return null;
		return this.selectedDate ?? null;
	}
	setDate(date) {
		if (this.destroyed) return;
		if (!date) {
			this.clear();
			return;
		}
		this.setVisibleDate(date, date.day);
		this.selectDate(date);
	}
	destroy() {
		if (this.destroyed) return;
		this.destroyed = true;
		this.abortController.abort();
		if (this.isOpen()) try {
			this.elements.dialog.close();
		} catch {}
		this.grid.destroy();
		this.elements.trigger.remove();
		this.elements.dialog.remove();
		if (this.hasValidationError) this.setValidity("");
		if (this.previousAnchorName) this.input.style.setProperty("anchor-name", this.previousAnchorName);
		else this.input.style.removeProperty("anchor-name");
	}
	selectDate(date) {
		if (this.destroyed || this.isOutOfRange(date)) return;
		this.selectedDate = date;
		this.grid.setSelectedDate(date);
		const formatted = formatValue$1(date, this.valuePattern, this.labels.months);
		this.input.value = formatted;
		this.setValidity("");
		this.emitValueEvents(date, formatted);
		this.options.onSelect?.(date);
		this.close();
	}
	clear() {
		if (this.destroyed) return;
		this.selectedDate = void 0;
		this.grid.setSelectedDate(void 0);
		this.input.value = "";
		this.setValidity("");
		this.emitValueEvents(null, "");
		this.options.onClear?.();
	}
	handleInputChange() {
		if (this.destroyed || this.isProgrammaticChange) return;
		const raw = this.input.value.trim();
		if (!raw) {
			this.selectedDate = void 0;
			this.grid.setSelectedDate(void 0);
			this.setValidity("");
			this.dispatchTaarikhChange(null, "");
			return;
		}
		const parsed = parseValue$1(raw, this.valuePattern, this.engine, this.labels.months);
		if (!parsed || this.isOutOfRange(parsed)) {
			this.setValidity(parsed ? this.labels.outOfRange : this.labels.invalidDate);
			return;
		}
		this.setValidity("");
		this.setSelectedDate(parsed);
		this.setVisibleDate(parsed, parsed.day);
		this.dispatchTaarikhChange(parsed, this.input.value);
	}
	[Symbol.dispose]() {
		this.destroy();
	}
	bindEvents() {
		const signal = this.abortController.signal;
		const on = (target, event, handler) => {
			target.addEventListener(event, handler, { signal });
		};
		const { trigger, dialog, btnPrev, btnNext, selectMonth, selectYear, btnToday, btnClear, btnClose } = this.elements;
		on(trigger, "click", () => {
			if (this.isOpen()) this.close();
			else this.open();
		});
		on(dialog, "click", (e) => {
			if (e.target === dialog) {
				const rect = dialog.getBoundingClientRect();
				if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) this.close();
			}
		});
		on(dialog, "close", () => {
			if (!this.isOpen() && trigger.getAttribute("aria-expanded") === "true") {
				trigger.setAttribute("aria-expanded", "false");
				trigger.focus();
			}
			this.options.onClose?.();
		});
		on(this.input, "change", () => {
			this.handleInputChange();
		});
		on(selectMonth, "change", () => {
			const month = parseInt(selectMonth.value, 10);
			if (!Number.isNaN(month)) {
				const year = this.visibleDate.year;
				const day = Math.min(this.visibleDate.day, this.engine.daysInMonth(year, month));
				const target = this.clampDate({
					year,
					month,
					day
				});
				this.setVisibleDate(target, target.day);
			}
		});
		on(selectYear, "change", () => {
			const year = parseInt(selectYear.value, 10);
			if (!Number.isNaN(year)) {
				const { minDate, maxDate } = this.options;
				const minMonth = minDate?.year === year ? minDate.month : 1;
				const maxMonth = maxDate?.year === year ? maxDate.month : this.engine.monthsInYear(year);
				const month = Math.max(minMonth, Math.min(this.visibleDate.month, maxMonth));
				const day = Math.min(this.visibleDate.day, this.engine.daysInMonth(year, month));
				const target = this.clampDate({
					year,
					month,
					day
				});
				this.setVisibleDate(target, target.day);
			}
		});
		on(btnPrev, "click", () => {
			this.navigateByMonth(-1);
		});
		on(btnNext, "click", () => {
			this.navigateByMonth(1);
		});
		on(btnToday, "click", () => {
			const todayDate = today$1(this.engine);
			this.setVisibleDate(todayDate, todayDate.day);
			this.selectDate(todayDate);
			this.options.onToday?.(todayDate);
		});
		on(btnClear, "click", () => {
			this.clear();
		});
		on(btnClose, "click", () => {
			this.close();
		});
	}
	isOutOfRange(date) {
		const { minDate, maxDate } = this.options;
		return Boolean(minDate && isBefore$1(date, minDate) || maxDate && isAfter$1(date, maxDate));
	}
	dispatchTaarikhChange(date, value) {
		this.input.dispatchEvent(new CustomEvent("taarikh:change", {
			bubbles: true,
			detail: {
				date,
				value
			}
		}));
	}
	emitValueEvents(date, value) {
		this.isProgrammaticChange = true;
		try {
			this.input.dispatchEvent(new Event("input", { bubbles: true }));
			this.input.dispatchEvent(new Event("change", { bubbles: true }));
			this.dispatchTaarikhChange(date, value);
		} finally {
			this.isProgrammaticChange = false;
		}
	}
	setDisabled(btn, disabled) {
		btn.disabled = disabled;
		if (disabled) btn.setAttribute("aria-disabled", "true");
		else btn.removeAttribute("aria-disabled");
	}
	setValidity(message) {
		this.hasValidationError = Boolean(message);
		this.input.setCustomValidity(message);
		if (message) this.input.setAttribute("aria-invalid", "true");
		else this.input.removeAttribute("aria-invalid");
	}
	clampDate(date) {
		if (this.options.minDate && isBefore$1(date, this.options.minDate)) return this.options.minDate;
		if (this.options.maxDate && isAfter$1(date, this.options.maxDate)) return this.options.maxDate;
		return date;
	}
	navigateByMonth(delta) {
		if (this.destroyed) return;
		const next = this.clampDate(addMonths$1(this.visibleDate, delta, this.engine));
		const isBoundedMonth = this.options.minDate !== void 0 && next.year === this.options.minDate.year && next.month === this.options.minDate.month || this.options.maxDate !== void 0 && next.year === this.options.maxDate.year && next.month === this.options.maxDate.month;
		this.visibleDate = next;
		this.updateVisibleDisplay();
		this.grid.setVisibleDate(next, isBoundedMonth ? next.day : void 0);
		this.options.onMonthChange?.(next);
	}
	populateYearOptions() {
		const { selectYear } = this.elements;
		selectYear.innerHTML = "";
		let minYear = this.options.minDate?.year ?? Math.min(this.visibleDate.year - 50, 1300);
		let maxYear = this.options.maxDate?.year ?? Math.max(this.visibleDate.year + 50, 1500);
		if (this.visibleDate.year < minYear) minYear = this.options.minDate ? this.options.minDate.year : this.visibleDate.year;
		if (this.visibleDate.year > maxYear) maxYear = this.options.maxDate ? this.options.maxDate.year : this.visibleDate.year;
		for (let y = minYear; y <= maxYear; y += 1) {
			const opt = document.createElement("option");
			opt.value = String(y);
			opt.textContent = formatYear$1(y, this.options.locale);
			selectYear.appendChild(opt);
		}
	}
	updateVisibleDisplay() {
		const { selectMonth, selectYear, liveRegion, btnPrev, btnNext } = this.elements;
		const year = this.visibleDate.year;
		const month = this.visibleDate.month;
		if (!selectYear.querySelector(`option[value="${year}"]`)) this.populateYearOptions();
		const monthsCount = this.engine.monthsInYear(year);
		let minMonth = 1;
		let maxMonth = monthsCount;
		if (this.options.minDate && year === this.options.minDate.year) minMonth = this.options.minDate.month;
		if (this.options.maxDate && year === this.options.maxDate.year) maxMonth = this.options.maxDate.month;
		selectMonth.innerHTML = "";
		for (let m = minMonth; m <= maxMonth; m += 1) {
			const opt = document.createElement("option");
			opt.value = String(m);
			opt.textContent = this.getMonthName(m);
			selectMonth.appendChild(opt);
		}
		selectMonth.value = String(month);
		selectYear.value = String(year);
		const monthName = this.getMonthName(month);
		const yearDisplay = formatYear$1(year, this.options.locale);
		if (typeof this.labels.liveRegion === "function") liveRegion.textContent = this.labels.liveRegion(monthName, yearDisplay);
		else if (typeof this.labels.liveRegion === "string") liveRegion.textContent = this.labels.liveRegion.replace("{month}", monthName).replace("{year}", yearDisplay);
		else liveRegion.textContent = formatMonthHeading$1(this.visibleDate, this.engine, {
			locale: this.options.locale,
			labels: this.labels.months
		});
		const { minDate, maxDate } = this.options;
		this.setDisabled(btnPrev, Boolean(minDate && (year < minDate.year || year === minDate.year && month <= minDate.month)));
		this.setDisabled(btnNext, Boolean(maxDate && (year > maxDate.year || year === maxDate.year && month >= maxDate.month)));
		this.setDisabled(this.elements.btnToday, this.isOutOfRange(today$1(this.engine)));
	}
	getMonthName(monthNumber) {
		return getMonthName$1(monthNumber, "long", this.labels.months) || `Month ${monthNumber}`;
	}
};
//#endregion
//#region src/index.ts
/**
* Determine the default first day of the week (0 = Sunday .. 6 = Saturday)
* using Intl.Locale getWeekInfo when supported, falling back to 0 (Sunday).
*/
function getDefaultFirstDayOfWeek(locale) {
	try {
		const loc = new Intl.Locale(locale || (typeof navigator !== "undefined" ? navigator.language : "en"));
		const weekInfo = loc.getWeekInfo?.() ?? loc.weekInfo;
		if (weekInfo && typeof weekInfo.firstDay === "number") return weekInfo.firstDay % 7;
	} catch {}
	return 0;
}
/**
* Resolve whether the picker should operate in RTL layout mode.
*/
function resolveIsRtl(input, dir, isRtl) {
	if (dir === "rtl") return true;
	if (dir === "ltr") return false;
	if (dir === void 0 && isRtl !== void 0) return isRtl;
	if (typeof document !== "undefined") {
		const closestDir = input.closest?.("[dir]")?.getAttribute("dir");
		if (closestDir) {
			const lower = closestDir.toLowerCase();
			if (lower === "rtl") return true;
			if (lower === "ltr") return false;
		}
		if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") try {
			const computed = window.getComputedStyle(input).direction;
			if (computed === "rtl") return true;
			if (computed === "ltr") return false;
		} catch {}
		if (document.documentElement?.dir) return document.documentElement.dir.toLowerCase() === "rtl";
		if (document.body?.dir) return document.body.dir.toLowerCase() === "rtl";
		if (document.dir) return document.dir.toLowerCase() === "rtl";
	}
	if (isRtl !== void 0) return isRtl;
	return false;
}
/**
* Accessible datepicker for Hijri calendars.
*/
var TaarikhPicker = class {
	input;
	options;
	dialogShell;
	constructor(input, options) {
		this.input = input;
		this.options = options ?? {};
		const firstDayOfWeek = this.options.firstDayOfWeek ?? getDefaultFirstDayOfWeek(this.options.locale);
		const isRtl = resolveIsRtl(input, this.options.dir, this.options.isRtl);
		this.dialogShell = new DialogShell(this.input, {
			labels: this.options.labels,
			minDate: this.options.minDate,
			maxDate: this.options.maxDate,
			calendarEngine: this.options.engine ?? fatimidAstronomicalCalendar$1,
			initialDate: this.options.initialDate,
			selectedDate: this.options.selectedDate,
			firstDayOfWeek,
			locale: this.options.locale,
			isRtl,
			idPrefix: this.options.idPrefix,
			valuePattern: this.options.valueFormat ?? this.options.valuePattern,
			onMonthChange: this.options.onMonthChange,
			onToday: this.options.onToday,
			onClear: this.options.onClear,
			onOpen: this.options.onOpen,
			onClose: this.options.onClose,
			onSelect: this.options.onSelect
		});
	}
	open() {
		this.dialogShell?.open();
	}
	close() {
		this.dialogShell?.close();
	}
	isOpen() {
		return this.dialogShell?.isOpen() ?? false;
	}
	getDate() {
		return this.dialogShell?.getDate() ?? null;
	}
	setDate(date) {
		this.dialogShell?.setDate(date);
	}
	getInput() {
		return this.input;
	}
	getElements() {
		return this.dialogShell?.getElements();
	}
	getVisibleDate() {
		return this.dialogShell?.getVisibleDate();
	}
	setVisibleDate(date) {
		this.dialogShell?.setVisibleDate(date);
	}
	destroy() {
		this.dialogShell?.destroy();
		this.dialogShell = void 0;
	}
	[Symbol.dispose]() {
		this.destroy();
	}
};
/**
* Public factory function to initialize a TaarikhPicker on an input element.
*/
function createPicker(input, options) {
	return new TaarikhPicker(input, options);
}
//#endregion
export { DEFAULT_LABELS, DEFAULT_MONTH_LABELS, FATIMID_MONTH_NAMES, FATIMID_MONTH_NAMES_SHORT, FatimidAstronomicalCalendar, TaarikhPicker, addDays, addMonths, addYears, clearFormatterCache, compareDates, createPicker, fatimidAstronomicalCalendar, formatDayAriaLabel, formatDisplay, formatMonthHeading, formatValue, formatYear, getDateTimeFormatter, getDefaultFirstDayOfWeek, getMonthName, getNumberFormatter, getWeekdayNames, gregorianToJulianDay, inferDateOrder, isAfter, isArabicScriptLocale, isBefore, isSameDay, parseValue, resolveIsRtl, today, weekday, weekdayFromJdn };

//# sourceMappingURL=index.js.map