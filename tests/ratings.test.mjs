import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { parseRating } from "../src/ratings.ts";

const html = '<script type="application/ld+json">/* <![CDATA[ */' +
  JSON.stringify({ "@type": "Movie", name: "Okja", aggregateRating: { bestRating: 5, ratingValue: 3.72 } }) +
  "/* ]]> */</script>";

test("accepts matching embedded ratings and rejects mismatches, invalid scores and block pages", () => {
  assert.equal(parseRating(html, "OKJA"), 3.72);
  assert.equal(parseRating(html, "Other"), null);
  assert.equal(parseRating(html.replace("3.72", "7.1"), "Okja"), null);
  assert.equal(parseRating("<html>Blocked</html>", "Okja"), null);
});

test("worker shares requests, omits credentials and caches scores", async () => {
  const cache = {};
  const calls = [];
  let handler;
  const chrome = {
    runtime: { id: "test", onMessage: { addListener(fn) { handler = fn; } } },
    storage: { local: { get: async () => cache, set: async value => Object.assign(cache, value) } },
  };
  const fetch = async (url, options) => {
    calls.push({url, options});
    return new Response(html);
  };
  runInNewContext(readFileSync("dist-standalone/background.js", "utf8"), { chrome, fetch, AbortSignal });
  const lookup = () => new Promise(resolve =>
    handler({type: "rating", title: "Okja"}, {id: "test"}, resolve));
  assert.deepEqual(await Promise.all([lookup(), lookup()]), [3.72, 3.72]);
  assert.equal(await lookup(), 3.72);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://letterboxd.com/film/okja/");
  assert.equal(calls[0].options.credentials, "omit");
});

test("shared worker backfills film IDs, keeps offline entries and retries without uploading scores", async () => {
  const manifest = JSON.parse(readFileSync("dist/manifest.json", "utf8"));
  assert.deepEqual(manifest.host_permissions, ["http://127.0.0.1/*"]);
  const calls = [];
  const cache = { "film:okja": { title: "okja", score: 3.1 } };
  let handler, install, alarm, online = false, now = 100000;
  const chrome = {
    runtime: { id: "test", onMessage: { addListener(fn) { handler = fn; } },
      onInstalled: { addListener(fn) { install = fn; } } },
    alarms: { get: async () => true, onAlarm: { addListener(fn) { alarm = fn; } } },
    storage: { local: { get: async () => ({...cache}), set: async value => Object.assign(cache, value),
      remove: async key => { delete cache[key]; } } },
  };
  const fetch = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    if (!online) throw new Error("offline");
    return Response.json({ score: 3.72 });
  };
  runInNewContext(readFileSync("dist/background.js", "utf8"), { chrome, fetch, AbortSignal, Date: { now: () => now } });
  const lookup = () => new Promise(resolve =>
    handler({ type: "rating", title: "Okja" }, { id: "test" }, resolve));
  await install();
  now += 20000;
  assert.equal(await lookup(), 3.1);
  assert.ok(cache["queue:okja"]);
  now += 11000;
  online = true;
  alarm({ name: "ratings-sync" });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await lookup(), 3.72);
  assert.equal(cache["queue:okja"], undefined);
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.equal(call.url, "http://127.0.0.1:43127/rating");
    assert.deepEqual(call.body, { title: "okja", slug: "okja" });
  }
});

test("one unavailable film stays queued without blocking other titles", async () => {
  const cache = {};
  let handler;
  const chrome = {
    runtime: { id: "test", onMessage: { addListener(fn) { handler = fn; } }, onInstalled: { addListener() {} } },
    alarms: { get: async () => true, onAlarm: { addListener() {} } },
    storage: { local: { get: async () => ({...cache}), set: async value => Object.assign(cache, value),
      remove: async key => { delete cache[key]; } } },
  };
  let calls = 0;
  const fetch = async () => ++calls === 1 ? new Response("", { status: 503 }) : Response.json({score: 3.72});
  runInNewContext(readFileSync("dist/background.js", "utf8"), { chrome, fetch, AbortSignal });
  const lookup = title => new Promise(resolve =>
    handler({ type: "rating", title }, { id: "test" }, resolve));
  assert.match(await lookup("Unavailable"), /503/);
  assert.match(await lookup("Unavailable"), /scheduled/);
  assert.equal(await lookup("Okja"), 3.72);
  assert.equal(calls, 2);
  assert.ok(cache["queue:unavailable"].retryAt > Date.now());
});
