async function checkTab() {
  const counts = document.getElementById("counts")!;
  const status = document.getElementById("status")!;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error();
    if (RATINGS_API && tab.url?.startsWith("https://letterboxd.com/film/")) {
      counts.textContent = "Automatic rating sync";
      status.textContent = "Public scores fill missing or stale Netflix matches automatically.";
      return;
    }
    const result = await chrome.tabs.sendMessage(tab.id, { type: "diagnostics" });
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
