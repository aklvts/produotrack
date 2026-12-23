import { CONDITIONS, DOSE_LEVELS } from "./constants.js";
import { defaultDoseForLocalTime, defaultSleepForLocalTime, formatFullDate, formatTime, localeTag } from "./datetime.js";
import { applyI18n, conditionLabel, doseLabel, getLanguage, symptomLabel, t } from "./i18n.js";
import { icon } from "./icons.js";

function uniqueValue(records, getter) {
  const values = records.map(getter);
  const first = values[0];
  return values.every((value) => value === first) ? first : undefined;
}

export function createRecordModal({ root, onSave, onClose }) {
  const title = root.querySelector("#sheetTitle");
  const intervalLabel = root.querySelector("#sheetInterval");
  const overwriteNotice = root.querySelector("#overwriteNotice");
  const unchangedHint = root.querySelector("#unchangedHint");
  const conditionChoices = root.querySelector("#conditionChoices");
  const doseChoices = root.querySelector("#doseChoices");
  const sleepChoices = root.querySelector("#sleepChoices");
  const extraDoseInput = root.querySelector("#extraDoseInput");
  const symptomChoices = root.querySelector("#symptomChoices");
  const symptomsEmpty = root.querySelector("#symptomsEmpty");
  const notesInput = root.querySelector("#notesInput");
  const saveBtn = root.querySelector("#saveRecordBtn");
  const cancelBtn = root.querySelector("#cancelRecordBtn");
  const clearBtn = root.querySelector("#clearRecordBtn");

  const draft = {
    targets: [],
    records: [],
    values: {
      condition: null,
      doseLevel: null,
      sleeping: null,
      extraDose: false,
      notes: "",
      symptoms: [],
    },
    catalog: [],
    dirty: new Set(),
    mixed: {},
    existingCount: 0,
  };

  function renderChoices() {
    conditionChoices.innerHTML = CONDITIONS.map(
      (condition) =>
        `<button type="button" class="choice condition-${condition}" data-condition="${condition}">${conditionLabel(condition)}</button>`
    ).join("");

    doseChoices.innerHTML = [
      `<button type="button" class="choice" data-dose="">${t("dose.none")}</button>`,
      ...DOSE_LEVELS.map(
        (level) =>
          `<button type="button" class="choice" data-dose="${level}">${doseLabel(level)}</button>`
      ),
    ].join("");

    sleepChoices.innerHTML = [
      `<button type="button" class="choice" data-sleep="awake">${t("awake")}</button>`,
      `<button type="button" class="choice" data-sleep="sleeping">${t("sleeping")}</button>`,
    ].join("");

    const options = [...draft.catalog];
    (draft.values.symptoms || []).forEach((id) => {
      if (!options.some((option) => option.id === id)) options.push({ id });
    });
    symptomChoices.innerHTML = options
      .map(
        (item) =>
          `<button type="button" class="choice" data-symptom="${item.id}">${escapeHtml(symptomLabel(item.id, draft.catalog))}</button>`
      )
      .join("");
    symptomsEmpty.hidden = options.length > 0;
    symptomsEmpty.classList.toggle("hidden", options.length > 0);
    syncUi();
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function symptomIds(symptoms) {
    return (symptoms || []).map((item) => (typeof item === "string" ? item : item?.id)).filter(Boolean);
  }

  function symptomKey(symptoms) {
    return symptomIds(symptoms).slice().sort().join("|");
  }

  function syncUi() {
    conditionChoices.querySelectorAll("[data-condition]").forEach((button) => {
      button.classList.toggle(
        "active",
        !draft.mixed.condition && button.dataset.condition === draft.values.condition
      );
    });
    doseChoices.querySelectorAll("[data-dose]").forEach((button) => {
      const value = button.dataset.dose || null;
      button.classList.toggle("active", !draft.mixed.doseLevel && value === draft.values.doseLevel);
    });
    sleepChoices.querySelectorAll("[data-sleep]").forEach((button) => {
      const value = button.dataset.sleep === "sleeping";
      button.classList.toggle(
        "active",
        !draft.mixed.sleeping && draft.values.sleeping === value
      );
    });
    symptomChoices.querySelectorAll("[data-symptom]").forEach((button) => {
      button.classList.toggle(
        "active",
        !draft.mixed.symptoms && draft.values.symptoms.includes(button.dataset.symptom)
      );
    });
    extraDoseInput.indeterminate = Boolean(draft.mixed.extraDose);
    extraDoseInput.checked = !draft.mixed.extraDose && Boolean(draft.values.extraDose);
    notesInput.value = draft.mixed.notes ? "" : draft.values.notes;
    notesInput.placeholder = draft.mixed.notes ? t("notesMixed") : t("notesPlaceholder");

    const multi = draft.targets.length > 1;
    overwriteNotice.hidden = !(draft.existingCount > 0 && (multi || draft.dirty.size > 0 || draft.existingCount > 0));
    overwriteNotice.classList.toggle("hidden", overwriteNotice.hidden);
    unchangedHint.hidden = !multi;
    unchangedHint.classList.toggle("hidden", !multi);
    if (!multi) {
      overwriteNotice.hidden = draft.existingCount === 0;
      overwriteNotice.classList.toggle("hidden", overwriteNotice.hidden);
    } else if (draft.existingCount > 0) {
      overwriteNotice.hidden = false;
      overwriteNotice.classList.remove("hidden");
    }
  }

  function open({ targets, recordsByStart, symptoms = [], startHour }) {
    draft.targets = targets;
    draft.records = targets.map((target) => recordsByStart.get(target.startTimestamp) || null);
    draft.dirty = new Set();
    draft.existingCount = draft.records.filter(Boolean).length;
    draft.catalog = Array.isArray(symptoms) ? symptoms : [];
    const creating = draft.existingCount === 0;

    const present = draft.records.map((record, index) => {
      if (record) return record;
      return {
        condition: null,
        doseLevel: creating ? defaultDoseForLocalTime(targets[index].start, startHour) : null,
        sleeping: creating ? defaultSleepForLocalTime(targets[index].start, startHour) : null,
        extraDose: false,
        notes: "",
        symptoms: [],
      };
    });

    const condition = uniqueValue(present, (record) => record.condition ?? null);
    const doseLevel = uniqueValue(present, (record) => record.doseLevel ?? null);
    const sleeping = uniqueValue(present, (record) =>
      record.sleeping === true ? true : record.sleeping === false ? false : null
    );
    const extraDose = uniqueValue(present, (record) => Boolean(record.extraDose));
    const notes = uniqueValue(present, (record) => record.notes || "");
    const symptomsValue = uniqueValue(present, (record) => symptomKey(record.symptoms));
    const firstSymptoms = symptomIds(present[0].symptoms);

    draft.mixed = {
      condition: condition === undefined,
      doseLevel: doseLevel === undefined,
      sleeping: sleeping === undefined,
      extraDose: extraDose === undefined,
      notes: notes === undefined,
      symptoms: symptomsValue === undefined,
    };

    draft.values = {
      condition: condition ?? null,
      doseLevel: doseLevel ?? null,
      sleeping: sleeping ?? null,
      extraDose: extraDose ?? false,
      notes: notes ?? "",
      symptoms: symptomsValue === undefined ? [] : [...firstSymptoms],
    };

    const locale = localeTag(getLanguage());
    const first = targets[0];
    const last = targets[targets.length - 1];
    const many = targets.length > 1;
    const editing = draft.existingCount > 0;
    title.textContent = many
      ? t(editing ? "editTitleMany" : "recordTitleMany", { count: targets.length })
      : t(editing ? "editTitle" : "recordTitle");
    intervalLabel.textContent = `${formatFullDate(first.start, locale)} · ${t("intervalRange", {
      start: formatTime(first.start, locale),
      end: formatTime(last.end, locale),
    })}`;

    renderChoices();
    applyI18n(root);
    root.querySelector("[data-close-modal].icon-btn").innerHTML = icon("x");
    root.hidden = false;
    root.classList.remove("hidden");
  }

  function close() {
    root.hidden = true;
    root.classList.add("hidden");
    onClose?.();
  }

  conditionChoices.addEventListener("click", (event) => {
    const button = event.target.closest("[data-condition]");
    if (!button) return;
    draft.values.condition = button.dataset.condition;
    draft.mixed.condition = false;
    draft.dirty.add("condition");
    syncUi();
  });

  doseChoices.addEventListener("click", (event) => {
    const button = event.target.closest("[data-dose]");
    if (!button) return;
    draft.values.doseLevel = button.dataset.dose || null;
    draft.mixed.doseLevel = false;
    draft.dirty.add("doseLevel");
    syncUi();
  });

  sleepChoices.addEventListener("click", (event) => {
    const button = event.target.closest("[data-sleep]");
    if (!button) return;
    draft.values.sleeping = button.dataset.sleep === "sleeping";
    draft.mixed.sleeping = false;
    draft.dirty.add("sleeping");
    syncUi();
  });

  extraDoseInput.addEventListener("change", () => {
    draft.values.extraDose = extraDoseInput.checked;
    draft.mixed.extraDose = false;
    draft.dirty.add("extraDose");
    syncUi();
  });

  notesInput.addEventListener("input", () => {
    draft.values.notes = notesInput.value;
    draft.mixed.notes = false;
    draft.dirty.add("notes");
  });

  symptomChoices.addEventListener("click", (event) => {
    const button = event.target.closest("[data-symptom]");
    if (!button) return;
    const id = button.dataset.symptom;
    const known =
      draft.catalog.some((item) => item.id === id) || draft.values.symptoms.includes(id);
    if (!known) return;
    const selected = new Set(draft.mixed.symptoms ? [] : draft.values.symptoms);
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    draft.values.symptoms = [...selected];
    draft.mixed.symptoms = false;
    draft.dirty.add("symptoms");
    renderChoices();
  });

  saveBtn.addEventListener("click", async () => {
    const payloads = draft.targets.map((target, index) => {
      const existing = draft.records[index] || {
        condition: null,
        doseLevel: null,
        sleeping: null,
        extraDose: false,
        notes: "",
        symptoms: [],
      };
      const multi = draft.targets.length > 1;
      const next = {
        patientId: existing.patientId,
        startTimestamp: target.startTimestamp,
        endTimestamp: target.endTimestamp,
        condition: existing.condition ?? null,
        doseLevel: existing.doseLevel ?? null,
        sleeping: existing.sleeping ?? null,
        extraDose: Boolean(existing.extraDose),
        notes: existing.notes || "",
        symptoms: Array.isArray(existing.symptoms) ? existing.symptoms : [],
      };

      const applyAllNew = !multi || draft.existingCount === 0;
      if (applyAllNew) {
        if (!multi || !draft.mixed.condition) next.condition = draft.values.condition;
        if (!multi || !draft.mixed.doseLevel) next.doseLevel = draft.values.doseLevel;
        if (!multi || !draft.mixed.sleeping) next.sleeping = draft.values.sleeping;
        if (!multi || !draft.mixed.extraDose) next.extraDose = draft.values.extraDose;
        if (!multi || !draft.mixed.notes) next.notes = draft.values.notes;
        if (!multi || !draft.mixed.symptoms) next.symptoms = draft.values.symptoms;
      } else {
        if (draft.dirty.has("condition")) next.condition = draft.values.condition;
        if (draft.dirty.has("doseLevel")) next.doseLevel = draft.values.doseLevel;
        if (draft.dirty.has("sleeping")) next.sleeping = draft.values.sleeping;
        if (draft.dirty.has("extraDose")) next.extraDose = draft.values.extraDose;
        if (draft.dirty.has("notes")) next.notes = draft.values.notes;
        if (draft.dirty.has("symptoms")) next.symptoms = draft.values.symptoms;
      }
      return next;
    });

    await onSave(payloads);
    close();
  });

  clearBtn.addEventListener("click", () => {
    draft.values = {
      condition: null,
      doseLevel: null,
      sleeping: null,
      extraDose: false,
      notes: "",
      symptoms: [],
    };
    draft.mixed = {
      condition: false,
      doseLevel: false,
      sleeping: false,
      extraDose: false,
      notes: false,
      symptoms: false,
    };
    draft.dirty = new Set(["condition", "doseLevel", "sleeping", "extraDose", "notes", "symptoms"]);
    renderChoices();
  });

  cancelBtn.addEventListener("click", close);
  root.querySelectorAll("[data-close-modal]").forEach((node) => {
    node.addEventListener("click", close);
  });

  return { open, close };
}
