# Changelog

## 0.2.0 — 2026-11-29

### Added
- Study streak (days in a row with a daily focus goal) and weekly goal progress bar on the dashboard; set goals with `?goal=` and `?week=`.
- Personal bests: longest session and best day, on the dashboard and in `npm run summary`.
- `npm run summary` (with `--days N` and `--sample`): focus per day as a text bar chart.
- CSV export: `npm run export-csv`, and a Download CSV link on the dashboard.
- The logger finds the Arduino's serial port automatically.
- Dashboard refreshes every minute.
- Wiring diagram, tuning and troubleshooting docs, contributing guide, issue templates.
- Tests run in GitHub Actions on every push.

### Changed
- Sessions shorter than 1 minute (accidental button presses) are no longer saved.
- A corrupted `data/sessions.json` is backed up and replaced instead of crashing the logger.

### Fixed
- The dashboard returned "Not found" when the URL had `?goal=` or `?week=`.

## 0.1.0 — 2026-11-23

- Arduino firmware: presence detection with an HC-SR04, session button, status LED, JSON events over serial.
- Logger that turns serial events into saved study sessions.
- Web dashboard with a daily focus chart and recent sessions.
