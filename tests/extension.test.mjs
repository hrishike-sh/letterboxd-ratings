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
  window.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(target) { this.callback([{ target, isIntersecting: true }]); }
  };
  window.chrome = { storage: { onChanged: { addListener() {} } }, runtime: { onMessage: { addListener() {} }, sendMessage: async ({title}) =>
    ({ "Marriage Story": 4.02, "Glass Onion": 3.38, Okja: 3.72, Arrival: 4.13 })[title] ?? null
  }};
  window.eval(read(script.js[0]));
  await settle();
  assert.deepEqual(scores(), ["4.02"]);
  document.body.insertAdjacentHTML("beforeend", '<a class="slider-refocus" href="/title/81458416"></a>');
  await settle();
  assert.deepEqual(scores(), ["4.02", "3.38"]);
  const link = document.querySelector("a");
  link.href = "/watch/80091936";
  await settle();
  assert.deepEqual(scores(), ["3.72", "3.38"]);
  link.href = "/watch/999999";
  await settle();
  assert.deepEqual(scores(), ["3.38"]);
  link.setAttribute("aria-label", "Arrival");
  await settle();
  assert.deepEqual(scores(), ["4.13", "3.38"]);
  link.removeAttribute("href");
  document.querySelector("body > a").removeAttribute("href");
  await settle();
  assert.deepEqual(scores(), []);
  document.body.insertAdjacentHTML("beforeend", `
    <a href="/browse?jbv=80223779">Movie</a>
    <div class="title-card-container"><div class="boxart-container">
      <span class="fallback-text">Okja</span>
    </div></div>
    <div class="boxart-container"><img alt="Arrival"></div>`);
  await settle();
  assert.deepEqual(scores(), ["4.02", "3.72", "4.13"]);
});

test("hero, metadata and episode headings follow the parent title and ignore episode links", async t => {
  const { window } = new JSDOM(`
    <div data-uia="lodp">
      <div data-uia="hero">Trailer</div>
      <section data-uia="metadata"><h2>The Queen's Gambit</h2></section>
      <section data-uia="episodes"><h2>Episodes</h2>
        <div data-uia="episode-card"><a href="/watch/80091936"><img alt="Openings"></a></div>
      </section>
      <a href="/title/99" aria-label="Go to Arrival"></a>
    </div>
    <div class="billboard-row"><div class="info"><img class="title-logo" alt="Okja">
      <div class="billboard-links"><a href="/watch/123">Play</a></div>
    </div></div>
    <div class="previewModal--container"><img class="title-logo" alt="Arrival">
      <div class="previewModal--detailsMetadata"><div class="videoMetadata--container"></div></div>
      <div class="episodeSelector"><div class="episodeSelector-header">Episodes</div></div>
    </div>`, { url: "https://www.netflix.com/in/title/80234304", runScripts: "outside-only", pretendToBeVisual: true });
  t.after(() => window.close());
  const { document } = window;
  const requests = [];
  window.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(target) { this.callback([{ target, isIntersecting: true }]); }
  };
  window.chrome = { storage: { onChanged: { addListener() {} } }, runtime: { onMessage: { addListener() {} }, sendMessage: async ({ title }) => {
    requests.push(title);
    return ({ "The Queen's Gambit": 4.25, Okja: 3.72, Arrival: 4.13 })[title] ?? null;
  } } };
  const settle = () => new Promise(resolve => window.setTimeout(resolve, 65));
  window.eval(read(script.js[0]));
  await settle();
  const badges = () => Array.from(document.querySelectorAll(".lb-ratings-badge"),
    node => [node.dataset.placement, node.textContent]);
  assert.deepEqual(badges(), [["hero","4.25"],["inline","4.25"],["series","4.25"],
    ["cover","4.13"],["inline","3.72"],["inline","4.13"],["series","4.13"]]);
  assert.equal(requests.length, 7);
  assert.equal(document.querySelector("[data-uia='episode-card'] .lb-ratings-badge"), null);
  const details = document.querySelector(".previewModal--detailsMetadata");
  details.insertAdjacentHTML("beforeend", '<div class="previewModal--detailsMetadata-right"><div class="previewModal--tags">This Movie Is</div></div>');
  await settle();
  const link = details.querySelector(".previewModal--tags + a.lb-ratings-badge");
  assert.equal(link.href, "https://letterboxd.com/film/arrival/");
  assert.equal(link.target, "_blank");
  assert.equal(details.querySelectorAll(".lb-ratings-badge").length, 1);
  document.querySelector(".billboard-row img").alt = "Arrival";
  await settle();
  assert.equal(document.querySelector(".billboard-links .lb-ratings-badge").textContent, "4.13");
});

test("film page script extracts the public aggregate without account details", async t => {
  const {window} = new JSDOM('<script type="application/ld+json">/* <![CDATA[ */' +
    JSON.stringify({"@type":"Movie",name:"Okja",aggregateRating:{ratingValue:3.72,bestRating:5},user:"private"}) +
    "/* ]]> */</script>", {runScripts:"outside-only"});
  t.after(() => window.close());
  const sent = [];
  window.chrome = {runtime:{sendMessage: async message => sent.push({...message})}};
  window.eval(read("letterboxd.js"));
  assert.deepEqual(sent, [{type:"observedRating", title:"okja", score:3.72}]);
});

test("signed-in feature, focused movie and recommendation art have independent scores", async t => {
  const { window } = new JSDOM(`
    <section><img alt="Fight Club"><div><a href="/watch/1">Play</a>
      <button>More Info</button><span>Oscar nominee</span></div></section>
    <a class="slider-refocus" href="/watch/81957166" aria-label="Sinners"></a>
    <div role="dialog"><img class="title-logo" alt="Sinners">
      <div class="previewModal--detailsMetadata-right"></div>
      <div class="titleCard--container"><div class="titleCard-imageWrapper">
        <img alt="Lights Out"><span>1h 21m</span></div><p>Synopsis</p></div>
    </div>`, {url:"https://www.netflix.com/browse/genre/34399?jbv=81957166",
      runScripts:"outside-only", pretendToBeVisual:true});
  t.after(() => window.close());
  const { document } = window;
  const sent = [];
  window.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(target) { this.callback([{target, isIntersecting:true}]); }
  };
  window.chrome = {storage:{onChanged:{addListener(){}}},runtime:{onMessage:{addListener(){}},
    sendMessage: async msg => {
      sent.push(msg);
      return {"Fight Club":4.2, Sinners:4, "Lights Out":3.32}[msg.title];
    }}};
  window.eval(read(script.js[0]));
  await new Promise(resolve => window.setTimeout(resolve, 80));
  assert.equal(document.querySelector("[data-lb-award] > a[data-placement=featured]").href,
    "https://letterboxd.com/film/fight-club/");
  assert.equal(document.querySelector("[data-placement=details]").textContent, "4.00");
  assert.equal(document.querySelector(".titleCard-imageWrapper > [data-placement=recommendation]").textContent, "3.32");
  assert.equal(document.querySelectorAll(".lb-ratings-badge").length, 4);
  assert.equal(sent.filter(m => m.focused).length, 2);
  assert.ok(sent.every(m => m.focused === (m.title === "Sinners")));
  assert.match(read(script.css[0]), /data-placement="recommendation"\]\s*\{\s*inset: auto auto 6px 6px/);
});
