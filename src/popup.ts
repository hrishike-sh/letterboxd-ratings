import { normalize } from "./ratings";

type Film = { title: string; slug?: string };
let busy = false;
let rendered = "";
async function showMissing(films: Film[]) {
  const container = document.getElementById("films")!;
  const titles = new Map(films.map(film => [film.slug ?? normalize(film.title), film.title]));
  const records = await chrome.storage.local.get([...titles.keys()].map(slug => RATINGS_API + ":" + slug));
  const missing = [...titles].filter(([slug]) => {
    const entry = records[RATINGS_API + ":" + slug] as { needsUpdate?: boolean; score?: number } | undefined;
    return entry?.needsUpdate || entry?.score === null;
  });
  if (busy || JSON.stringify(missing) === rendered) return;
  rendered = JSON.stringify(missing);
  container.replaceChildren();
  for (const [slug, label] of missing) {
    const button = document.createElement("button");
    button.textContent = "Look up & save " + label;
    button.onclick = async () => {
      if (busy) return;
      busy = true;
      button.disabled = true;
      const result = document.getElementById("result")!;
      result.textContent = "Checking Letterboxd...";
      try {
        result.textContent = await chrome.runtime.sendMessage({ type: "contribute", title: normalize(label), slug });
      } catch { result.textContent = "Lookup failed."; }
      finally { button.disabled = false; busy = false; }
    };
    container.append(button);
  }
}

async function checkTab() {
  const counts = document.getElementById("counts")!;
  const status = document.getElementById("status")!;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error();
    const result = await chrome.tabs.sendMessage(tab.id, { type: "diagnostics" });
    if (RATINGS_API) await showMissing(result.titles ?? []);
    counts.textContent = result.badges + " ratings on " + result.cards + " visible cards";
    status.textContent = !result.cards ? "No covers detected. Open a Netflix browsing row or search results." :
      !result.identified ? "Covers detected, but no title labels found." :
      result.loading ? "Looking up " + result.loading + " titles..." :
      result.error || (result.badges ? "Scores are out of five. Unmatched titles stay blank." :
      "No matching film ratings found. Try searching for Okja.");
  } catch {
    counts.textContent = "No connection to this tab";
    status.textContent = "Open Netflix and refresh the page. Check that the extension has access to www.netflix.com.";
  }
}
void checkTab();
setInterval(checkTab, 1000);

declare const RATINGS_API: string;
if (RATINGS_API) {
  const syncStatus = document.getElementById("sync")!;
  async function showSync() {
    const records = await chrome.storage.local.get(null);
    const queued = Object.keys(records).filter(key => key.startsWith("queue:")).length;
    const last = records.lastRatingSync;
    const label = typeof last === "number"
      ? "Last server response " + new Date(last).toLocaleString()
      : "Waiting for the first server response";
    syncStatus.textContent = label + " / " + queued + " queued";
  }
  void showSync();
  chrome.storage.onChanged.addListener(() => void showSync());
}
