async function checkTab() {
  const counts = document.getElementById("counts")!;
  const status = document.getElementById("status")!;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error();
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
