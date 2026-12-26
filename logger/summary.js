// Prints a quick text summary of the last few days, without opening the dashboard.
// Usage: npm run summary              (your sessions, last 7 days)
//        npm run summary -- --days 14 (a different number of days)
//        npm run summary -- --sample   (the dashboard's sample data)
//        npm run summary -- --weeks    (totals per week instead of per day)
//        npm run summary -- --json     (machine-readable stats for other scripts)
//        npm run summary -- --goal 45  (daily minutes that count toward the streak; default 30)
import { existsSync, readFileSync } from "node:fs";
import { unknownOption } from "./args.js";
import { DATA_FILE } from "./storage.js";
import { formatHM, sortByStart, dayKey, focusByDay, focusByHour, focusByWeek, personalBests, studyStreak, validSessions } from "./sessions.js";

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`Usage: npm run summary -- [options]

  --days N    show the last N days (default 7)
  --weeks     totals per week instead of per day
  --goal N    daily minutes that count toward the streak (default 30)
  --sample    use the dashboard's sample data
  --json      print stats as JSON
  --help      show this help`);
  process.exit(0);
}

const unknown = unknownOption(process.argv.slice(2), {
  flags: ["--weeks", "--sample", "--json"],
  withValue: ["--days", "--goal"],
});
if (unknown !== undefined) {
  console.error(`Unknown option: ${unknown}. Run npm run summary -- --help to see the options.`);
  process.exit(1);
}

const file = process.argv.includes("--sample")
  ? new URL("../dashboard/sample-sessions.json", import.meta.url)
  : DATA_FILE;

if (!existsSync(file)) {
  console.error(`No sessions file yet (${file}). Record a session with the logger, or try --sample.`);
  process.exit(1);
}

const daysArg = process.argv.indexOf("--days");
const numDays = daysArg === -1 ? 7 : Number(process.argv[daysArg + 1]);
if (!Number.isInteger(numDays) || numDays < 1) {
  console.error("--days needs a whole number, e.g. --days 14");
  process.exit(1);
}

const goalArg = process.argv.indexOf("--goal");
const goal = goalArg === -1 ? 30 : Number(process.argv[goalArg + 1]);
if (!(goal > 0)) {
  console.error("--goal needs a number of minutes, e.g. --goal 45");
  process.exit(1);
}

const isSample = process.argv.includes("--sample");
let parsed;
try {
  parsed = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(parsed)) throw new Error("not a list");
} catch {
  console.error(`Couldn't read ${file}. Check that it's valid JSON.`);
  process.exit(1);
}
const sessions = sortByStart(validSessions(parsed));
const skipped = parsed.length - sessions.length;
if (skipped > 0) {
  // On stderr, so --json output stays valid.
  console.error(`Skipped ${skipped} ${skipped === 1 ? "entry" : "entries"} in ${file} without a valid start time and focus minutes.`);
}
// --json always prints JSON, so scripts can parse it before the first session too.
if (sessions.length === 0 && !process.argv.includes("--json")) {
  console.log("No sessions recorded yet. Press the button on the tracker to start one!");
  process.exit(0);
}
// Count back from the real today; the sample data is anchored to its last session.
const today = isSample ? new Date(sessions.at(-1).started_at) : new Date();
if (process.argv.includes("--json")) {
  const { longestSession, bestDay } = personalBests(sessions);
  const json = {
    sessions: sessions.length,
    today: dayKey(today),
    today_focus_minutes: Math.round((focusByDay(sessions)[dayKey(today)] ?? 0) * 10) / 10,
    total_focus_minutes: Math.round(sessions.reduce((t, s) => t + s.focus_minutes, 0) * 10) / 10,
    streak_days: studyStreak(sessions, today, goal),
    streak_goal_minutes: goal,
    longest_session_minutes: longestSession?.focus_minutes ?? 0,
    best_day: bestDay,
    focus_by_day: focusByDay(sessions),
    focus_by_week: focusByWeek(sessions),
  };
  console.log(JSON.stringify(json, null, 2));
  process.exit(0);
}
if (process.argv.includes("--weeks")) {
  const weeks = Object.entries(focusByWeek(sessions)).sort();
  console.log("Focus per week (starting Monday)\n");
  for (const [monday, mins] of weeks.slice(-8)) {
    console.log(`${monday}  ${formatHM(mins)}`);
  }
  process.exit(0);
}

const byDay = focusByDay(sessions);
const end = today;
const max = Math.max(60, ...Object.values(byDay));

let total = 0;
console.log(`Today: ${Math.round(byDay[dayKey(today)] ?? 0)}m focus\n`);
console.log(`Focus minutes, last ${numDays} days\n`);
for (let i = numDays - 1; i >= 0; i--) {
  const d = new Date(end);
  d.setDate(d.getDate() - i);
  const mins = byDay[dayKey(d)] ?? 0;
  total += mins;
  const label = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  console.log(`${label.padEnd(12)} ${"█".repeat(Math.round((mins / max) * 30)).padEnd(30)} ${Math.round(mins)}m`);
}
console.log(`\nTotal: ${formatHM(total).replace(/  /, " ")}`);
const streak = studyStreak(sessions, end, goal);
console.log(`Streak: ${streak} ${streak === 1 ? "day" : "days"} with ${goal}+ minutes`);

const { longestSession, bestDay } = personalBests(sessions);
if (longestSession) {
  console.log(`Longest session: ${Math.round(longestSession.focus_minutes)}m focus`);
  console.log(`Best day: ${Math.round(bestDay.minutes)}m on ${bestDay.day}`);
}

const hours = focusByHour(sessions);
const bestHour = hours.indexOf(Math.max(...hours));
const ampm = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
console.log(`Best time to study: sessions starting ${ampm(bestHour)}-${ampm((bestHour + 1) % 24)}`);
