// End-to-end: run the real command-line tools against a temporary data file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("..", import.meta.url));
const dataFile = join(mkdtempSync(join(tmpdir(), "focus-cli-")), "sessions.json");
const run = (...args) =>
  execFileSync(process.execPath, args, { cwd: dir, encoding: "utf8", env: { ...process.env, FOCUS_DATA_FILE: dataFile } });

test("logger --replay saves the sample session", () => {
  const out = run("index.js", "--replay", "sample-events.txt");
  assert.match(out, /Saved session: 44\.9 focus min of 50 min \(90%\)/);
  const sessions = JSON.parse(readFileSync(dataFile, "utf8"));
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].away_count, 1);
});

test("summary and export-csv read the same file", () => {
  assert.match(run("summary.js"), /Longest session: 45m focus/);
  run("export-csv.js");
  const csv = readFileSync(dataFile.replace(/\.json$/, ".csv"), "utf8");
  assert.equal(csv.trim().split("\n").length, 2);
});

test("--help prints usage", () => {
  assert.match(run("index.js", "--help"), /Usage:/);
});

test("summary --json prints machine-readable stats", () => {
  const stats = JSON.parse(run("summary.js", "--json"));
  assert.equal(stats.sessions, 1);
  assert.equal(stats.longest_session_minutes, 44.9);
  assert.equal(typeof stats.focus_by_day, "object");
});

test("summary --goal changes the streak goal", () => {
  assert.match(run("summary.js", "--goal", "45"), /Streak: 0 days with 45\+ minutes/);
  assert.match(run("summary.js", "--goal", "40"), /Streak: 1 day with 40\+ minutes/);
  assert.equal(JSON.parse(run("summary.js", "--json", "--goal", "40")).streak_goal_minutes, 40);
});
