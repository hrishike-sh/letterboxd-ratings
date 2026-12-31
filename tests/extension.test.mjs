import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";

const read = file => readFileSync("dist/" + file, "utf8");
const manifest = JSON.parse(read("manifest.json"));
const [script] = manifest.content_scripts;

test("packaged content script is scoped to Netflix", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(script.matches, ["https://www.netflix.com/*"]);
  assert.match(read(script.css[0]), /pointer-events: none/);
});

test("initial, added and recycled cards keep at most one matching badge", async t => {
  const { window } = new JSDOM(
    '<div class="title-card"><a class="slider-refocus" href="/watch/80223779?track=1"></a></div>',
    { runScripts: "outside-only", pretendToBeVisual: true }
  );
  t.after(() => window.close());
  const { document } = window;
  const scores = () => Array.from(document.querySelectorAll(".lb-ratings-badge"), el => el.textContent);
  const settle = async () => {
    await Promise.resolve();
    await new Promise(resolve => window.requestAnimationFrame(resolve));
  };
  window.eval(read(script.js[0]));
  assert.deepEqual(scores(), ["4.2"]);
  document.body.insertAdjacentHTML("beforeend", '<a class="slider-refocus" href="/title/81458416"></a>');
  await settle();
  assert.deepEqual(scores(), ["4.2", "3.6"]);
  const link = document.querySelector("a");
  link.href = "/watch/80091936";
  await settle();
  assert.deepEqual(scores(), ["3.8", "3.6"]);
  link.href = "/watch/999999";
  await settle();
  assert.deepEqual(scores(), ["3.6"]);
  document.querySelector("body > a").removeAttribute("href");
  await settle();
  assert.deepEqual(scores(), []);
});
