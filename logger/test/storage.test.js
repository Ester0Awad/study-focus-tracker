import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendSession, loadSessions } from "../storage.js";

const tempFile = () => join(mkdtempSync(join(tmpdir(), "focus-")), "sessions.json");

test("appendSession creates the file and adds sessions in order", () => {
  const file = tempFile();
  assert.deepEqual(loadSessions(file), []);
  appendSession({ focus_minutes: 10 }, file);
  appendSession({ focus_minutes: 20 }, file);
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), [{ focus_minutes: 10 }, { focus_minutes: 20 }]);
});

test("a corrupted file is backed up instead of crashing", (t) => {
  t.mock.method(console, "warn", () => {});
  const file = tempFile();
  writeFileSync(file, '[{"focus_minutes": 10}, {"focus_min');
  assert.deepEqual(loadSessions(file), []);
  const names = readdirSync(join(file, ".."));
  assert.ok(names.some((n) => n.startsWith("sessions.json.bad-")), names.join(", "));
  appendSession({ focus_minutes: 5 }, file);
  assert.deepEqual(loadSessions(file), [{ focus_minutes: 5 }]);
});
