// Reading and writing data/sessions.json.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Set FOCUS_DATA_FILE to save sessions somewhere else (e.g. a synced folder).
export const DATA_FILE =
  process.env.FOCUS_DATA_FILE || fileURLToPath(new URL("../data/sessions.json", import.meta.url));

/**
 * Load saved sessions. If the file is corrupted (e.g. the laptop died mid-write),
 * move it aside to sessions.json.bad-<time> and start fresh instead of crashing.
 */
export function loadSessions(file = DATA_FILE) {
  if (!existsSync(file)) return [];
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    if (Array.isArray(data)) return data;
  } catch {
    // fall through
  }
  const backup = `${file}.bad-${Date.now()}`;
  renameSync(file, backup);
  console.warn(`${file} was unreadable; moved it to ${backup} and started a new file.`);
  return [];
}

/** Append one session and save. Writes to a temp file first so a crash can't leave half a file. */
export function appendSession(session, file = DATA_FILE) {
  mkdirSync(dirname(file), { recursive: true });
  const sessions = loadSessions(file);
  sessions.push(session);
  writeFileSync(`${file}.tmp`, JSON.stringify(sessions, null, 2) + "\n");
  renameSync(`${file}.tmp`, file);
  return sessions;
}
