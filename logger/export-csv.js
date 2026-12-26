// Writes data/sessions.csv from data/sessions.json so sessions can be opened
// in Excel / Google Sheets.  Usage: npm run export-csv
//                                     npm run export-csv -- --out ~/Desktop/focus.csv
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { sessionsToCsv, validSessions } from "./sessions.js";
import { unknownOption } from "./args.js";
import { DATA_FILE } from "./storage.js";

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`Usage: npm run export-csv -- [options]

Writes your sessions as a CSV file you can open in Excel or Google Sheets.

  --out FILE  where to save it (default: next to sessions.json, as sessions.csv)
  --help      show this help`);
  process.exit(0);
}

const unknown = unknownOption(process.argv.slice(2), {
  flags: [],
  withValue: ["--out"],
});
if (unknown !== undefined) {
  console.error(`Unknown option: ${unknown}. Run npm run export-csv -- --help to see the options.`);
  process.exit(1);
}

const json = DATA_FILE;
const outArg = process.argv.indexOf("--out");
if (outArg !== -1 && !process.argv[outArg + 1]) {
  console.error("--out needs a file name, e.g. --out focus.csv");
  process.exit(1);
}
const csv = outArg === -1 ? DATA_FILE.replace(/\.json$/, "") + ".csv" : process.argv[outArg + 1];

if (!existsSync(json)) {
  console.error(`No sessions file yet (${json}). Record a session with the logger first.`);
  process.exit(1);
}
let sessions;
try {
  sessions = JSON.parse(readFileSync(json, "utf8"));
  if (!Array.isArray(sessions)) throw new Error("not a list");
} catch {
  console.error(`Couldn't read ${json}. Check that it's valid JSON.`);
  process.exit(1);
}
const total = sessions.length;
sessions = validSessions(sessions);
const skipped = total - sessions.length;
if (skipped > 0) {
  console.error(`Skipped ${skipped} ${skipped === 1 ? "entry" : "entries"} in ${json} without a valid start time and focus minutes.`);
}
const text = sessionsToCsv(sessions);
try {
  writeFileSync(csv, text);
} catch (err) {
  const reason = err.code === "ENOENT" ? "that folder doesn't exist" : err.code === "EISDIR" ? "that's a folder, so add a file name" : err.message;
  console.error(`Couldn't write ${csv}: ${reason}.`);
  process.exit(1);
}
console.log(`Wrote ${sessions.length} ${sessions.length === 1 ? "session" : "sessions"} to ${csv}`);
