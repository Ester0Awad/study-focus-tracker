// Serves the dashboard at http://localhost:5173 and the saved sessions at /api/sessions.
// If there's no real data yet, it serves sample data so the dashboard still works.
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { unknownOption } from "./args.js";
import { sessionsToCsv, validSessions } from "./sessions.js";
import { DATA_FILE } from "./storage.js";

const portArg = process.argv.indexOf("--port");
const PORT = Number(portArg === -1 ? process.env.PORT || 5173 : process.argv[portArg + 1]);
const root = new URL("../", import.meta.url);
const files = {
  "/": ["dashboard/index.html", "text/html"],
  "/sessions.js": ["logger/sessions.js", "text/javascript"],
};

export const server = createServer((req, res) => {
  // Ignore the query string (?goal=60) when matching paths.
  const path = new URL(req.url, "http://localhost").pathname;
  const real = DATA_FILE;
  const dataFile = existsSync(real) ? real : new URL("dashboard/sample-sessions.json", root);
  if (path === "/api/sessions") {
    const text = readFileSync(dataFile, "utf8");
    try {
      if (!Array.isArray(JSON.parse(text))) throw new Error("not a list");
    } catch {
      res.writeHead(500, { "Content-Type": "text/plain" });
      return res.end(`Couldn't read ${real}. Check that it's valid JSON.`);
    }
    res.writeHead(200, { "Content-Type": "application/json", "X-Sample-Data": String(!existsSync(real)) });
    return res.end(text);
  }
  if (path === "/api/sessions.csv") {
    let csv;
    try {
      const sessions = JSON.parse(readFileSync(dataFile, "utf8"));
      if (!Array.isArray(sessions)) throw new Error("not a list");
      csv = sessionsToCsv(validSessions(sessions));
    } catch {
      // A half-written or hand-edited file shouldn't crash the server.
      res.writeHead(500, { "Content-Type": "text/plain" });
      return res.end(`Couldn't read ${real}. Check that it's valid JSON.`);
    }
    res.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="study-sessions.csv"',
    });
    return res.end(csv);
  }
  const match = files[path];
  if (!match) {
    res.writeHead(404);
    return res.end("Not found");
  }
  res.writeHead(200, { "Content-Type": match[1] });
  res.end(readFileSync(new URL(match[0], root)));
});

// Start listening only when run directly (tests import `server` instead).
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    console.log(`Usage: npm run dashboard -- [options]

  --port N    serve on port N instead of 5173 (or set PORT)
  --help      show this help`);
    process.exit(0);
  }
  const unknown = unknownOption(process.argv.slice(2), { withValue: ["--port"] });
  if (unknown !== undefined) {
    console.error(`Unknown option: ${unknown}. Run npm run dashboard -- --help to see the options.`);
    process.exit(1);
  }
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    console.error("--port needs a number from 1 to 65535, e.g. --port 8080");
    process.exit(1);
  }
  server.on("error", (err) => {
    if (err.code !== "EADDRINUSE") throw err;
    console.error(`Port ${PORT} is already in use (is the dashboard already running?). Try: npm run dashboard -- --port ${PORT + 1}`);
    process.exit(1);
  });
  server.listen(PORT, () => console.log(`Dashboard: http://localhost:${PORT}`));
}
