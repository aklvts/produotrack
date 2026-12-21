import {
  DEFAULT_PATIENT_ID,
  SETTINGS_DEFAULTS,
} from "./constants.js";
import {
  getMonitoringDayStart,
  monitoringDayStartForDate,
  shiftMonitoringDay,
} from "./datetime.js";
import { applyI18n, setLanguage, symptomLabel, t } from "./i18n.js";
import { icon } from "./icons.js";
import { registerServiceWorker } from "./pwa.js";
import { createDisclaimerUi } from "./disclaimer.js";
import { createRecordModal } from "./record-modal.js";
import { createSelectionController } from "./selection.js";
import { createSettingsPanel } from "./settings.js";
import { downloadBackup, restoreBackup } from "./backup.js";
import { exportTimelineImage } from "./export-image.js";
import {
  getRecordsByDateRange,
  createSymptomId,
  getSettings,
  migrateSymptomStorage,
  saveRecords,
  setSettings,
} from "./storage/repository.js";
import { renderTimeline } from "./timeline.js";

const state = {
  settings: { ...SETTINGS_DEFAULTS },
  anchorDayStart: null,
  recordsByStart: new Map(),
  selectedStarts: new Set(),
  queryStart: null,
  queryEnd: null,
};

const timeline = document.querySelector("#timeline");
const dateRange = document.querySelector("#dateRange");
const selectionBar = document.querySelector("#selectionBar");
const selectionLabel = document.querySelector("#selectionLabel");
function paintChrome() {
  applyI18n(document);
  document.querySelector("#prevDays").innerHTML = icon("chevronLeft");
  document.querySelector("#nextDays").innerHTML = icon("chevronRight");
  document.querySelector("#viewBtn").innerHTML = icon("calendar");
  document.querySelector("#exportImageBtn").innerHTML = icon("share");
  document.querySelector("#settingsBtn").innerHTML = icon("settings");
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.view) === state.settings.viewDays);
  });
}

const viewRoot = document.querySelector("#viewRoot");

function openViewMenu() {
  applyI18n(viewRoot);
  viewRoot.querySelector("[data-close-view].icon-btn").innerHTML = icon("x");
  viewRoot.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.view) === state.settings.viewDays);
  });
  viewRoot.hidden = false;
  viewRoot.classList.remove("hidden");
}

function closeViewMenu() {
  viewRoot.hidden = true;
  viewRoot.classList.add("hidden");
}

async function loadVisibleRecords() {
  if (!state.queryStart || !state.queryEnd) return;
  const records = await getRecordsByDateRange(state.queryStart, state.queryEnd);
  state.recordsByStart = new Map(records.map((record) => [record.startTimestamp, record]));
}

async function render() {
  paintChrome();
  const result = renderTimeline({
    root: timeline,
    language: state.settings.language,
    startHour: state.settings.startHour,
    viewDays: state.settings.viewDays,
    anchorDayStart: state.anchorDayStart,
    recordsByStart: state.recordsByStart,
    selectedStarts: state.selectedStarts,
    symptomCatalog: state.settings.symptoms,
  });
  state.queryStart = result.queryStart;
  state.queryEnd = result.queryEnd;
  dateRange.textContent = result.rangeLabel;
  await loadVisibleRecords();
  renderTimeline({
    root: timeline,
    language: state.settings.language,
    startHour: state.settings.startHour,
    viewDays: state.settings.viewDays,
    anchorDayStart: state.anchorDayStart,
    recordsByStart: state.recordsByStart,
    selectedStarts: state.selectedStarts,
    symptomCatalog: state.settings.symptoms,
  });
}

function updateSelectionBar(starts) {
  const visible = starts.length > 0;
  selectionBar.hidden = !visible;
  selectionBar.classList.toggle("hidden", !visible);
  selectionLabel.textContent = t("selectionCount", { count: starts.length });
}

function targetsFromStarts(starts) {
  return starts
    .map((startTimestamp) => {
      const cell = timeline.querySelector(`.cell[data-start="${CSS.escape(startTimestamp)}"]`);
      if (!cell) return null;
      return {
        startTimestamp,
        endTimestamp: cell.dataset.end,
        start: new Date(startTimestamp),
        end: new Date(cell.dataset.end),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.startTimestamp.localeCompare(b.startTimestamp));
}

function openEditor(starts) {
  const targets = targetsFromStarts(starts);
  if (!targets.length) return;
  modal.open({
    targets,
    recordsByStart: state.recordsByStart,
    symptoms: state.settings.symptoms,
    startHour: state.settings.startHour,
  });
}

const modal = createRecordModal({
  root: document.querySelector("#modalRoot"),
  onSave: async (payloads) => {
    await saveRecords(
      payloads.map((payload) => ({
        ...payload,
        patientId: payload.patientId || DEFAULT_PATIENT_ID,
      }))
    );
    selection.clearSelection();
    await render();
  },
});

const appRoot = document.querySelector("#app");

const disclaimerUi = createDisclaimerUi({
  gateRoot: document.querySelector("#disclaimerGate"),
  viewRoot: document.querySelector("#disclaimerRoot"),
  onAccept: async () => {
    state.settings = await setSettings({ disclaimerAccepted: true });
    appRoot.removeAttribute("inert");
    if (!state.anchorDayStart) {
      state.anchorDayStart = getMonitoringDayStart(new Date(), state.settings.startHour);
    }
    await render();
  },
});

const settingsPanel = createSettingsPanel({
  root: document.querySelector("#settingsRoot"),
  onOpenDisclaimer: () => disclaimerUi.openView(),
  onChange: async (patch) => {
    if (patch.addSymptom) {
      const label = patch.addSymptom.trim();
      const exists = state.settings.symptoms.some(
        (item) =>
          symptomLabel(item.id, state.settings.symptoms).toLocaleLowerCase() ===
          label.toLocaleLowerCase()
      );
      if (exists) {
        settingsPanel.showStatus(t("symptomExists"));
        return;
      }
      state.settings = await setSettings({
        symptoms: [...state.settings.symptoms, { id: createSymptomId(), label }],
      });
    } else if (patch.removeSymptomId) {
      state.settings = await setSettings({
        symptoms: state.settings.symptoms.filter((item) => item.id !== patch.removeSymptomId),
      });
    } else {
      state.settings = await setSettings(patch);
    }
    if (patch.language) {
      await setLanguage(state.settings.language);
      disclaimerUi.refresh();
    }
    if (patch.startHour != null) {
      const current = state.anchorDayStart;
      state.anchorDayStart = monitoringDayStartForDate(
        current.getFullYear(),
        current.getMonth(),
        current.getDate(),
        state.settings.startHour
      );
    }
    settingsPanel.sync(state.settings);
    await render();
    settingsPanel.open(state.settings);
  },
  onExport: downloadBackup,
  onImport: async (file) => {
    const restored = await restoreBackup(file);
    if (restored) {
      state.settings = await getSettings();
      await setLanguage(state.settings.language);
      disclaimerUi.refresh();
      state.anchorDayStart = getMonitoringDayStart(new Date(), state.settings.startHour);
      await render();
    }
    return restored;
  },
});

const selection = createSelectionController({
  timeline,
  onTap: (cell) => {
    if (!cell) return;
    selection.clearSelection();
    openEditor([cell.dataset.start]);
  },
  onSelectionChange: ({ starts }) => {
    state.selectedStarts = new Set(starts);
    updateSelectionBar(starts);
  },
});

document.querySelector("#prevDays").addEventListener("click", async () => {
  state.anchorDayStart = shiftMonitoringDay(
    state.anchorDayStart,
    -state.settings.viewDays,
    state.settings.startHour
  );
  selection.clearSelection();
  await render();
});

document.querySelector("#nextDays").addEventListener("click", async () => {
  state.anchorDayStart = shiftMonitoringDay(
    state.anchorDayStart,
    state.settings.viewDays,
    state.settings.startHour
  );
  selection.clearSelection();
  await render();
});

document.querySelector("#todayBtn").addEventListener("click", async () => {
  state.anchorDayStart = getMonitoringDayStart(new Date(), state.settings.startHour);
  selection.clearSelection();
  await render();
});

document.querySelector("#viewBtn").addEventListener("click", openViewMenu);

viewRoot.querySelectorAll("[data-close-view]").forEach((node) => {
  node.addEventListener("click", closeViewMenu);
});

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", async () => {
    state.settings = await setSettings({ viewDays: Number(button.dataset.view) });
    selection.clearSelection();
    closeViewMenu();
    await render();
  });
});

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.hidden = !message;
  toast.classList.toggle("hidden", !message);
  clearTimeout(showToast.timer);
  if (!message) return;
  showToast.timer = setTimeout(() => showToast(""), 2600);
}

document.querySelector("#exportImageBtn").addEventListener("click", async () => {
  const button = document.querySelector("#exportImageBtn");
  button.disabled = true;
  try {
    const result = await exportTimelineImage({
      language: state.settings.language,
      startHour: state.settings.startHour,
      viewDays: state.settings.viewDays,
      anchorDayStart: state.anchorDayStart,
      recordsByStart: state.recordsByStart,
      symptomCatalog: state.settings.symptoms,
      rangeLabel: dateRange.textContent,
    });
    if (result === "shared") showToast(t("exportImageShared"));
    if (result === "downloaded") showToast(t("exportImageSuccess"));
  } catch {
    showToast(t("exportImageError"));
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#settingsBtn").addEventListener("click", () => {
  settingsPanel.open(state.settings);
});

document.querySelector("#clearSelectionBtn").addEventListener("click", () => {
  selection.clearSelection();
});

document.querySelector("#recordSelectionBtn").addEventListener("click", () => {
  openEditor(selection.getSelectedStarts());
});

async function boot() {
  try {
    await migrateSymptomStorage();
    state.settings = await getSettings();
    await setLanguage(state.settings.language);
    paintChrome();
    if (!state.settings.disclaimerAccepted) {
      appRoot.setAttribute("inert", "");
      disclaimerUi.openGate();
    } else {
      state.anchorDayStart = getMonitoringDayStart(new Date(), state.settings.startHour);
      await render();
    }
    await registerServiceWorker();
  } catch {
    document.body.textContent = t("loadError") || "The app could not load.";
  }
}

boot();
