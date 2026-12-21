import {
  CONDITION_COLORS,
  CONDITION_FOREGROUND,
} from "./constants.js";
import {
  buildIntervals,
  formatDayDate,
  formatRange,
  formatTime,
  formatWeekday,
  getMonitoringDayStart,
  getVisibleDayStarts,
  localeTag,
} from "./datetime.js";
import { conditionLabel, conditionShort, doseLabel, symptomLabel, t } from "./i18n.js";
import { icon } from "./icons.js";
import { isEmptyRecord } from "./storage/repository.js";

function cellAria(interval, record, locale, symptomCatalog) {
  const time = t("intervalRange", {
    start: formatTime(interval.start, locale),
    end: formatTime(interval.end, locale),
  });
  if (!record || isEmptyRecord(record)) {
    return `${time}. ${t("emptyCell")}`;
  }
  const parts = [time, t("recordedCell"), conditionLabel(record.condition)];
  if (record.sleeping === true) parts.push(t("sleeping"));
  if (record.sleeping === false) parts.push(t("awake"));
  if (record.extraDose) parts.push(t("extraDose"));
  if (record.doseLevel) parts.push(doseLabel(record.doseLevel));
  if (record.symptoms?.length) {
    parts.push(record.symptoms.map((id) => symptomLabel(id, symptomCatalog)).join(", "));
  }
  if (record.notes) parts.push(record.notes);
  return parts.join(". ");
}

export function renderTimeline({
  root,
  language,
  startHour,
  viewDays,
  anchorDayStart,
  recordsByStart,
  selectedStarts,
  symptomCatalog = [],
}) {
  const locale = localeTag(language);
  const dayStarts = getVisibleDayStarts(anchorDayStart, viewDays, startHour);
  const todayStart = getMonitoringDayStart(new Date(), startHour);
  const firstIntervals = buildIntervals(dayStarts[0]);

  root.style.setProperty("--days", String(viewDays));
  root.innerHTML = "";

  const grid = document.createElement("div");
  grid.className = "grid";

  const corner = document.createElement("div");
  corner.className = "corner";
  corner.setAttribute("aria-label", t("timeRuler"));
  grid.appendChild(corner);

  dayStarts.forEach((dayStart) => {
    const header = document.createElement("div");
    header.className = "day-header";
    if (dayStart.getTime() === todayStart.getTime()) {
      header.classList.add("today");
      header.setAttribute("aria-current", "date");
      header.title = t("currentDay");
    }
    header.innerHTML = `<strong>${formatWeekday(dayStart, locale)}</strong><span>${formatDayDate(dayStart, locale)}</span>`;
    grid.appendChild(header);
  });

  firstIntervals.forEach((rulerInterval, rowIndex) => {
    const label = document.createElement("div");
    const isHour = rulerInterval.start.getMinutes() === 0;
    label.className = `time-label${isHour ? " hour" : ""}`;
    label.textContent = formatTime(rulerInterval.start, locale);
    grid.appendChild(label);

    dayStarts.forEach((dayStart) => {
      const interval = buildIntervals(dayStart)[rowIndex];
      const record = recordsByStart.get(interval.startTimestamp) || null;
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.start = interval.startTimestamp;
      cell.dataset.end = interval.endTimestamp;
      cell.dataset.day = String(dayStart.getTime());
      cell.dataset.index = String(rowIndex);
      if (interval.start.getMinutes() === 0) cell.classList.add("hour");
      if (dayStart.getTime() === todayStart.getTime()) cell.classList.add("today");
      if (selectedStarts.has(interval.startTimestamp)) cell.classList.add("selected");

      if (record && !isEmptyRecord(record)) {
        if (record.condition) {
          cell.style.background = CONDITION_COLORS[record.condition];
          cell.style.color = CONDITION_FOREGROUND[record.condition];
        }
        if (record.sleeping === true) {
          cell.insertAdjacentHTML(
            "beforeend",
            `<span class="sleep-icon" title="${t("sleepingIcon")}">${icon("moon")}</span>`
          );
        } else if (record.sleeping === false) {
          cell.insertAdjacentHTML(
            "beforeend",
            `<span class="sleep-icon" title="${t("awakeIcon")}">${icon("eye")}</span>`
          );
        }
        if (record.extraDose) {
          cell.classList.add("has-extra");
          cell.insertAdjacentHTML(
            "beforeend",
            `<span class="extra-dose-mark" title="${t("extraDoseIcon")}">+</span>`
          );
        }
        if (record.doseLevel) {
          const filled = { low: 1, base: 2, high: 3 }[record.doseLevel] || 0;
          const meter = document.createElement("span");
          meter.className = "dose-meter";
          meter.title = t("doseBar", { level: doseLabel(record.doseLevel) });
          meter.setAttribute("aria-hidden", "true");
          for (let index = 3; index >= 1; index -= 1) {
            const segment = document.createElement("span");
            segment.className = `dose-seg${index <= filled ? " filled" : ""}`;
            meter.appendChild(segment);
          }
          cell.appendChild(meter);
        }
        if (record.condition) {
          const code = document.createElement("span");
          code.className = "cell-code";
          code.textContent = conditionShort(record.condition);
          cell.appendChild(code);
        }
        const symptomText = (record.symptoms || [])
          .map((id) => symptomLabel(typeof id === "string" ? id : id.id, symptomCatalog))
          .join(", ");
        const detailText = [symptomText, record.notes].filter(Boolean).join(" · ");
        if (detailText) {
          const note = document.createElement("span");
          note.className = "cell-note";
          note.textContent = detailText;
          cell.appendChild(note);
        }
      }

      cell.setAttribute("aria-label", cellAria(interval, record, locale, symptomCatalog));
      grid.appendChild(cell);
    });
  });

  root.appendChild(grid);

  const rangeStart = dayStarts[0];
  const rangeEnd = dayStarts[dayStarts.length - 1];
  return {
    dayStarts,
    rangeLabel: formatRange(rangeStart, rangeEnd, locale),
    queryStart: dayStarts[0].toISOString(),
    queryEnd: new Date(dayStarts[dayStarts.length - 1].getTime() + 48 * 30 * 60 * 1000).toISOString(),
  };
}
