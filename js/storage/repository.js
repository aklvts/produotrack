import {
  DEFAULT_PATIENT_ID,
  DEFAULT_SYMPTOM_IDS,
  DEFAULT_SYMPTOMS,
  SETTINGS_DEFAULTS,
  SYMPTOM_CATALOG_ADDITIONS,
  SYMPTOM_CATALOG_VERSION,
} from "../constants.js";
import {
  clearStore,
  deleteFromStore,
  getAllFromStore,
  getFromStore,
  putInStore,
  requestToPromise,
  withStore,
} from "./db.js";

function nowIso() {
  return new Date().toISOString();
}

function createId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function symptomIdOf(item) {
  if (typeof item === "string" && item.trim()) return item.trim();
  if (item && typeof item === "object" && item.id) return String(item.id);
  return null;
}

function normalizeSymptomIds(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map(symptomIdOf)
    .filter((id) => {
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
}

function normalizeSymptomCatalog(value) {
  if (!Array.isArray(value)) return DEFAULT_SYMPTOMS.map((item) => ({ ...item }));
  const seen = new Set();
  return value
    .map((item) => {
      const id = symptomIdOf(item);
      if (!id || seen.has(id)) return null;
      seen.add(id);
      if (DEFAULT_SYMPTOM_IDS.includes(id)) return { id };
      const label =
        item && typeof item === "object" && typeof item.label === "string" ? item.label.trim() : "";
      return label ? { id, label } : { id };
    })
    .filter(Boolean);
}

function insertMissingDefaultSymptoms(catalog, ids) {
  const next = catalog.map((item) => ({ ...item }));
  ids.forEach((id) => {
    if (next.some((item) => item.id === id)) return;
    const defaultIndex = DEFAULT_SYMPTOM_IDS.indexOf(id);
    let insertAt = next.length;
    for (let index = defaultIndex - 1; index >= 0; index -= 1) {
      const previousId = DEFAULT_SYMPTOM_IDS[index];
      const previousIndex = next.findIndex((item) => item.id === previousId);
      if (previousIndex >= 0) {
        insertAt = previousIndex + 1;
        break;
      }
    }
    next.splice(insertAt, 0, { id });
  });
  return next;
}

function upgradeSymptomCatalog(storedValue) {
  const version = Number(storedValue?.symptomCatalogVersion) || 1;
  let symptoms = normalizeSymptomCatalog(storedValue?.symptoms ?? DEFAULT_SYMPTOMS);
  for (let nextVersion = version + 1; nextVersion <= SYMPTOM_CATALOG_VERSION; nextVersion += 1) {
    symptoms = insertMissingDefaultSymptoms(symptoms, SYMPTOM_CATALOG_ADDITIONS[nextVersion] || []);
  }
  return {
    symptoms,
    symptomCatalogVersion: Math.max(version, SYMPTOM_CATALOG_VERSION),
  };
}

function normalizeRecord(input, existing = null) {
  const timestamp = nowIso();
  return {
    id: existing?.id || input.id || createId(),
    patientId: input.patientId || existing?.patientId || DEFAULT_PATIENT_ID,
    startTimestamp: input.startTimestamp,
    endTimestamp: input.endTimestamp,
    condition: input.condition ?? null,
    extraDose: Boolean(input.extraDose),
    sleeping: input.sleeping === true ? true : input.sleeping === false ? false : null,
    doseLevel: input.doseLevel ?? null,
    notes: typeof input.notes === "string" ? input.notes : "",
    symptoms: normalizeSymptomIds(input.symptoms ?? existing?.symptoms),
    createdAt: existing?.createdAt || input.createdAt || timestamp,
    updatedAt: timestamp,
  };
}

export function isEmptyRecord(record) {
  if (!record) return true;
  return (
    !record.condition &&
    !record.extraDose &&
    record.sleeping === null &&
    !record.doseLevel &&
    !String(record.notes || "").trim() &&
    !(Array.isArray(record.symptoms) && record.symptoms.length)
  );
}

export async function getRecords(patientId = DEFAULT_PATIENT_ID) {
  const records = await getAllFromStore("records");
  return records
    .filter((record) => record.patientId === patientId)
    .map((record) => ({ ...record, symptoms: normalizeSymptomIds(record.symptoms) }))
    .sort((a, b) => a.startTimestamp.localeCompare(b.startTimestamp));
}

export async function getRecordsByDateRange(startIso, endIso, patientId = DEFAULT_PATIENT_ID) {
  return withStore("records", "readonly", async (store) => {
    const index = store.index("startTimestamp");
    const range = IDBKeyRange.bound(startIso, endIso, false, true);
    const records = await requestToPromise(index.getAll(range));
    return records
      .filter((record) => record.patientId === patientId)
      .map((record) => ({ ...record, symptoms: normalizeSymptomIds(record.symptoms) }))
      .sort((a, b) => a.startTimestamp.localeCompare(b.startTimestamp));
  });
}

export async function getRecordByStart(startTimestamp, patientId = DEFAULT_PATIENT_ID) {
  const record = await withStore("records", "readonly", (store) =>
    requestToPromise(store.index("patientStart").get([patientId, startTimestamp]))
  );
  return record ? { ...record, symptoms: normalizeSymptomIds(record.symptoms) } : record;
}

export async function saveRecord(input) {
  const existing = input.id
    ? await getFromStore("records", input.id)
    : await getRecordByStart(input.startTimestamp, input.patientId || DEFAULT_PATIENT_ID);

  const record = normalizeRecord(input, existing || null);

  if (isEmptyRecord(record)) {
    if (existing?.id) await deleteRecord(existing.id);
    return null;
  }

  await putInStore("records", record);
  return record;
}

export async function saveRecords(inputs) {
  const saved = [];
  for (const input of inputs) {
    saved.push(await saveRecord(input));
  }
  return saved;
}

export async function updateRecord(id, patch) {
  const existing = await getFromStore("records", id);
  if (!existing) return null;
  return saveRecord({ ...existing, ...patch, id });
}

export async function deleteRecord(id) {
  await deleteFromStore("records", id);
}

export async function deleteRecordByStart(startTimestamp, patientId = DEFAULT_PATIENT_ID) {
  const existing = await getRecordByStart(startTimestamp, patientId);
  if (existing) await deleteRecord(existing.id);
}

export async function replaceAllRecords(records) {
  await clearStore("records");
  for (const record of records) {
    await putInStore("records", normalizeRecord(record, record));
  }
}

export async function migrateSymptomStorage() {
  const records = await getAllFromStore("records");
  for (const record of records) {
    const ids = normalizeSymptomIds(record.symptoms);
    const alreadyIds =
      Array.isArray(record.symptoms) &&
      record.symptoms.every((item) => typeof item === "string") &&
      record.symptoms.length === ids.length;
    if (!alreadyIds) {
      await putInStore("records", { ...record, symptoms: ids });
    }
  }

  const stored = await getFromStore("settings", "app");
  if (stored?.value) {
    const upgraded = upgradeSymptomCatalog(stored.value);
    await putInStore("settings", {
      ...stored,
      value: {
        ...stored.value,
        symptoms: upgraded.symptoms,
        symptomCatalogVersion: upgraded.symptomCatalogVersion,
      },
      updatedAt: nowIso(),
    });
  }
}

export async function getSettings() {
  const stored = await getFromStore("settings", "app");
  const storedValue = stored?.value || {};
  const upgraded = upgradeSymptomCatalog(storedValue);
  return {
    ...SETTINGS_DEFAULTS,
    ...storedValue,
    symptoms: upgraded.symptoms,
    symptomCatalogVersion: upgraded.symptomCatalogVersion,
  };
}

export function createSymptomId() {
  return createId();
}

export async function setSettings(patch) {
  const current = await getSettings();
  const merged = {
    ...current,
    ...patch,
    symptoms: normalizeSymptomCatalog(patch.symptoms ?? current.symptoms),
    symptomCatalogVersion:
      patch.symptomCatalogVersion ?? current.symptomCatalogVersion ?? SYMPTOM_CATALOG_VERSION,
  };
  const upgraded = upgradeSymptomCatalog(merged);
  const value = {
    ...merged,
    symptoms: upgraded.symptoms,
    symptomCatalogVersion: upgraded.symptomCatalogVersion,
  };
  await putInStore("settings", { key: "app", value, updatedAt: nowIso() });
  return value;
}

export async function exportBackup() {
  const [records, settings] = await Promise.all([getRecords(), getSettings()]);
  return {
    app: "ProDuoTrack",
    version: 1,
    exportedAt: nowIso(),
    settings,
    records,
  };
}

export async function importBackup(payload, { replace = true } = {}) {
  if (!payload || !Array.isArray(payload.records)) {
    throw new Error("invalid_backup");
  }

  if (replace) {
    await replaceAllRecords(payload.records);
  } else {
    await saveRecords(payload.records);
  }

  if (payload.settings && typeof payload.settings === "object") {
    const current = await getSettings();
    await setSettings({
      ...payload.settings,
      symptomCatalogVersion: payload.settings.symptomCatalogVersion ?? 1,
      disclaimerAccepted: current.disclaimerAccepted,
    });
  }
}
