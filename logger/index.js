// Reads events from the Arduino over USB serial and appends finished sessions
// to data/sessions.json.
//
// Usage:
//   npm start                               (finds the Arduino automatically)
//   npm start -- /dev/tty.usbmodem1101      (macOS; see `ls /dev/tty.usb*`)
//   npm start -- COM3                       (Windows)
//   npm start -- --replay sample-events.txt (no hardware: replay recorded lines)

import { appendSession, loadSessions } from "./storage.js";
import { createInterface } from "node:readline";
import { createReadStream, existsSync, statSync } from "node:fs";
import { dayKey, focusByDay, parseLine, pickArduinoPort, SessionTracker, studyStreak, validSessions } from "./sessions.js";

function saveSession(session) {
  appendSession(session);
  console.log(
    `Saved session: ${session.focus_minutes} focus min of ${session.session_minutes} min (${Math.round(session.focus_ratio * 100)}%)`
  );
}

async function openLines(args) {
  if (args[0] === "--replay") {
    if (!args[1]) {
      console.error("--replay needs a file, e.g. --replay sample-events.txt");
      process.exit(1);
    }
    if (!existsSync(args[1])) {
      console.error(`Can't find ${args[1]}. Check the file name, or try: npm start -- --replay sample-events.txt`);
      process.exit(1);
    }
    if (statSync(args[1]).isDirectory()) {
      console.error(`${args[1]} is a folder. --replay needs a file, e.g. --replay sample-events.txt`);
      process.exit(1);
    }
    return createInterface({ input: createReadStream(args[1]) });
  }
  // Port names never start with "-", so this is a mistyped option, not a port.
  if (args[0]?.startsWith("-")) {
    console.error(`Unknown option: ${args[0]}. Run npm start -- --help to see the options.`);
    process.exit(1);
  }
  const { SerialPort } = await import("serialport");
  const { ReadlineParser } = await import("@serialport/parser-readline");
  const path = args[0] ?? pickArduinoPort(await SerialPort.list());
  if (!path) {
    console.error("No Arduino found. Plug it in, or pass the port: npm start -- <serial port>");
    console.error("(Or try without hardware: npm start -- --replay sample-events.txt)");
    process.exit(1);
  }
  const port = new SerialPort({ path, baudRate: 115200 });
  port.on("open", () => console.log(`Listening on ${path}... (type s + Enter to start/stop a session)`));
  port.on("error", (err) => {
    console.error(`Problem with ${path}: ${err.message}`);
    console.error("Check that the board is plugged in and that the Arduino IDE's Serial Monitor is closed.");
    savePartial();
    process.exit(1);
  });
  // The board was unplugged: save the running session and stop, instead of waiting forever.
  port.on("close", () => {
    console.error(`\nLost the connection to ${path}. Plug the board back in and run npm start again.`);
    savePartial();
    process.exit(1);
  });
  // Forward "s" typed here to the board, which starts/stops a session like the button.
  createInterface({ input: process.stdin }).on("line", (line) => {
    if (line.trim().toLowerCase() === "s") port.write("s");
  });
  return port.pipe(new ReadlineParser({ delimiter: "\n" }));
}

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`Usage:
  npm start                               find the Arduino automatically
                                          (then type s + Enter to start/stop a session)
  npm start -- <port>                     use a specific serial port (e.g. /dev/tty.usbmodem1101, COM3)
  npm start -- --replay <file>            replay recorded events without hardware

Sessions are saved to data/sessions.json (set FOCUS_DATA_FILE to change). See also: npm run dashboard, npm run summary.`);
  process.exit(0);
}

const tracker = new SessionTracker();

// If the logger stops during a session, keep what was recorded so far instead of losing it.
function savePartial() {
  const partial = tracker.flush();
  if (partial) {
    console.log("\nStopped during a session; saving it as partial.");
    saveSession(partial);
  }
}

process.on("SIGINT", () => {
  savePartial();
  const all = validSessions(loadSessions());
  const today = focusByDay(all)[dayKey(new Date())] ?? 0;
  const streak = studyStreak(all);
  console.log(`\nFocus today: ${Math.round(today)} min. Streak: ${streak} ${streak === 1 ? "day" : "days"}. See you next session!`);
  process.exit(0);
});
const lines = await openLines(process.argv.slice(2));
lines.on("line", handle); // readline interface
lines.on("data", handle); // serialport parser

function handle(line) {
  const event = parseLine(String(line));
  if (!event) return;
  if (event.event === "distance") return; // debug readings from DEBUG_DISTANCE
  if (event.event === "status") {
    // Sent every minute during a session: show progress so far.
    const min = (ms) => Math.round((ms ?? 0) / 60000);
    console.log(`status: ${min(event.focus_ms)} min focus of ${min(event.session_ms)} min`);
  } else if (event.event === "sensor_error") {
    console.warn("sensor_error: no echo from the distance sensor for 5 s. Check the TRIG (D9) and ECHO (D10) wires.");
  } else if (event.event === "boot") {
    console.log(`boot (firmware ${event.fw ?? "unknown"})`);
  } else {
    console.log(event.event);
  }
  const session = tracker.handle(event);
  if (event.event === "boot" && tracker.lostSession) {
    console.warn("The board restarted during a session, so that session wasn't saved. Check the USB cable.");
  }
  if (session) saveSession(session);
}
