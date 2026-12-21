import {
  CONDITION_COLORS,
  CONDITION_FOREGROUND,
  INTERVALS_PER_DAY,
} from "./constants.js";
import {
  buildIntervals,
  formatDayDate,
  formatTime,
  formatWeekday,
  getMonitoringDayStart,
  getVisibleDayStarts,
  localeTag,
} from "./datetime.js";
import { conditionShort, symptomLabel, t } from "./i18n.js";
import { iconMarkup } from "./icons.js";
import { isEmptyRecord } from "./storage/repository.js";

const SCALE = 2;
const RULER_W = 56;
const HEADER_H = 56;
const CELL_H = 44;
const TITLE_H = 72;
const PAD = 16;
const FONT = '"Segoe UI", "Noto Sans", system-ui, sans-serif';

function columnWidth(viewDays) {
  if (viewDays <= 1) return 280;
  if (viewDays <= 3) return 168;
  if (viewDays <= 7) return 118;
  return 96;
}

function ellipsis(ctx, text, maxWidth) {
  if (!text) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  let value = text;
  while (value.length > 0 && ctx.measureText(`${value}…`).width > maxWidth) {
    value = value.slice(0, -1);
  }
  return value ? `${value}…` : "";
}

function loadIcon(name, color) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`icon_load_failed:${name}`));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconMarkup(name, color))}`;
  });
}

async function iconFor(cache, name, color) {
  const key = `${name}:${color}`;
  if (!cache.has(key)) cache.set(key, loadIcon(name, color));
  return cache.get(key);
}

function drawDoseMeter(ctx, x, y, width, height, doseLevel) {
  const filled = { low: 1, base: 2, high: 3 }[doseLevel] || 0;
  const meterW = 11;
  const meterX = x + width - 13;
  const meterTop = y + 14;
  const meterBottom = y + height - 3;
  const gap = 1;
  const segH = (meterBottom - meterTop - gap * 2) / 3;

  for (let index = 0; index < 3; index += 1) {
    const level = 3 - index;
    const segY = meterTop + index * (segH + gap);
    ctx.fillStyle = level <= filled ? "#0f6b66" : "rgba(255,255,255,0.35)";
    ctx.fillRect(meterX, segY, meterW, segH);
    ctx.strokeStyle = "#0b4f4c";
    ctx.lineWidth = 1;
    ctx.strokeRect(meterX + 0.5, segY + 0.5, meterW - 1, segH - 1);
  }
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("image_export_failed"));
    }, "image/png");
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function renderTimelineImage({
  language,
  startHour,
  viewDays,
  anchorDayStart,
  recordsByStart,
  symptomCatalog = [],
  rangeLabel,
}) {
  const locale = localeTag(language);
  const dayStarts = getVisibleDayStarts(anchorDayStart, viewDays, startHour);
  const todayStart = getMonitoringDayStart(new Date(), startHour);
  const colW = columnWidth(viewDays);
  const gridW = RULER_W + viewDays * colW;
  const gridH = HEADER_H + INTERVALS_PER_DAY * CELL_H;
  const width = PAD * 2 + gridW;
  const height = PAD * 2 + TITLE_H + gridH;
  const canvas = document.createElement("canvas");
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#1b2a30";
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText("ProDuoTrack", PAD, PAD + 22);
  ctx.fillStyle = "#5b6b72";
  ctx.font = `13px ${FONT}`;
  ctx.fillText(rangeLabel || "", PAD, PAD + 44);

  const originX = PAD;
  const originY = PAD + TITLE_H;
  const iconCache = new Map();

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(originX, originY, RULER_W, HEADER_H);
  ctx.strokeStyle = "#d5dee2";
  ctx.strokeRect(originX + 0.5, originY + 0.5, RULER_W - 1, HEADER_H - 1);

  for (let dayIndex = 0; dayIndex < dayStarts.length; dayIndex += 1) {
    const dayStart = dayStarts[dayIndex];
    const x = originX + RULER_W + dayIndex * colW;
    const isToday = dayStart.getTime() === todayStart.getTime();
    ctx.fillStyle = isToday ? "#e8f3f6" : "#ffffff";
    ctx.fillRect(x, originY, colW, HEADER_H);
    ctx.strokeStyle = "#9aadb6";
    ctx.beginPath();
    ctx.moveTo(x, originY + HEADER_H - 0.5);
    ctx.lineTo(x + colW, originY + HEADER_H - 0.5);
    ctx.stroke();
    ctx.strokeStyle = "#d5dee2";
    ctx.beginPath();
    ctx.moveTo(x + colW - 0.5, originY);
    ctx.lineTo(x + colW - 0.5, originY + HEADER_H);
    ctx.stroke();

    ctx.fillStyle = "#1b2a30";
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(formatWeekday(dayStart, locale), x + colW / 2, originY + 22);
    ctx.fillStyle = "#5b6b72";
    ctx.font = `12px ${FONT}`;
    ctx.fillText(formatDayDate(dayStart, locale), x + colW / 2, originY + 40);
    ctx.textAlign = "left";
  }

  const firstIntervals = buildIntervals(dayStarts[0]);
  for (let rowIndex = 0; rowIndex < firstIntervals.length; rowIndex += 1) {
    const y = originY + HEADER_H + rowIndex * CELL_H;
    const isHour = firstIntervals[rowIndex].start.getMinutes() === 0;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(originX, y, RULER_W, CELL_H);
    ctx.fillStyle = isHour ? "#1b2a30" : "#5b6b72";
    ctx.font = `${isHour ? "600" : "400"} 11px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText(formatTime(firstIntervals[rowIndex].start, locale), originX + RULER_W - 6, y + 26);
    ctx.textAlign = "left";
    ctx.strokeStyle = isHour ? "#9aadb6" : "#edf1f3";
    ctx.beginPath();
    ctx.moveTo(originX, y + CELL_H - 0.5);
    ctx.lineTo(originX + RULER_W, y + CELL_H - 0.5);
    ctx.stroke();
    ctx.strokeStyle = "#d5dee2";
    ctx.beginPath();
    ctx.moveTo(originX + RULER_W - 0.5, y);
    ctx.lineTo(originX + RULER_W - 0.5, y + CELL_H);
    ctx.stroke();

    for (let dayIndex = 0; dayIndex < dayStarts.length; dayIndex += 1) {
      const dayStart = dayStarts[dayIndex];
      const interval = buildIntervals(dayStart)[rowIndex];
      const record = recordsByStart.get(interval.startTimestamp) || null;
      const x = originX + RULER_W + dayIndex * colW;
      const isToday = dayStart.getTime() === todayStart.getTime();
      const hasRecord = record && !isEmptyRecord(record);
      const background = hasRecord && record.condition
        ? CONDITION_COLORS[record.condition]
        : isToday
          ? "#f7fbfc"
          : "#fbfcfd";
      const foreground = hasRecord && record.condition
        ? CONDITION_FOREGROUND[record.condition]
        : "#1b2a30";

      ctx.fillStyle = background;
      ctx.fillRect(x, y, colW, CELL_H);
      ctx.strokeStyle = isHour ? "#9aadb6" : "#edf1f3";
      ctx.beginPath();
      ctx.moveTo(x, y + CELL_H - 0.5);
      ctx.lineTo(x + colW, y + CELL_H - 0.5);
      ctx.stroke();
      ctx.strokeStyle = "#d5dee2";
      ctx.beginPath();
      ctx.moveTo(x + colW - 0.5, y);
      ctx.lineTo(x + colW - 0.5, y + CELL_H);
      ctx.stroke();

      if (!hasRecord) continue;

      if (record.sleeping === true || record.sleeping === false) {
        const icon = await iconFor(iconCache, record.sleeping ? "moon" : "eye", foreground);
        ctx.drawImage(icon, x + 2, y + 1, 12, 12);
      }

      if (record.extraDose) {
        ctx.fillStyle = foreground;
        ctx.font = `800 14px ${FONT}`;
        ctx.textAlign = "center";
        ctx.fillText("+", x + colW - 8, y + 13);
        ctx.textAlign = "left";
      }

      if (record.doseLevel) {
        drawDoseMeter(ctx, x, y, colW, CELL_H, record.doseLevel);
      }

      const textLeft = x + 16;
      const textWidth = Math.max(12, colW - 34);
      ctx.fillStyle = foreground;
      if (record.condition) {
        ctx.font = `700 11px ${FONT}`;
        ctx.fillText(conditionShort(record.condition), textLeft, y + 26);
      }

      const symptomText = (record.symptoms || [])
        .map((id) => symptomLabel(typeof id === "string" ? id : id.id, symptomCatalog))
        .join(", ");
      const detailText = [symptomText, record.notes].filter(Boolean).join(" · ");
      if (detailText) {
        ctx.font = `11px ${FONT}`;
        const noteY = record.condition ? y + 38 : y + 26;
        ctx.fillText(ellipsis(ctx, detailText, textWidth), textLeft, noteY);
      }
    }
  }

  return canvas;
}

export async function exportTimelineImage(options) {
  const canvas = await renderTimelineImage(options);
  const blob = await canvasToBlob(canvas);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `produotrack-${stamp}-${options.viewDays}d.png`;
  const file = new File([blob], filename, { type: "image/png" });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: "ProDuoTrack",
        text: options.rangeLabel || "ProDuoTrack",
      });
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
    }
  }

  downloadBlob(blob, filename);
  return "downloaded";
}
