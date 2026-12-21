import { DEFAULT_START_HOUR, INTERVAL_MS, INTERVALS_PER_DAY, NIGHT_START_HOUR } from "./constants.js";

export function toIso(date) {
  return date.toISOString();
}

export function fromIso(value) {
  return new Date(value);
}

export function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function addCalendarDays(date, days) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds()
  );
}

export function monitoringDayStartForDate(year, monthIndex, day, startHour) {
  return new Date(year, monthIndex, day, startHour, 0, 0, 0);
}

export function getMonitoringDayStart(instant, startHour) {
  const local = instant instanceof Date ? instant : new Date(instant);
  const todayStart = monitoringDayStartForDate(
    local.getFullYear(),
    local.getMonth(),
    local.getDate(),
    startHour
  );
  if (local < todayStart) {
    const previous = addCalendarDays(todayStart, -1);
    return monitoringDayStartForDate(
      previous.getFullYear(),
      previous.getMonth(),
      previous.getDate(),
      startHour
    );
  }
  return todayStart;
}

export function shiftMonitoringDay(dayStart, days, startHour) {
  const shifted = addCalendarDays(dayStart, days);
  return monitoringDayStartForDate(
    shifted.getFullYear(),
    shifted.getMonth(),
    shifted.getDate(),
    startHour
  );
}

export function buildIntervals(dayStart) {
  const intervals = [];
  const origin = dayStart.getTime();
  for (let index = 0; index < INTERVALS_PER_DAY; index += 1) {
    const start = new Date(origin + index * INTERVAL_MS);
    const end = new Date(origin + (index + 1) * INTERVAL_MS);
    intervals.push({
      index,
      start,
      end,
      startTimestamp: toIso(start),
      endTimestamp: toIso(end),
    });
  }
  return intervals;
}

export function getVisibleDayStarts(anchorDayStart, viewDays, startHour) {
  const starts = [];
  for (let offset = viewDays - 1; offset >= 0; offset -= 1) {
    starts.push(shiftMonitoringDay(anchorDayStart, -offset, startHour));
  }
  return starts;
}

export function isSameMonitoringDay(dayStart, instant, startHour) {
  return getMonitoringDayStart(instant, startHour).getTime() === dayStart.getTime();
}

export function formatTime(date, locale) {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatWeekday(date, locale) {
  return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(date);
}

export function formatDayDate(date, locale) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
  }).format(date);
}

export function formatFullDate(date, locale) {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatRange(startDate, endDate, locale) {
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const start = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
  }).format(startDate);
  const end = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(endDate);
  return `${start} – ${end}`;
}

export function localeTag(language) {
  return language === "en" ? "en" : "el-GR";
}

export function isNightLocalTime(date, startHour = DEFAULT_START_HOUR) {
  const hour = date.getHours();
  if (startHour < NIGHT_START_HOUR) {
    return hour >= NIGHT_START_HOUR || hour < startHour;
  }
  return hour >= NIGHT_START_HOUR && hour < startHour;
}

export function defaultDoseForLocalTime(date, startHour = DEFAULT_START_HOUR) {
  return isNightLocalTime(date, startHour) ? "low" : "base";
}

export function defaultSleepForLocalTime(date, startHour = DEFAULT_START_HOUR) {
  return isNightLocalTime(date, startHour);
}
