import { applyI18n, symptomLabel, t } from "./i18n.js";
import { icon } from "./icons.js";

export function createSettingsPanel({
  root,
  onChange,
  onExport,
  onImport,
  onOpenDisclaimer,
}) {
  const languageSelect = root.querySelector("#languageSelect");
  const startHourSelect = root.querySelector("#startHourSelect");
  const status = root.querySelector("#settingsStatus");
  const importFile = root.querySelector("#importFile");

  function fillHours() {
    startHourSelect.innerHTML = Array.from({ length: 24 }, (_, hour) => {
      const label = `${String(hour).padStart(2, "0")}:00`;
      return `<option value="${hour}">${label}</option>`;
    }).join("");
  }

  function showStatus(message) {
    status.hidden = !message;
    status.textContent = message || "";
  }

  function renderSymptoms(settings) {
    const catalog = root.querySelector("#symptomCatalog");
    const symptoms = Array.isArray(settings.symptoms) ? settings.symptoms : [];
    catalog.innerHTML = symptoms
      .map(
        (item) =>
          `<div class="symptom-item"><span>${escapeHtml(symptomLabel(item.id, symptoms))}</span><button type="button" class="text-btn" data-remove-symptom="${item.id}" data-i18n="removeSymptom">${t("removeSymptom")}</button></div>`
      )
      .join("");
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function sync(settings) {
    languageSelect.value = settings.language;
    startHourSelect.value = String(settings.startHour);
    root.querySelectorAll("[data-settings-view]").forEach((button) => {
      button.classList.toggle("active", Number(button.dataset.settingsView) === settings.viewDays);
    });
    renderSymptoms(settings);
  }

  function open(settings) {
    fillHours();
    applyI18n(root);
    root.querySelector("[data-close-settings].icon-btn").innerHTML = icon("x");
    sync(settings);
    showStatus("");
    root.hidden = false;
    root.classList.remove("hidden");
  }

  function close() {
    root.hidden = true;
    root.classList.add("hidden");
  }

  languageSelect.addEventListener("change", () => {
    onChange({ language: languageSelect.value });
  });

  startHourSelect.addEventListener("change", () => {
    onChange({ startHour: Number(startHourSelect.value) });
  });

  root.querySelectorAll("[data-settings-view]").forEach((button) => {
    button.addEventListener("click", () => {
      onChange({ viewDays: Number(button.dataset.settingsView) });
    });
  });

  root.querySelector("#exportBtn").addEventListener("click", async () => {
    await onExport();
    showStatus(t("exportSuccess"));
  });

  root.querySelector("#importBtn").addEventListener("click", () => {
    importFile.value = "";
    importFile.click();
  });

  importFile.addEventListener("change", async () => {
    const file = importFile.files?.[0];
    if (!file) return;
    try {
      const restored = await onImport(file);
      if (restored) showStatus(t("importSuccess"));
    } catch {
      showStatus(t("importError"));
    }
  });

  root.querySelector("#addSymptomBtn").addEventListener("click", () => {
    const input = root.querySelector("#symptomInput");
    const label = input.value.trim();
    if (!label) {
      showStatus(t("symptomRequired"));
      return;
    }
    onChange({ addSymptom: label });
    input.value = "";
  });

  root.querySelector("#symptomInput").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      root.querySelector("#addSymptomBtn").click();
    }
  });

  root.querySelector("#symptomCatalog").addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove-symptom]");
    if (!button) return;
    onChange({ removeSymptomId: button.dataset.removeSymptom });
  });

  root.querySelector("#disclaimerLink").addEventListener("click", () => {
    onOpenDisclaimer?.();
  });

  root.querySelectorAll("[data-close-settings]").forEach((node) => {
    node.addEventListener("click", close);
  });

  return { open, close, sync, showStatus };
}
