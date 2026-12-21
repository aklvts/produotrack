export const APP_NAME = "ProDuoTrack";
export const APP_VERSION = 1;
export const DEFAULT_PATIENT_ID = "default-patient";
export const DB_NAME = "produotrack";
export const DB_VERSION = 1;
export const INTERVAL_MS = 30 * 60 * 1000;
export const INTERVALS_PER_DAY = 48;
export const DEFAULT_START_HOUR = 7;
export const NIGHT_START_HOUR = 22;
export const DEFAULT_LANGUAGE = "el";
export const DEFAULT_VIEW_DAYS = 7;
export const LONG_PRESS_MS = 420;
export const MOVE_THRESHOLD_PX = 12;

export const CONDITIONS = ["very_good", "good", "moderate", "bad", "very_bad"];
export const DOSE_LEVELS = ["low", "base", "high"];

export const CONDITION_COLORS = {
  very_good: "#2E7D32",
  good: "#81C784",
  moderate: "#FDD835",
  bad: "#FB8C00",
  very_bad: "#E53935",
};

export const CONDITION_FOREGROUND = {
  very_good: "#ffffff",
  good: "#12351a",
  moderate: "#3d3200",
  bad: "#3d2200",
  very_bad: "#ffffff",
};

export const DOSE_COLORS = {
  low: "#2196F3",
  base: "#009688",
  high: "#9C27B0",
};

export const DEFAULT_SYMPTOM_IDS = [
  "dyspnea",
  "leg_locking",
  "mild_leg_pain",
  "severe_leg_pain",
  "leg_burning",
  "chest_heaviness",
  "mild_hyperkinesia",
  "severe_hyperkinesia",
];

export const SYMPTOM_CATALOG_ADDITIONS = {
  2: ["severe_leg_pain"],
  3: ["mild_hyperkinesia", "severe_hyperkinesia"],
};
export const SYMPTOM_CATALOG_VERSION = 3;

export const DEFAULT_SYMPTOMS = DEFAULT_SYMPTOM_IDS.map((id) => ({ id }));

export const SETTINGS_DEFAULTS = {
  language: DEFAULT_LANGUAGE,
  startHour: DEFAULT_START_HOUR,
  viewDays: DEFAULT_VIEW_DAYS,
  symptoms: DEFAULT_SYMPTOMS,
  symptomCatalogVersion: SYMPTOM_CATALOG_VERSION,
  disclaimerAccepted: false,
};
