import { LONG_PRESS_MS, MOVE_THRESHOLD_PX } from "./constants.js";

const LONG_PRESS_CANCEL_PX = 24;
const AUTO_SCROLL_EDGE_PX = 56;
const AUTO_SCROLL_MAX_STEP = 18;

export function createSelectionController({
  timeline,
  onTap,
  onSelectionChange,
}) {
  const state = {
    selected: new Set(),
    dayKey: null,
    anchorIndex: null,
    selectionMode: false,
    selecting: false,
    pointerId: null,
    startCell: null,
    startX: 0,
    startY: 0,
    moved: false,
    longPressTimer: null,
    longPressActive: false,
    downAt: 0,
    lastX: 0,
    lastY: 0,
    autoScrollRaf: null,
  };

  function cellsInDay(dayKey) {
    return [...timeline.querySelectorAll(`.cell[data-day="${dayKey}"]`)];
  }

  function cellByIndex(dayKey, index) {
    return timeline.querySelector(`.cell[data-day="${dayKey}"][data-index="${index}"]`);
  }

  function paint() {
    timeline.classList.toggle("selection-mode", state.selectionMode);
    timeline.querySelectorAll(".cell.selected").forEach((cell) => {
      cell.classList.remove("selected");
    });
    state.selected.forEach((start) => {
      const cell = timeline.querySelector(`.cell[data-start="${CSS.escape(start)}"]`);
      if (cell) cell.classList.add("selected");
    });
    onSelectionChange({
      starts: [...state.selected],
      dayKey: state.dayKey,
      selectionMode: state.selectionMode,
    });
  }

  function clearSelection() {
    stopAutoScroll();
    state.selected = new Set();
    state.dayKey = null;
    state.anchorIndex = null;
    state.selectionMode = false;
    paint();
  }

  function selectRange(fromCell, toCell) {
    if (!fromCell || !toCell) return;
    if (fromCell.dataset.day !== toCell.dataset.day) return;
    const dayCells = cellsInDay(fromCell.dataset.day);
    const fromIndex = Number(fromCell.dataset.index);
    const toIndex = Number(toCell.dataset.index);
    const start = Math.min(fromIndex, toIndex);
    const end = Math.max(fromIndex, toIndex);
    state.dayKey = fromCell.dataset.day;
    state.selected = new Set(
      dayCells
        .filter((cell) => {
          const index = Number(cell.dataset.index);
          return index >= start && index <= end;
        })
        .map((cell) => cell.dataset.start)
    );
    paint();
  }

  function extendToCell(cell) {
    if (!cell || !state.selectionMode || !state.dayKey) return;
    if (cell.dataset.day !== state.dayKey) return;
    const anchor = cellByIndex(state.dayKey, state.anchorIndex);
    selectRange(anchor || cell, cell);
  }

  function cellFromPoint(x, y) {
    const rect = timeline.getBoundingClientRect();
    const clampedX = Math.min(Math.max(x, rect.left + 4), rect.right - 4);
    const clampedY = Math.min(Math.max(y, rect.top + 4), rect.bottom - 4);
    const node = document.elementFromPoint(clampedX, clampedY);
    return node?.closest?.(".cell") || null;
  }

  function capturePointer(pointerId) {
    try {
      timeline.setPointerCapture?.(pointerId);
    } catch {
      // Capture can fail if the pointer was already released.
    }
  }

  function stopAutoScroll() {
    if (state.autoScrollRaf) {
      cancelAnimationFrame(state.autoScrollRaf);
      state.autoScrollRaf = null;
    }
  }

  function applyPointerSelection() {
    const cell = cellFromPoint(state.lastX, state.lastY);
    if (state.longPressActive) {
      if (cell && cell.dataset.day === state.startCell?.dataset.day) {
        selectRange(state.startCell, cell);
        state.anchorIndex = Number(state.startCell.dataset.index);
      }
      return;
    }
    if (state.selectionMode) extendToCell(cell);
  }

  function autoScrollStep() {
    state.autoScrollRaf = null;
    if (!state.selecting || !(state.longPressActive || state.selectionMode)) return;

    const rect = timeline.getBoundingClientRect();
    let delta = 0;
    if (state.lastY >= rect.bottom - AUTO_SCROLL_EDGE_PX) {
      const depth = state.lastY - (rect.bottom - AUTO_SCROLL_EDGE_PX);
      delta = Math.min(AUTO_SCROLL_MAX_STEP, Math.max(4, Math.ceil(depth / 3)));
    } else if (state.lastY <= rect.top + AUTO_SCROLL_EDGE_PX) {
      const depth = rect.top + AUTO_SCROLL_EDGE_PX - state.lastY;
      delta = -Math.min(AUTO_SCROLL_MAX_STEP, Math.max(4, Math.ceil(depth / 3)));
    }

    if (!delta) return;

    const previous = timeline.scrollTop;
    timeline.scrollTop += delta;
    if (timeline.scrollTop !== previous) {
      applyPointerSelection();
      state.autoScrollRaf = requestAnimationFrame(autoScrollStep);
    }
  }

  function updateAutoScroll(x, y) {
    state.lastX = x;
    state.lastY = y;
    if (!state.autoScrollRaf) {
      state.autoScrollRaf = requestAnimationFrame(autoScrollStep);
    }
  }

  function endPointer() {
    stopAutoScroll();
    timeline.classList.remove("selecting");
    state.selecting = false;
    state.pointerId = null;
    state.startCell = null;
    state.longPressActive = false;
    clearTimeout(state.longPressTimer);
  }

  function enterSelectionMode(cell) {
    state.selectionMode = true;
    state.longPressActive = true;
    state.anchorIndex = Number(cell.dataset.index);
    state.dayKey = cell.dataset.day;
    timeline.classList.add("selecting");
    capturePointer(state.pointerId);
    selectRange(cell, cell);
    navigator.vibrate?.(18);
    updateAutoScroll(state.lastX || state.startX, state.lastY || state.startY);
  }

  function onPointerDown(event) {
    const cell = event.target.closest(".cell");
    if (!cell) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    state.pointerId = event.pointerId;
    state.startCell = cell;
    state.startX = event.clientX;
    state.startY = event.clientY;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    state.moved = false;
    state.longPressActive = false;
    state.selecting = true;
    state.downAt = Date.now();

    clearTimeout(state.longPressTimer);

    if (state.selectionMode) {
      if (cell.dataset.day !== state.dayKey) {
        state.selecting = false;
        state.pointerId = null;
        state.startCell = null;
        return;
      }
      timeline.classList.add("selecting");
      capturePointer(event.pointerId);
      return;
    }

    state.longPressTimer = setTimeout(() => {
      if (!state.selecting || state.moved) return;
      enterSelectionMode(cell);
    }, LONG_PRESS_MS);
  }

  function onPointerMove(event) {
    if (!state.selecting || event.pointerId !== state.pointerId) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    const distance = Math.hypot(dx, dy);

    if (!state.selectionMode && !state.longPressActive && distance > LONG_PRESS_CANCEL_PX) {
      state.moved = true;
      clearTimeout(state.longPressTimer);
      return;
    }

    if (!state.selectionMode && !state.longPressActive) return;

    if (distance > MOVE_THRESHOLD_PX) state.moved = true;
    event.preventDefault();
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    applyPointerSelection();
    updateAutoScroll(event.clientX, event.clientY);
  }

  function onPointerUp(event) {
    if (!state.selecting || event.pointerId !== state.pointerId) return;
    const cell = state.startCell;
    const wasLongPress = state.longPressActive;
    const moved = state.moved;
    const inSelectionMode = state.selectionMode;
    const lastX = state.lastX;
    const lastY = state.lastY;
    endPointer();

    if (wasLongPress) return;

    if (inSelectionMode) {
      if (cell) extendToCell(cellFromPoint(lastX, lastY) || cell);
      return;
    }

    if (!moved && cell) {
      onTap(cell);
    }
  }

  function onPointerCancel(event) {
    if (event.pointerId !== state.pointerId) return;
    const heldFor = Date.now() - state.downAt;
    const cell = state.startCell;
    if (
      !state.selectionMode &&
      !state.moved &&
      cell &&
      (state.longPressActive || heldFor >= LONG_PRESS_MS)
    ) {
      enterSelectionMode(cell);
    }
    endPointer();
  }

  function onTouchMove(event) {
    if (state.longPressActive || (state.selectionMode && state.selecting)) {
      event.preventDefault();
    }
  }

  function onContextMenu(event) {
    if (event.target.closest(".cell")) event.preventDefault();
  }

  timeline.addEventListener("pointerdown", onPointerDown);
  timeline.addEventListener("pointermove", onPointerMove, { passive: false });
  timeline.addEventListener("pointerup", onPointerUp);
  timeline.addEventListener("pointercancel", onPointerCancel);
  timeline.addEventListener("touchmove", onTouchMove, { passive: false });
  timeline.addEventListener("contextmenu", onContextMenu);

  return {
    getSelectedStarts: () => [...state.selected],
    clearSelection,
    setSelected(starts, dayKey) {
      state.selected = new Set(starts);
      state.dayKey = dayKey;
      state.selectionMode = starts.length > 0;
      const first = starts[0]
        ? timeline.querySelector(`.cell[data-start="${CSS.escape(starts[0])}"]`)
        : null;
      state.anchorIndex = first ? Number(first.dataset.index) : null;
      paint();
    },
  };
}
