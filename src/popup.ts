import { attach } from "./tabs";

declare const RATINGS_API: string;
const el = (id: string) => document.getElementById(id)!;

function display(state: string, label: string, description: string) {
  el("state").textContent = state;
  el("state").toggleAttribute("data-idle", state !== "Active");
  el("label").textContent = label;
  el("status").textContent = description;
}

async function checkTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url?.startsWith("https://letterboxd.com/film/") && RATINGS_API) {
    el("context").textContent = "Letterboxd";
    return display("Active", "Automatic rating sync", "This film’s public score can fill a missing or outdated Netflix rating.");
  }
  if (!tab?.id || !tab.url?.startsWith("https://www.netflix.com/")) {
    return display("Ready", "Browse Netflix to see ratings", "Scores appear automatically on supported titles. No setup needed on this tab.");
  }
  try {
    const id = tab.id;
    const read = () => chrome.tabs.sendMessage(id, { type: "diagnostics" });
    const result = await read().catch(async () => { await attach(id); return read(); });
    el("context").textContent = "Netflix";
    display(result.error ? "Delayed" : "Active", "Ratings on Netflix", result.error ||
      "Look for the three dots on covers. Click a score in movie details to open Letterboxd.");
  } catch {
    display("Paused", "Netflix is unavailable", "Check that the extension has permission to run on www.netflix.com.");
  }
}
async function tick() {
  try { await checkTab(); } finally { setTimeout(tick, 2000); }
}
void tick();
