import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseLine, SessionTracker } from "../sessions.js";

const KNOWN = ["boot", "session_start", "present", "away", "status", "session_end", "distance", "sensor_error"];
const lines = readFileSync(new URL("../sample-events.txt", import.meta.url), "utf8").split("\n").filter((l) => l.trim());

test("every sample line is a known firmware event", () => {
  for (const line of lines) {
    const event = parseLine(line);
    assert.ok(event, `not an event: ${line}`);
    assert.ok(KNOWN.includes(event.event), `unknown event: ${event.event}`);
    assert.equal(typeof event.ms, "number", line);
  }
});

test("replaying the sample produces at least one session", () => {
  const tracker = new SessionTracker();
  const sessions = lines.map((l) => tracker.handle(parseLine(l))).filter(Boolean);
  assert.ok(sessions.length >= 1);
  assert.ok(sessions.every((s) => s.focus_minutes <= s.session_minutes));
});
