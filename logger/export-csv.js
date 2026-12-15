// Writes data/sessions.csv from data/sessions.json so sessions can be opened
// in Excel / Google Sheets.  Usage: npm run export-csv
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { sessionsToCsv } from "./sessions.js";
import { DATA_FILE } from "./storage.js";

const json = DATA_FILE;
const csv = DATA_FILE.replace(/\.json$/, "") + ".csv";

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
writeFileSync(csv, sessionsToCsv(sessions));
console.log(`Wrote ${sessions.length} ${sessions.length === 1 ? "session" : "sessions"} to ${csv}`);
