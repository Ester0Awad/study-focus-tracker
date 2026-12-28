// End-to-end: run the real command-line tools against a temporary data file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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
  const summary = run("summary.js");
  assert.match(summary, /Longest session: 45m focus/);
  assert.match(summary, /Today: 45m focus/);
  assert.match(run("export-csv.js"), /Wrote 1 session to /);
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

test("summary names the missing data file", () => {
  const missing = join(tmpdir(), "focus-cli-missing", "sessions.json");
  const result = spawnSync(process.execPath, ["summary.js"], {
    cwd: dir, encoding: "utf8", env: { ...process.env, FOCUS_DATA_FILE: missing },
  });
  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes(missing));
});

test("summary counts from today, so old sessions don't keep a streak alive", () => {
  const oldFile = join(mkdtempSync(join(tmpdir(), "focus-cli-old-")), "sessions.json");
  const start = new Date();
  start.setDate(start.getDate() - 3);
  start.setHours(15, 0, 0, 0);
  const end = new Date(start.getTime() + 50 * 60000);
  writeFileSync(oldFile, JSON.stringify([{ started_at: start.toISOString(), ended_at: end.toISOString(),
    session_minutes: 50, focus_minutes: 45, focus_ratio: 0.9, away_count: 0 }]));
  const out = execFileSync(process.execPath, ["summary.js", "--days", "2"], {
    cwd: dir, encoding: "utf8", env: { ...process.env, FOCUS_DATA_FILE: oldFile },
  });
  assert.match(out, /Total: 0h 0m/);
  assert.match(out, /Streak: 0 days/);
});

test("summary and export-csv explain a broken data file instead of crashing", () => {
  const bad = join(mkdtempSync(join(tmpdir(), "focus-cli-bad-")), "sessions.json");
  writeFileSync(bad, "[{ not json");
  for (const script of ["summary.js", "export-csv.js"]) {
    const result = spawnSync(process.execPath, [script], {
      cwd: dir, encoding: "utf8", env: { ...process.env, FOCUS_DATA_FILE: bad },
    });
    assert.equal(result.status, 1, script);
    assert.match(result.stderr, /valid JSON/, script);
  }
});

test("summary and export-csv reject a data file that isn't a list of sessions", () => {
  const bad = join(mkdtempSync(join(tmpdir(), "focus-cli-obj-")), "sessions.json");
  writeFileSync(bad, "{}");
  for (const script of ["summary.js", "export-csv.js"]) {
    const result = spawnSync(process.execPath, [script], {
      cwd: dir, encoding: "utf8", env: { ...process.env, FOCUS_DATA_FILE: bad },
    });
    assert.equal(result.status, 1, script);
    assert.match(result.stderr, /Couldn't read/, script);
    assert.doesNotMatch(result.stderr, /^\s+at /m, script);
  }
});

test("summary --help lists the options and exits 0", () => {
  const result = spawnSync(process.execPath, ["summary.js", "--help"], { cwd: dir, encoding: "utf8" });
  assert.equal(result.status, 0);
  for (const flag of ["--days", "--weeks", "--goal", "--sample", "--json"]) {
    assert.match(result.stdout, new RegExp(flag));
  }
});

test("export-csv --out writes to the chosen file", () => {
  const out = join(mkdtempSync(join(tmpdir(), "focus-out-")), "mine.csv");
  assert.match(run("export-csv.js", "--out", out), /Wrote 1 session to .*mine\.csv/);
  assert.equal(readFileSync(out, "utf8").trim().split("\n").length, 2);
  const missing = spawnSync(process.execPath, ["export-csv.js", "--out"], {
    cwd: dir, encoding: "utf8", env: { ...process.env, FOCUS_DATA_FILE: dataFile },
  });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /--out needs a file name/);
});

test("dashboard server: --help, --port validation, and --port serves the page", async () => {
  const help = spawnSync(process.execPath, ["dashboard-server.js", "--help"], { cwd: dir, encoding: "utf8", timeout: 5000 });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--port N/);
  const bad = spawnSync(process.execPath, ["dashboard-server.js", "--port", "abc"], { cwd: dir, encoding: "utf8", timeout: 5000 });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /--port needs a number/);

  const { spawn } = await import("node:child_process");
  const port = 20000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ["dashboard-server.js", "--port", String(port)], {
    cwd: dir, env: { ...process.env, FOCUS_DATA_FILE: dataFile },
  });
  try {
    await new Promise((resolve, reject) => {
      child.stdout.on("data", (d) => String(d).includes(`localhost:${port}`) && resolve());
      child.on("exit", () => reject(new Error("server exited early")));
    });
    assert.equal((await fetch(`http://localhost:${port}/`)).status, 200);
  } finally {
    child.kill();
  }
});

test("export-csv --help explains --out, exits 0 and writes nothing", () => {
  const missing = join(mkdtempSync(join(tmpdir(), "focus-help-")), "sessions.json");
  const result = spawnSync(process.execPath, ["export-csv.js", "--help"], {
    cwd: dir, encoding: "utf8", timeout: 5000, env: { ...process.env, FOCUS_DATA_FILE: missing },
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /--out FILE/);
  assert.equal(existsSync(missing.replace(/\.json$/, ".csv")), false);
});

test("summary --json includes today's date and focus minutes", () => {
  const stats = JSON.parse(run("summary.js", "--sample", "--json"));
  assert.match(stats.today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(stats.today_focus_minutes, stats.focus_by_day[stats.today] ?? 0);
});

test("summary and export-csv report a mistyped option instead of ignoring it", () => {
  for (const args of [["summary.js", "--dayz", "3"], ["export-csv.js", "--output", "x.csv"]]) {
    const result = spawnSync(process.execPath, args, {
      cwd: dir, encoding: "utf8", timeout: 5000, env: { ...process.env, FOCUS_DATA_FILE: dataFile },
    });
    assert.equal(result.status, 1, args[0]);
    assert.match(result.stderr, new RegExp(`Unknown option: ${args[1]}`));
  }
  assert.match(run("summary.js", "--days", "3", "--goal", "45"), /last 3 days/);
});

test("logger --replay and the dashboard explain bad arguments instead of crashing or ignoring them", () => {
  for (const [args, message] of [
    [["index.js", "--replay"], /--replay needs a file/],
    [["index.js", "--replay", "nope.txt"], /Can't find nope\.txt/],
    [["dashboard-server.js", "--prot", "8080"], /Unknown option: --prot/],
  ]) {
    const result = spawnSync(process.execPath, args, {
      cwd: dir, encoding: "utf8", timeout: 5000, env: { ...process.env, FOCUS_DATA_FILE: dataFile },
    });
    assert.equal(result.status, 1, args.join(" "));
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /^\s+at /m);
  }
});

test("summary --json prints valid JSON when no sessions are recorded yet", () => {
  const empty = join(mkdtempSync(join(tmpdir(), "focus-empty-")), "sessions.json");
  writeFileSync(empty, "[]");
  const result = spawnSync(process.execPath, ["summary.js", "--json"], {
    cwd: dir, encoding: "utf8", timeout: 5000, env: { ...process.env, FOCUS_DATA_FILE: empty },
  });
  assert.equal(result.status, 0);
  const stats = JSON.parse(result.stdout);
  assert.equal(stats.sessions, 0);
  assert.equal(stats.total_focus_minutes, 0);
  assert.equal(stats.streak_days, 0);
});

test("export-csv --out explains a missing folder or a folder path", () => {
  const folder = mkdtempSync(join(tmpdir(), "focus-out-"));
  const data = join(folder, "sessions.json");
  writeFileSync(data, "[]");
  for (const [out, message] of [
    [join(folder, "nope", "focus.csv"), /that folder doesn't exist/],
    [folder, /that's a folder/],
  ]) {
    const result = spawnSync(process.execPath, ["export-csv.js", "--out", out], {
      cwd: dir, encoding: "utf8", timeout: 5000, env: { ...process.env, FOCUS_DATA_FILE: data },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /^\s+at /m);
  }
});

test("logger reports a mistyped option instead of treating it as a serial port", () => {
  const result = spawnSync(process.execPath, ["index.js", "--reply", "sample-events.txt"], {
    cwd: dir, encoding: "utf8", timeout: 5000, env: { ...process.env, FOCUS_DATA_FILE: dataFile },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unknown option: --reply/);
  assert.doesNotMatch(result.stdout, /Listening on/);
});

test("logger --replay explains when it's given a folder", () => {
  const result = spawnSync(process.execPath, ["index.js", "--replay", "test"], {
    cwd: dir, encoding: "utf8", timeout: 5000, env: { ...process.env, FOCUS_DATA_FILE: dataFile },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /test is a folder/);
  assert.doesNotMatch(result.stderr, /^\s+at /m);
});

test("summary skips broken entries, says so, and keeps --json valid", () => {
  const file = join(mkdtempSync(join(tmpdir(), "focus-mixed-")), "sessions.json");
  writeFileSync(file, JSON.stringify([null, { started_at: "2026-12-01T15:00:00.000Z", focus_minutes: 40 }, { started_at: "oops" }]));
  const result = spawnSync(process.execPath, ["summary.js", "--json"], {
    cwd: dir, encoding: "utf8", timeout: 5000, env: { ...process.env, FOCUS_DATA_FILE: file },
  });
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).sessions, 1);
  assert.match(result.stderr, /Skipped 2 entries/);
});

test("export-csv skips broken entries and says so", () => {
  const file = join(mkdtempSync(join(tmpdir(), "focus-mixed-")), "sessions.json");
  writeFileSync(file, JSON.stringify([null, { started_at: "2026-12-01T15:00:00.000Z", focus_minutes: 40 }]));
  const result = spawnSync(process.execPath, ["export-csv.js"], {
    cwd: dir, encoding: "utf8", timeout: 5000, env: { ...process.env, FOCUS_DATA_FILE: file },
  });
  assert.equal(result.status, 0);
  assert.match(result.stderr, /Skipped 1 entry/);
  assert.match(result.stdout, /Wrote 1 session /);
  assert.equal(readFileSync(file.replace(/\.json$/, ".csv"), "utf8").trim().split("\n").length, 2);
});

test("logger explains when the serial port can't be opened", () => {
  const result = spawnSync(process.execPath, ["index.js", "/dev/tty.not-a-real-port"], {
    cwd: dir, encoding: "utf8", timeout: 5000, env: { ...process.env, FOCUS_DATA_FILE: dataFile },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Problem with \/dev\/tty\.not-a-real-port/);
  assert.match(result.stderr, /plugged in/);
  assert.doesNotMatch(result.stdout, /Listening on/);
  assert.doesNotMatch(result.stderr, /^\s+at /m);
});
