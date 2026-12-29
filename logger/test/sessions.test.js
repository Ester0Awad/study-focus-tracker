import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLine, SessionTracker, focusByDay, studyStreak, pickArduinoPort, focusByWeek, personalBests, focusByHour, sortByStart, formatHM, validSessions, parseGoal } from "../sessions.js";

test("parseLine reads JSON events and ignores noise", () => {
  assert.deepEqual(parseLine('{"event":"present","ms":10}\r'), { event: "present", ms: 10 });
  assert.equal(parseLine("garbage"), null);
  assert.equal(parseLine("{not json"), null);
  assert.equal(parseLine('{"no_event":1}'), null);
});

test("a full session produces focus minutes and away count", () => {
  const t = new SessionTracker();
  const start = new Date("2026-11-23T20:00:00");
  assert.equal(t.handle({ event: "session_start" }, start), null);
  t.handle({ event: "present" });
  t.handle({ event: "away" });
  t.handle({ event: "present" });
  const s = t.handle(
    { event: "session_end", focus_ms: 2696780, session_ms: 3000000 },
    new Date("2026-11-23T20:50:00")
  );
  assert.equal(s.session_minutes, 50);
  assert.equal(s.focus_minutes, 44.9);
  assert.equal(s.focus_ratio, 0.9);
  assert.equal(s.away_count, 1);
  assert.equal(s.started_at, start.toISOString());
});

test("session_end without a start is ignored", () => {
  assert.equal(new SessionTracker().handle({ event: "session_end", focus_ms: 1, session_ms: 1 }), null);
});

test("a reboot drops the running session", () => {
  const t = new SessionTracker();
  t.handle({ event: "session_start" });
  t.handle({ event: "boot" });
  assert.equal(t.handle({ event: "session_end", focus_ms: 1000, session_ms: 1000 }), null);
});

test("focusByDay sums focus minutes per local day", () => {
  const days = focusByDay([
    { started_at: new Date("2026-11-22T10:00:00").toISOString(), focus_minutes: 30 },
    { started_at: new Date("2026-11-22T15:00:00").toISOString(), focus_minutes: 15.5 },
    { started_at: new Date("2026-11-23T09:00:00").toISOString(), focus_minutes: 40 },
  ]);
  assert.deepEqual(days, { "2026-11-22": 45.5, "2026-11-23": 40 });
});

test("sessionsToCsv writes a header and one row per session", async () => {
  const { sessionsToCsv } = await import("../sessions.js");
  const csv = sessionsToCsv([
    {
      started_at: "2026-11-24T20:00:00.000Z",
      ended_at: "2026-11-24T20:50:00.000Z",
      session_minutes: 50,
      focus_minutes: 44.9,
      focus_ratio: 0.9,
      away_count: 1,
    },
  ]);
  assert.equal(
    csv,
    "started_at,ended_at,session_minutes,focus_minutes,focus_ratio,away_count,partial\n" +
      "2026-11-24T20:00:00.000Z,2026-11-24T20:50:00.000Z,50,44.9,0.9,1,\n"
  );
});

test("sessionsToCsv with no sessions is just the header", async () => {
  const { sessionsToCsv } = await import("../sessions.js");
  assert.equal(sessionsToCsv([]).split("\n")[1], "");
});

const day = (date, focus_minutes) => ({ started_at: `${date}T20:00:00`, focus_minutes });

test("studyStreak counts consecutive days that meet the goal", () => {
  const sessions = [day("2026-11-22", 45), day("2026-11-24", 40), day("2026-11-25", 20), day("2026-11-25", 15), day("2026-11-26", 60)];
  // 24th, 25th (20 + 15 = 35) and 26th meet 30 minutes; the 23rd breaks the chain.
  assert.equal(studyStreak(sessions, new Date("2026-11-26T22:00:00")), 3);
});

test("studyStreak keeps yesterday's streak until today is over", () => {
  const sessions = [day("2026-11-24", 40), day("2026-11-25", 50)];
  assert.equal(studyStreak(sessions, new Date("2026-11-26T09:00:00")), 2);
  assert.equal(studyStreak(sessions, new Date("2026-11-27T09:00:00")), 0);
});

test("studyStreak respects a custom goal", () => {
  const sessions = [day("2026-11-25", 40), day("2026-11-26", 40)];
  assert.equal(studyStreak(sessions, new Date("2026-11-26T22:00:00"), 60), 0);
});

test("pickArduinoPort finds the Arduino among other serial ports", () => {
  const ports = [
    { path: "/dev/tty.Bluetooth-Incoming-Port" },
    { path: "/dev/tty.usbmodem1101", vendorId: "2341", manufacturer: "Arduino (www.arduino.cc)" },
  ];
  assert.equal(pickArduinoPort(ports), "/dev/tty.usbmodem1101");
  assert.equal(pickArduinoPort([{ path: "COM5", vendorId: "1A86" }]), "COM5"); // CH340 clone
  assert.equal(pickArduinoPort([{ path: "/dev/tty.Bluetooth-Incoming-Port" }]), null);
});

test("focusByWeek groups sessions into Monday-to-Sunday weeks", () => {
  const sessions = [
    day("2026-11-22", 30), // Sunday: belongs to the week of Mon Nov 16
    day("2026-11-23", 40), // Monday
    day("2026-11-27", 25.5), // Friday, same week
    day("2026-11-29", 10), // Sunday, same week
  ];
  assert.deepEqual(focusByWeek(sessions), { "2026-11-16": 30, "2026-11-23": 75.5 });
});

test("sessions shorter than a minute are ignored (accidental button presses)", () => {
  const t = new SessionTracker();
  t.handle({ event: "session_start" });
  assert.equal(t.handle({ event: "session_end", focus_ms: 2000, session_ms: 4000 }), null);
  const t2 = new SessionTracker({ minMinutes: 0 });
  t2.handle({ event: "session_start" });
  assert.notEqual(t2.handle({ event: "session_end", focus_ms: 2000, session_ms: 4000 }), null);
});

test("personalBests finds the longest session and the best day", () => {
  const sessions = [day("2026-11-27", 50), day("2026-11-28", 30), day("2026-11-28", 40)];
  const { longestSession, bestDay } = personalBests(sessions);
  assert.equal(longestSession.focus_minutes, 50);
  assert.deepEqual(bestDay, { day: "2026-11-28", minutes: 70 });
  assert.deepEqual(personalBests([]), { longestSession: null, bestDay: null });
});

test("focusByHour adds up focus by the hour a session started", () => {
  const sessions = [
    { started_at: "2026-11-30T09:15:00", focus_minutes: 40 },
    { started_at: "2026-12-01T09:50:00", focus_minutes: 20.5 },
    { started_at: "2026-12-01T21:00:00", focus_minutes: 30 },
  ];
  const hours = focusByHour(sessions);
  assert.equal(hours.length, 24);
  assert.equal(hours[9], 60.5);
  assert.equal(hours[21], 30);
  assert.equal(hours[0], 0);
});

test("a reboot during a session is flagged as a lost session", () => {
  const t = new SessionTracker();
  t.handle({ event: "boot" });
  assert.equal(t.lostSession, false);
  t.handle({ event: "session_start" });
  t.handle({ event: "boot" });
  assert.equal(t.lostSession, true);
});

test("sortByStart orders sessions oldest first without changing the input", () => {
  const input = [day("2026-11-23", 1), { started_at: "2026-11-23T11:00:00", focus_minutes: 2 }, day("2026-11-21", 3)];
  const sorted = sortByStart(input);
  assert.deepEqual(sorted.map((s) => s.focus_minutes), [3, 2, 1]);
  assert.equal(input[0].focus_minutes, 1);
});

test("flush saves a running session as partial, using the latest totals", () => {
  const t = new SessionTracker();
  t.handle({ event: "session_start", session_ms: 0, focus_ms: 0 }, new Date("2026-12-05T10:00:00"));
  t.handle({ event: "status", focus_ms: 1500000, session_ms: 1800000 });
  const s = t.flush(new Date("2026-12-05T10:31:00"));
  assert.equal(s.partial, true);
  assert.equal(s.focus_minutes, 25);
  assert.equal(s.session_minutes, 30);
  assert.equal("lastTotals" in s, false);
  assert.equal(t.flush(), null); // nothing left to save
});

test("flush with no running session returns null", () => {
  assert.equal(new SessionTracker().flush(), null);
});

test("sessionsToCsv marks partial sessions", async () => {
  const { sessionsToCsv } = await import("../sessions.js");
  const row = sessionsToCsv([{ started_at: "x", focus_minutes: 1, partial: true }]).split("\n")[1];
  assert.ok(row.endsWith(",true"), row);
});

test("formatHM never shows 60 minutes", () => {
  assert.equal(formatHM(119.7), "2h  0m");
  assert.equal(formatHM(90), "1h 30m");
  assert.equal(formatHM(5.4), "0h  5m");
});

test("validSessions keeps real sessions and drops broken entries", () => {
  const good = { started_at: "2026-12-01T15:00:00.000Z", focus_minutes: 0 };
  const broken = [null, 5, "x", {}, { started_at: "oops", focus_minutes: 5 }, { started_at: null, focus_minutes: 5 }, { started_at: good.started_at }];
  assert.deepEqual(validSessions([broken[0], good, ...broken.slice(1)]), [good]);
});

test("studyStreak ends when the goal is zero or negative", { timeout: 5000 }, () => {
  const today = new Date(2026, 11, 10, 12);
  const sessions = [{ started_at: today.toISOString(), focus_minutes: 5 }];
  for (const goal of [0, -5]) {
    assert.equal(studyStreak(sessions, today, goal), 1);
    assert.equal(studyStreak([], today, goal), 0);
  }
});

test("parseGoal falls back unless the text is a positive number", () => {
  assert.equal(parseGoal("45", 30), 45);
  for (const text of [null, "", "abc", "0", "-5", "Infinity"]) assert.equal(parseGoal(text, 30), 30, String(text));
});
