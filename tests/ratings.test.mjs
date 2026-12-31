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
  assert.deepEqual(manifest.host_permissions, ["https://letterboxd.com/*", "https://www.netflix.com/*", "http://127.0.0.1/*"]);
  const calls = [];
  const cache = { "film:okja": { title: "okja", score: 3.1, expires: 200000 } };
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

test("a missing rating is filled automatically from an open matching film page", async () => {
  const cache = {};
  let handler;
  const chrome = {
    runtime: { id: "test", getURL: path => "chrome-extension://test/" + path,
      onMessage: { addListener(fn) { handler = fn; } }, onInstalled: { addListener() {} } },
    alarms: { get: async () => true, onAlarm: { addListener() {} } },
    storage: { local: { get: async () => ({...cache}), set: async v => Object.assign(cache,v),
      remove: async k => { delete cache[k]; } } },
  };
  const calls = [];
  const fetch = async (url, options) => {
    calls.push(url);
    if (url.endsWith("/rating")) return Response.json({score:null, needsUpdate:true, lease: calls.length > 1 ? "reservation" : undefined});
    if (url.endsWith("/contribute")) {
      assert.deepEqual(JSON.parse(options.body), {title:"okja",slug:"okja",score:3.72,lease:"reservation"});
      return Response.json({score:3.72});
    }
    assert.equal(options.credentials, "omit");
    return new Response(html);
  };
  runInNewContext(readFileSync("dist/background.js","utf8"), {chrome, fetch, AbortSignal});
  const send = type => new Promise(resolve => handler({type,title:"okja",slug:"okja"},
    {id:"test", url:chrome.runtime.getURL("popup.html")}, resolve));
  assert.equal(await send("rating"), null);
  assert.equal(calls.length, 1);
  const observed = { type: "observedRating", title: "okja", score: 3.72 };
  assert.equal(handler(observed, {id:"test",url:"https://www.netflix.com/"}), undefined);
  assert.equal(handler(observed, {id:"test",url:"https://letterboxd.com/film/other/"}), undefined);
  const sender = {id:"test",url:"https://letterboxd.com/film/okja/"};
  await new Promise(resolve => handler(observed, sender, resolve));
  await new Promise(resolve => handler(observed, sender, resolve));
  assert.equal(await send("rating"), 3.72);
  assert.deepEqual(calls, ["http://127.0.0.1:43127/rating", "http://127.0.0.1:43127/rating", "http://127.0.0.1:43127/contribute"]);
});
test("Netflix cache miss with a lease fetches once, saves, then serves locally", async () => {
  const cache = {};
  let handler;
  const chrome = {
    runtime: { id: "test", onMessage: { addListener(fn) { handler = fn; } }, onInstalled: { addListener() {} } },
    alarms: { get: async () => true, onAlarm: { addListener() {} } },
    storage: { local: { get: async () => ({...cache}), set: async v => Object.assign(cache,v),
      remove: async k => { delete cache[k]; } } },
  };
  const calls = [];
  const fetch = async (url, options) => {
    calls.push(url);
    if (url.endsWith("/rating")) {
      assert.equal(JSON.parse(options.body).claim, true);
      return Response.json({score:null, needsUpdate:true, lease:"test"});
    }
    if (url.endsWith("/contribute")) {
      assert.equal(JSON.parse(options.body).lease, "test");
      assert.equal(JSON.parse(options.body).score, 3.72);
      return Response.json({score:3.72});
    }
    assert.equal(options.credentials,"omit");
    return new Response(html);
  };
  runInNewContext(readFileSync("dist/background.js","utf8"), {chrome, fetch, AbortSignal});
  const lookup = () => new Promise(resolve => handler({type:"rating",title:"Okja"},{id:"test"},resolve));
  assert.deepEqual(await Promise.all([lookup(),lookup()]), [3.72,3.72]);
  assert.equal(await lookup(),3.72);
  assert.deepEqual(calls,["http://127.0.0.1:43127/rating","https://letterboxd.com/film/okja/","http://127.0.0.1:43127/contribute"]);
});
test("existing Netflix tabs reconnect without reload or double injection", async () => {
  const events = {};
  const calls = [];
  const event = name => ({addListener(fn) {events[name] = fn;}});
  const chrome = {
    runtime: {onMessage:event("message"),onInstalled:event("installed"),onStartup:event("startup")},
    tabs: {
      query:async options => {assert.equal(options.url,"https://www.netflix.com/*"); return [{id:1},{id:2},{id:3,discarded:true}];},
      sendMessage:async id => {if(id===1) throw Error("No receiver"); return true;},
      onActivated:event("activated"),
    },
    scripting: {insertCSS:async arg=>calls.push(arg.target.tabId), executeScript:async arg=>calls.push(arg.files[0])},
  };
  runInNewContext(readFileSync("dist-standalone/background.js","utf8"),{chrome});
  await Promise.all([events.installed(),events.startup()]);
  assert.deepEqual(calls,[1,"netflix.js"]);
});

test("opening a queued movie promotes the existing lookup ahead of shelf cards", async () => {
  const calls = [];
  let handler;
  const chrome = {
    runtime: { id: "test", onMessage: { addListener(fn) { handler = fn; } } },
    storage: { local: { get: async () => ({}), set: async () => {} } },
  };
  const fetch = async url => {
    calls.push(new URL(url).pathname);
    return new Response(html);
  };
  runInNewContext(readFileSync("dist-standalone/background.js", "utf8"), { chrome, fetch, AbortSignal });
  const request = (title, focused = false) => new Promise(resolve =>
    handler({type: "rating", title, focused}, {id: "test"}, resolve));
  const scores = await Promise.all([request("First"), request("Next"), request("Okja"), request("Okja", true)]);
  assert.deepEqual(calls, ["/film/first/", "/film/okja/", "/film/next/"]);
  assert.deepEqual(scores, [null, null, 3.72, 3.72]);
});
