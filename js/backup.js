import { exportBackup, importBackup } from "./storage/repository.js";
import { t } from "./i18n.js";

export async function downloadBackup() {
  const payload = await exportBackup();
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `produotrack-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function readBackupFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(JSON.parse(String(reader.result)));
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export async function restoreBackup(file) {
  const payload = await readBackupFile(file);
  if (!payload || payload.app !== "ProDuoTrack" || !Array.isArray(payload.records)) {
    throw new Error("invalid_backup");
  }
  const confirmed = window.confirm(t("importConfirm"));
  if (!confirmed) return false;
  await importBackup(payload, { replace: true });
  return true;
}
