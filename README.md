# ProDuoTrack

ProDuoTrack is a touch-first Progressive Web App for recording the daily condition of a Parkinson's patient receiving Produodopa treatment. It is a personal monitoring diary, not a diagnostic or treatment-recommendation system. It has not been clinically validated. See [DISCLAIMER.md](DISCLAIMER.md).

The first version stores all observations locally in the browser (IndexedDB). It is designed so a later synchronization layer can be added without rewriting the user interface.

## Features

- 7-day timeline of 30-minute intervals (also 1-day, 3-day and 14-day views)
- Default monitoring-day start at 07:00, configurable in Settings
- Touch selection of one or more intervals in the same day
- Condition, extra dose, sleep status, notes, and observed dose level
- Greek (default) and English interface
- Offline use after the first successful load
- Export and restore of local backups
- Export of the visible timeline grid as a shareable PNG image

## Run locally

The app uses ES modules and a service worker, so it must be served over HTTP. Opening `index.html` as a file will not work.

From the project folder:

```bash
npx --yes serve .
```

Then open the local URL shown in the terminal, usually `http://localhost:3000`.

On this computer you can also use any static server that serves the project root.

## Install on a phone or tablet

Host the project files on an HTTPS server, then open that address on the device.

### Android (Chrome)

1. Open the HTTPS address.
2. Open the browser menu.
3. Choose **Install app** or **Add to Home screen**.

### iPhone and iPad (Safari)

1. Open the HTTPS address in Safari.
2. Tap **Share**.
3. Tap **Add to Home Screen**.

After installation, the home-screen icon opens the app without browser controls. The first visit needs internet so the service worker can cache the app. After that, recording and history work offline. Patient data stays on the device.

## Deploy over HTTPS

Upload the project files as a static site. No backend is required for version 1.

Suitable hosts include GitHub Pages, Netlify, Cloudflare Pages, or any HTTPS web server.

1. Publish the repository root so `index.html`, `manifest.json`, `sw.js`, `css/`, `js/`, `locales/`, and `icons/` are all reachable.
2. Confirm the site is served over HTTPS.
3. Open the site once, then install it on the caregiver device.

Do not place database credentials or Turso tokens in the frontend. Future multi-device sync must go through an authenticated backend API.

## Data model

Each recorded 30-minute interval is stored as:

```json
{
  "id": "unique-id",
  "patientId": "default-patient",
  "startTimestamp": "ISO-8601 timestamp",
  "endTimestamp": "ISO-8601 timestamp",
  "condition": "very_good | good | moderate | bad | very_bad | null",
  "extraDose": false,
  "sleeping": null,
  "doseLevel": "low | base | high | null",
  "notes": "",
  "symptoms": ["dyspnea", "chest_heaviness"],
  "createdAt": "ISO-8601 timestamp",
  "updatedAt": "ISO-8601 timestamp"
}
```

- Interval identity is the actual `startTimestamp`, not the visual cell position.
- Each interval is exactly 30 elapsed minutes.
- Empty intervals are not stored until something is recorded.
- `sleeping` is `true` (sleeping) or `false` (awake). Older records may still have `null` if sleep was never chosen.
- New records default the dose to `base` during local daytime and `low` during local night. Daytime starts at the monitoring-day start hour and night starts at 22:00.
- New records default sleep to awake during local daytime and sleeping during local night. The timeline shows a moon only when the patient was sleeping.
- Stored values are language-independent. Notes are kept exactly as entered.
- Application preferences (`language`, `startHour`, `viewDays`, `symptoms`, `disclaimerAccepted`) are stored separately from interval records.
- Symptom options are managed in Settings. Records store symptom IDs only; labels come from translations or from custom names in Settings.

A monitoring day is 24 hours beginning at the configured start hour. Changing the start hour only rearranges the timeline. Existing timestamps are not modified.

## Storage architecture

```text
UI modules
  -> repository (js/storage/repository.js)
    -> IndexedDB adapter (js/storage/db.js)
```

The user interface never talks to IndexedDB directly. The repository exposes:

- `getRecords()`
- `getRecordsByDateRange()`
- `getRecordByStart()`
- `saveRecord()` / `saveRecords()`
- `updateRecord()`
- `deleteRecord()`
- settings get/set
- backup export/import

Records use stable unique IDs plus `createdAt` and `updatedAt` so a future sync layer can detect changes.

Intended later architecture:

```text
PWA -> local IndexedDB -> authenticated synchronization API -> Turso / libSQL
```

Version 1 works without a backend. Because the data is health-related, any future sync must use authentication, HTTPS, and access control. Turso credentials must never be shipped in client-side JavaScript.

## Backup

In Settings:

- **Export data** downloads a JSON backup.
- **Restore data** replaces local records and preferences after confirmation.

The share button in the top bar exports the currently visible timeline as a PNG image of the full grid, including all 48 intervals. On devices that support file sharing, the system share sheet opens; otherwise the image is downloaded.

Keep backups private. They contain health observations.

## Testing on a phone or tablet

1. Deploy or serve the app over HTTP locally, or HTTPS for a real device install.
2. On first launch, read the medical disclaimer, tick the acknowledgement checkbox, and continue. Confirm the timeline stays blocked until that happens.
3. Open the timeline and confirm 7 day columns with 48 cells each.
4. Tap a cell, record a condition, save, then reload the page and confirm the record remains.
5. Long-press a cell to enter selection mode, then drag or tap other cells of the same day to select several intervals, then save. While dragging, hold near the top or bottom edge to scroll and keep selecting cells that were off screen.
6. Change language and confirm the interface updates immediately while stored values stay the same.
7. Change the starting hour and confirm existing records keep their original times.
8. After the first load, disable the network and confirm the app still opens and saved data remains available.
9. Check both a phone-sized screen and a tablet-sized screen. Cells should remain tappable, and scrolling should not create accidental selections.
10. Use the share button and confirm the saved image contains the whole timeline, not only the rows currently on screen.
11. Open Settings and confirm the medical disclaimer can be reopened, including the statement that the app has not been clinically validated.

## Privacy

- No analytics or advertising trackers
- No transmission of patient data to third parties in version 1
- Local-only mode is shown in the interface
- The app does not interpret observations as diagnoses or recommend treatment changes
- First launch requires acknowledgement of the medical disclaimer
- The full disclaimer is also available from Settings and in `DISCLAIMER.md`
