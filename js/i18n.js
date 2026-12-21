const catalogs = {};
let currentLanguage = "el";
let messages = {};

async function loadCatalog(language) {
  if (catalogs[language]) return catalogs[language];
  const response = await fetch(`./locales/${language}.json`);
  if (!response.ok) {
    throw new Error(`locale_load_failed:${language}`);
  }
  catalogs[language] = await response.json();
  return catalogs[language];
}

export async function setLanguage(language) {
  currentLanguage = language === "en" ? "en" : "el";
  messages = await loadCatalog(currentLanguage);
  document.documentElement.lang = currentLanguage === "en" ? "en" : "el-GR";
  document.documentElement.dir = "ltr";
  return currentLanguage;
}

export function getLanguage() {
  return currentLanguage;
}

export function t(key, vars = {}) {
  const template = messages[key] ?? catalogs.en?.[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (_, name) =>
    vars[name] == null ? "" : String(vars[name])
  );
}

export function applyI18n(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = t(node.getAttribute("data-i18n"));
  });
  root.querySelectorAll("[data-i18n-aria]").forEach((node) => {
    node.setAttribute("aria-label", t(node.getAttribute("data-i18n-aria")));
  });
  root.querySelectorAll("[data-i18n-title]").forEach((node) => {
    node.setAttribute("title", t(node.getAttribute("data-i18n-title")));
  });
  root.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    node.setAttribute("placeholder", t(node.getAttribute("data-i18n-placeholder")));
  });
}

export function conditionLabel(condition) {
  return condition ? t(`condition.${condition}`) : t("condition.none");
}

export function conditionShort(condition) {
  return condition ? t(`conditionShort.${condition}`) : "";
}

export function doseLabel(doseLevel) {
  return doseLevel ? t(`dose.${doseLevel}`) : t("dose.none");
}

export function symptomLabel(id, catalog = []) {
  const key = `symptom.${id}`;
  const translated = t(key);
  if (translated !== key) return translated;
  const custom = catalog.find((item) => item.id === id);
  return custom?.label || id;
}
