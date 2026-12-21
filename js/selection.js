import { LONG_PRESS_MS, MOVE_THRESHOLD_PX } from "./constants.js";

export function createSelectionController({
  timeline,
  onTap,
  onSelectionChange,
}) {
  const state = {
    selected: new Set(),
    dayKey: null,
    selecting: false,
    pointerId: null,
    startCell: null,
    startX: 0,
    startY: 0,
    moved: false,
    longPressTimer: null,
    longPressActive: false,
  };

  function cellsInDay(dayKey) {
    return [...timeline.querySelectorAll(`.cell[data-day="${dayKey}"]`)];
  }

  function paint() {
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
    });
  }

  function clearSelection() {
    state.selected = new Set();
    state.dayKey = null;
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

  function cellFromPoint(x, y) {
    const node = document.elementFromPoint(x, y);
    return node?.closest?.(".cell") || null;
  }

  function endPointer() {
    timeline.classList.remove("selecting");
    state.selecting = false;
    state.pointerId = null;
    state.startCell = null;
    state.longPressActive = false;
    clearTimeout(state.longPressTimer);
  }

  function onPointerDown(event) {
    const cell = event.target.closest(".cell");
    if (!cell || event.button) return;

    state.pointerId = event.pointerId;
    state.startCell = cell;
    state.startX = event.clientX;
    state.startY = event.clientY;
    state.moved = false;
    state.longPressActive = false;
    state.selecting = true;

    clearTimeout(state.longPressTimer);
    state.longPressTimer = setTimeout(() => {
      if (!state.selecting || state.moved) return;
      state.longPressActive = true;
      timeline.classList.add("selecting");
      timeline.setPointerCapture?.(state.pointerId);
      selectRange(cell, cell);
    }, LONG_PRESS_MS);
  }

  function onPointerMove(event) {
    if (!state.selecting || event.pointerId !== state.pointerId) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (!state.longPressActive && Math.hypot(dx, dy) > MOVE_THRESHOLD_PX) {
      state.moved = true;
      clearTimeout(state.longPressTimer);
      return;
    }
    if (!state.longPressActive) return;
    event.preventDefault();
    const cell = cellFromPoint(event.clientX, event.clientY);
    if (cell && cell.dataset.day === state.startCell.dataset.day) {
      selectRange(state.startCell, cell);
    }
  }

  function onPointerUp(event) {
    if (!state.selecting || event.pointerId !== state.pointerId) return;
    const cell = state.startCell;
    const wasLongPress = state.longPressActive;
    const moved = state.moved;
    endPointer();

    if (wasLongPress) {
      if (state.selected.size <= 1) {
        onTap(cell);
      }
      return;
    }

    if (!moved && cell) {
      onTap(cell);
    }
  }

  function onPointerCancel(event) {
    if (event.pointerId !== state.pointerId) return;
    endPointer();
  }

  timeline.addEventListener("pointerdown", onPointerDown);
  timeline.addEventListener("pointermove", onPointerMove);
  timeline.addEventListener("pointerup", onPointerUp);
  timeline.addEventListener("pointercancel", onPointerCancel);

  return {
    getSelectedStarts: () => [...state.selected],
    clearSelection,
    setSelected(starts, dayKey) {
      state.selected = new Set(starts);
      state.dayKey = dayKey;
      paint();
    },
  };
}
