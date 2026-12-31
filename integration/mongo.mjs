import { test } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { createCache } from "../server/cache.mjs";

test("shared MongoDB cache deduplicates requests, refreshes stale scores and respects backoff", async t => {
  const mongo = await MongoMemoryServer.create();
  const client = new MongoClient(mongo.getUri());
  t.after(async () => { await client.close(); await mongo.stop(); });
  const db = client.db("test");
  const films = db.collection("ratings");
  let calls = 0;
  let value = 3.72;
  const fake = async () => {
    calls++;
    if (!value) return new Response("", { status: 429, headers: { "Retry-After": "7200" } });
    return new Response('<script type="application/ld+json">' + JSON.stringify({
      "@type": "Movie", name: "Okja", aggregateRating: { bestRating: 5, ratingValue: value }
    }) + "</script>");
  };
  const first = createCache(db, fake, 20);
  const second = createCache(db, fake, 20);
  const scores = await Promise.all(Array.from({length: 10}, () => first("okja", "okja")));
  assert.ok(scores.every(score => score === 3.72));
  assert.equal(await second("okja", "okja"), 3.72);
  assert.equal(calls, 1);
  const expire = () => films.updateOne({ _id: "okja:okja" }, { $set: { refreshAt: 0 } });
  await expire();
  value = 3.75;
  assert.equal(await first("okja", "okja"), 3.72);
  for (let i = 0; i < 100; i++) {
    if ((await films.findOne({_id:"okja:okja"})).score === 3.75) break;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal(await second("okja", "okja"), 3.75);
  assert.equal(calls, 2);
  value = null;
  assert.equal(await first("other", "other"), undefined);
  assert.equal(await second("another", "another"), undefined);
  assert.equal(calls, 3);
  assert.ok((await db.collection("refresh_limits").findOne({})).next > Date.now() + 7000000);
  assert.equal(await second("okja", "okja"), 3.75);
});
