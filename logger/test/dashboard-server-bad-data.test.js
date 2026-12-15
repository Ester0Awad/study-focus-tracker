// The dashboard server should answer with an error, not crash, when the data file is broken.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const file = join(mkdtempSync(join(tmpdir(), "focus-bad-")), "sessions.json");
writeFileSync(file, "[{ not json");
process.env.FOCUS_DATA_FILE = file; // must be set before the server module loads
const { server } = await import("../dashboard-server.js");

await new Promise((resolve) => server.listen(0, resolve));
const base = `http://localhost:${server.address().port}`;
after(() => server.close());

test("CSV download of a broken data file is a 500, and the server keeps running", async () => {
  const res = await fetch(base + "/api/sessions.csv");
  assert.equal(res.status, 500);
  assert.match(await res.text(), /valid JSON/);
  assert.equal((await fetch(base + "/")).status, 200);
});

test("CSV download is a 500 when the data file isn't a list of sessions", async () => {
  writeFileSync(file, "{}");
  const res = await fetch(base + "/api/sessions.csv");
  assert.equal(res.status, 500);
  assert.match(await res.text(), /Couldn't read/);
});
