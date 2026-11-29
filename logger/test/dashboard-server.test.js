import { test, after } from "node:test";
import assert from "node:assert/strict";
import { server } from "../dashboard-server.js";

await new Promise((resolve) => server.listen(0, resolve));
const base = `http://localhost:${server.address().port}`;
after(() => server.close());

test("serves the dashboard, also with a query string", async () => {
  for (const url of ["/", "/?goal=60", "/?goal=45&week=300"]) {
    const res = await fetch(base + url);
    assert.equal(res.status, 200, url);
    assert.match(await res.text(), /Study Focus/);
  }
});

test("serves sessions as JSON", async () => {
  const res = await fetch(base + "/api/sessions");
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(await res.json()));
});

test("unknown paths are 404", async () => {
  assert.equal((await fetch(base + "/nope")).status, 404);
});

test("serves sessions as a CSV download", async () => {
  const res = await fetch(base + "/api/sessions.csv");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-disposition"), /study-sessions\.csv/);
  assert.match(await res.text(), /^started_at,ended_at,/);
});
