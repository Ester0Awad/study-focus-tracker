// Pure logic: turns Arduino events into finished study sessions.
// Kept separate from the serial port so it can be tested without hardware.

/**
 * Parse one line from the Arduino. Returns the event object, or null for
 * anything that isn't a JSON event (e.g. garbage printed while the board boots).
 */
export function parseLine(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const event = JSON.parse(trimmed);
    return typeof event.event === "string" ? event : null;
  } catch {
    return null;
  }
}

/**
 * Tracks the current session. Call handle(event, now) for every event;
 * it returns a finished session object when a session ends, otherwise null.
 * `now` is the laptop's Date, because the Arduino's clock resets on reboot.
 */
export class SessionTracker {
  /** Sessions shorter than `minMinutes` (e.g. a double-pressed button) are dropped. */
  constructor({ minMinutes = 1 } = {}) {
    this.current = null;
    this.minMinutes = minMinutes;
  }

  handle(event, now = new Date()) {
    // Every event during a session carries the totals so far; keep the latest.
    if (this.current && typeof event.session_ms === "number") {
      this.current.lastTotals = { focus_ms: event.focus_ms, session_ms: event.session_ms };
    }
    switch (event.event) {
      case "session_start":
        this.current = { started_at: now.toISOString(), away_count: 0 };
        return null;
      case "away":
        if (this.current) this.current.away_count++;
        return null;
      case "boot":
        // The board restarted, so any running session was lost.
        this.lostSession = this.current !== null;
        this.current = null;
        return null;
      case "session_end":
        return this.#finish(event, now);
      default:
        return null;
    }
  }

  /**
   * Call when the logger is closing (e.g. Ctrl+C) during a session. Returns the
   * session so far, marked `partial: true`, using the latest totals from the board,
   * or null if no session is running or it's too short.
   */
  flush(now = new Date()) {
    if (!this.current?.lastTotals) return null;
    const session = this.#finish(this.current.lastTotals, now);
    if (session) session.partial = true;
    return session;
  }

  #finish({ focus_ms, session_ms }, now) {
    const current = this.current;
    this.current = null;
    if (!current || session_ms < this.minMinutes * 60000) return null;
    const { lastTotals, ...rest } = current;
    return {
      ...rest,
      ended_at: now.toISOString(),
      session_minutes: round1(session_ms / 60000),
      focus_minutes: round1(focus_ms / 60000),
      focus_ratio: session_ms > 0 ? Math.round((focus_ms / session_ms) * 100) / 100 : 0,
    };
  }
}

/**
 * Only the entries that are real sessions: a readable start time and a number of focus minutes.
 * A hand-edited file can contain others (null, a missing date), which would break the totals.
 */
export function validSessions(entries) {
  return entries.filter(
    (s) =>
      typeof s?.started_at === "string" &&
      !Number.isNaN(Date.parse(s.started_at)) &&
      Number.isFinite(s.focus_minutes)
  );
}

/** Sessions sorted oldest first by start time (returns a new array). */
export function sortByStart(sessions) {
  return [...sessions].sort((a, b) => new Date(a.started_at) - new Date(b.started_at));
}

/** Minutes as "Xh YYm". Rounds first, so 119.7 minutes is "2h  0m", not "1h 60m". */
export function formatHM(minutes) {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2)}m`;
}

/** Local calendar day of a Date as YYYY-MM-DD. */
export function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Total focus minutes per local day (YYYY-MM-DD), from a list of sessions. */
export function focusByDay(sessions) {
  const days = {};
  for (const s of sessions) {
    const key = dayKey(new Date(s.started_at));
    days[key] = round1((days[key] ?? 0) + s.focus_minutes);
  }
  return days;
}

/**
 * Total focus minutes per week, keyed by the Monday that starts the week (YYYY-MM-DD).
 */
export function focusByWeek(sessions) {
  const weeks = {};
  for (const s of sessions) {
    const d = new Date(s.started_at);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // back to Monday
    const key = dayKey(d);
    weeks[key] = round1((weeks[key] ?? 0) + s.focus_minutes);
  }
  return weeks;
}

/**
 * Focus minutes by the hour of day each session started (0-23), as an array of 24 numbers.
 * Shows when you usually study best.
 */
export function focusByHour(sessions) {
  const hours = Array(24).fill(0);
  for (const s of sessions) {
    const h = new Date(s.started_at).getHours();
    hours[h] = round1(hours[h] + s.focus_minutes);
  }
  return hours;
}

/**
 * Personal bests: the longest single focus session and the day with the most focus.
 * Returns null for each when there are no sessions.
 */
export function personalBests(sessions) {
  let longest = null;
  for (const s of sessions) {
    if (!longest || s.focus_minutes > longest.focus_minutes) longest = s;
  }
  let bestDay = null;
  for (const [day, minutes] of Object.entries(focusByDay(sessions))) {
    if (!bestDay || minutes > bestDay.minutes) bestDay = { day, minutes };
  }
  return { longestSession: longest, bestDay };
}

/** A goal in minutes from text such as a URL value, or `fallback` if it isn't a positive number. */
export function parseGoal(text, fallback) {
  const minutes = Number(text);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : fallback;
}

/**
 * Number of days in a row, up to `today`, with at least `goalMinutes` of focus.
 * If today's goal isn't met yet, the streak counts back from yesterday, so it
 * doesn't drop to 0 in the morning before you've studied.
 */
export function studyStreak(sessions, today = new Date(), goalMinutes = 30) {
  const byDay = focusByDay(sessions);
  // A day without any focus never counts. Otherwise a goal of 0 or less would be met on
  // every past day and the loop below would never end.
  const met = (d) => byDay[dayKey(d)] > 0 && byDay[dayKey(d)] >= goalMinutes;
  const d = new Date(today);
  if (!met(d)) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (met(d)) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

function round1(x) {
  return Math.round(x * 10) / 10;
}

const CSV_COLUMNS = [
  "started_at",
  "ended_at",
  "session_minutes",
  "focus_minutes",
  "focus_ratio",
  "away_count",
  "partial",
];

/** Sessions as CSV text (header + one row per session), for spreadsheets. */
export function sessionsToCsv(sessions) {
  const escape = (v) => {
    const s = v === undefined || v === null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = sessions.map((s) => CSV_COLUMNS.map((c) => escape(s[c])).join(","));
  return [CSV_COLUMNS.join(","), ...rows].join("\n") + "\n";
}

// USB vendor IDs used by Arduino boards and common clone USB chips.
const ARDUINO_VENDOR_IDS = ["2341", "2a03", "1a86", "0403", "10c4"];

/**
 * Pick the Arduino from a list of serial ports (as returned by SerialPort.list()).
 * Returns the port path, or null if no Arduino-looking port is found.
 */
export function pickArduinoPort(ports) {
  const match = ports.find(
    (p) =>
      ARDUINO_VENDOR_IDS.includes((p.vendorId ?? "").toLowerCase()) ||
      /arduino/i.test(p.manufacturer ?? "")
  );
  return match ? match.path : null;
}
