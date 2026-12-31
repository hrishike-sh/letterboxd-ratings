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
  runInNewContext(readFileSync("dist/background.js", "utf8"), { chrome, fetch, AbortSignal });
  const lookup = () => new Promise(resolve =>
    handler({type: "rating", title: "Okja"}, {id: "test"}, resolve));
  assert.deepEqual(await Promise.all([lookup(), lookup()]), [3.72, 3.72]);
  assert.equal(await lookup(), 3.72);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://letterboxd.com/film/okja/");
  assert.equal(calls[0].options.credentials, "omit");
});

test("shared build requests only the cache server and never falls back to film pages", async () => {
  const manifest = JSON.parse(readFileSync("dist-cache/manifest.json", "utf8"));
  assert.deepEqual(manifest.host_permissions, ["http://127.0.0.1/*"]);
  const calls = [];
  let handler;
  const chrome = {
    runtime: { id: "test", onMessage: { addListener(fn) { handler = fn; } } },
    storage: { local: { get: async () => ({}), set: async () => {} } },
  };
  const fetch = async (url, options) => {
    calls.push({ url, options });
    if (calls.length > 1) throw new Error("offline");
    return Response.json({ score: 3.72 });
  };
  runInNewContext(readFileSync("dist-cache/background.js", "utf8"), { chrome, fetch, AbortSignal });
  const lookup = () => new Promise(resolve =>
    handler({ type: "rating", title: "Okja" }, { id: "test" }, resolve));
  assert.equal(await lookup(), 3.72);
  assert.match(await lookup(), /shared ratings server/);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.url === "http://127.0.0.1:43127/rating"));
  assert.deepEqual(JSON.parse(calls[0].options.body), { title: "okja", slug: "okja" });
});
