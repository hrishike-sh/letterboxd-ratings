import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { admissionLimit, validLookup } from "../server/limits.mjs";

test("rating input is a canonical title with optional year", () => {
  assert.ok(validLookup("marriage-story", "marriage-story-2019"));
  assert.ok(validLookup("okja", "okja"));
  for (const slug of ["../okja", "wrong", "okja-anything", {}, null]) {
    assert.equal(validLookup("okja", slug), false);
  }
});
test("server limits simultaneous and total requests independently", () => {
  const admit = admissionLimit(1, 2);
  const res = new EventEmitter();
  assert.ok(admit(res));
  assert.equal(admit(res), false);
  res.emit("close");
  assert.ok(admit(res));
  res.emit("close");
  assert.equal(admit(res), false);
});
