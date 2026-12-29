# Changelog

## Unreleased

### Added
- `npm run summary -- --json` includes `today` and `today_focus_minutes`.
- `npm run export-csv -- --help` lists its options.
- `npm run dashboard -- --port N` and `--help`; a clear message when the port is already in use.
- `npm run export-csv -- --out <file>` saves the CSV wherever you choose.
- `npm run summary -- --help` lists its options.
- README troubleshooting entry for the "Couldn't read …" message.

### Fixed
- The dashboard no longer freezes with a negative goal in the URL (`?goal=-5`); goals that aren't positive numbers fall back to the defaults.
- If the USB cable is unplugged during a session, the logger saves the session as partial and stops, instead of waiting forever.
- `npm start` prints a clear message instead of a stack trace when the serial port can't be opened.
- The dashboard says when the data file can't be read, instead of showing empty cards.
- A broken entry in the sessions file (such as `null` or a missing date after a hand edit) is skipped instead of crashing the summary, CSV export, dashboard and the logger's exit message. The summary and export say how many they skipped.
- `npm start` reports a mistyped option such as `--reply` instead of trying to open it as a serial port.
- `npm start -- --replay` prints a clear message instead of a stack trace when it is given a folder.
- `npm run summary -- --json` prints JSON (with zeros) when there are no sessions in the file yet, instead of a text message.
- `npm run export-csv -- --out` prints a clear message instead of a stack trace when the folder doesn't exist or the path is a folder.
- `npm run summary`, `npm run export-csv` and `npm run dashboard` report a mistyped option instead of silently ignoring it.
- `npm start -- --replay` prints a clear message instead of a stack trace when the file is missing or not given.
- `npm run summary` and `npm run export-csv` print a clear message instead of a stack trace when the data file isn't valid JSON or isn't a list of sessions.
- The dashboard's CSV download returns an error instead of stopping the server when the data file is broken.

## 0.3.0 (2026-12-10)

### Added
- `npm run summary` starts with today's focus, and the logger shows your streak when it exits.
- LED blinks while you're away during a session (on = focusing, off = no session).
- The board reports its firmware version on boot; the logger prints it.
- Focus by hour of day: a chart on the dashboard and "best time to study" in `npm run summary`.
- The logger shows focus progress every minute during a session, and has `--help`.
- Getting-started messages on the dashboard and in `npm run summary` when there are no sessions yet.
- CI compiles the Arduino firmware for the Uno; Dependabot keeps dependencies updated.
- `.editorconfig`, `.nvmrc` and a Requirements section in the README.
- `DEBUG_DISTANCE` firmware option to print raw sensor readings while tuning.
- `npm run summary -- --weeks` for totals per week.
- The logger warns when the board restarts during a session (that session is lost).
- Dashboard shows when it was last updated, and the date of your best day.
- A test checks that `sample-events.txt` matches the firmware's event format.
- Firmware reports `sensor_error` when the distance sensor gets no echo for 5 seconds (usually a loose wire); the logger explains what to check.
- `FOCUS_DATA_FILE` to save sessions somewhere else, such as a synced folder.
- End-to-end tests that run the real logger, summary and CSV export.
- Type `s` in the Serial Monitor to start or stop a session (for testing without the button).
- `npm run summary -- --json` prints stats as JSON.
- The logger forwards `s` + Enter from its terminal to the board, so you can start/stop sessions without the button or Serial Monitor.
- The logger prints today's focus time when you stop it.
- Quick start section in the README, and a dashboard favicon.
- `npm run summary -- --goal 45` sets the streak goal, like the dashboard's `?goal=`.
- Dashboard shows "Last session N days ago" under Today when you haven't studied yet today.
- Stopping the logger with Ctrl+C during a session saves it as *partial* instead of losing it; partial sessions are marked on the dashboard and in the CSV.

### Fixed
- The dashboard server crashed on a broken data file when downloading the CSV; it now returns an error.
- Dashboard and `npm run summary` treated the day of your last session as "today", so Today showed old minutes and the streak never reset after a missed day. They now use the real date (the sample data still uses its own dates).
- CSV export said "1 sessions".
- `npm run summary` could print times like "1h 60m" because of rounding.
- `npm run summary` named `data/sessions.json` when the data file was missing, even if `FOCUS_DATA_FILE` pointed elsewhere.
- Recent sessions could show out of order when the data file wasn't sorted.
- Dashboard on phones: chart labels were too small to read, and the Best day date wrapped awkwardly.
- Durations show as "1h" instead of "1h 0m".
- Links were hard to read in dark mode.
- The README screenshot showed an older version of the dashboard.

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
