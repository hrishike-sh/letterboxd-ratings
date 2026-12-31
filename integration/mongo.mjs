import { test } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { createCache } from "../server/cache.mjs";

test("misses are read-only, contributions fill gaps, fresh ratings are protected", async t => {
  const mongo = await MongoMemoryServer.create();
  const client = new MongoClient(mongo.getUri());
  t.after(async () => { await client.close(); await mongo.stop(); });
  const db = client.db("test");
  const films = db.collection("ratings");
  const cache = createCache(db);
  const read = () => cache.read("okja", "okja");
  const save = score => cache.contribute("okja", "okja", score);
  assert.deepEqual(await read(), { score: null, needsUpdate: true });
  assert.equal(await films.countDocuments(), 0);
  await Promise.all([save(3.72), save(3.72)]);
  assert.equal((await save(1)).score, 3.72);
  await films.updateOne({}, { $set: { ratedAt: new Date(0) } });
  assert.deepEqual(await read(), { score: 3.72, needsUpdate: true });
  assert.deepEqual(await save(3.75), { score: 3.75, needsUpdate: false });
  assert.equal(await films.countDocuments(), 1);
  const claims = await Promise.all(Array.from({length: 5}, () => cache.claim("arrival","arrival")));
  assert.equal(claims.filter(r => r.lease).length, 1);
  await cache.defer("arrival","arrival",claims.find(r => r.lease).lease,"blocked",0);
  assert.ok((await cache.claim("another","another")).retryAt > Date.now() + 3500000);
  assert.equal((await cache.claim("okja","okja")).score, 3.75);
});
