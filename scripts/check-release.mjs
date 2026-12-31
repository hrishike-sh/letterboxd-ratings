import assert from "node:assert/strict";
import { origin } from "./store.mjs";

async function check(path, options = {}) {
  const response = await fetch(origin + path, { ...options, redirect: "error", signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, 200, path + " returned " + response.status);
  return response.json();
}
assert.equal((await check("/health")).ok, true);
// Read-only lookup, no refresh reservation or contribution.
const result = await check("/rating", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: "okja", slug: "okja" }),
});
assert.equal(typeof result.needsUpdate, "boolean");
assert.ok(result.score === null || (Number.isFinite(result.score) && result.score >= 0.5 && result.score <= 5));
// No score, origin or reservation. This request cannot insert a rating.
const rejected = await fetch(origin + "/contribute", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: "okja", slug: "okja" }),
  redirect: "error", signal: AbortSignal.timeout(10000),
});
assert.equal(rejected.status, 403, "Unexpected response for an unauthorized contribution");
console.log("Production HTTPS, database lookup and contribution rejection passed.");
