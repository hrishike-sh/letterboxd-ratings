import { normalize, parseRating } from "./ratings";

declare const RATINGS_API: string;

const pending = new Map<string, Promise<number | string | null>>();
let tail = Promise.resolve();
let pausedUntil = 0;

async function lookup(title: string, slug: string) {
  const key = (RATINGS_API || "film") + ":" + slug;
  const cached = (await chrome.storage.local.get(key))[key] as
    { expires: number; score: number | null; title: string } | undefined;
  if (cached && cached.expires > Date.now() && cached.title === title) return cached.score;
  if (RATINGS_API) {
    const response = await fetch(RATINGS_API + "/rating", {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, slug }), signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) return "Ratings server busy or temporarily unavailable.";
    const { score } = await response.json();
    if (score !== null && (!Number.isFinite(score) || score < 0.5 || score > 5)) return "Invalid rating response.";
    await chrome.storage.local.set({ [key]: { title, score, expires: Date.now() + 3600000 } });
    return score;
  }
  if (Date.now() < pausedUntil) return "Letterboxd requests paused. Try again in 15 minutes.";
  const response = await fetch("https://letterboxd.com/film/" + slug + "/", {
    credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(8000),
  });
  if (response.status === 429 || response.status === 403) {
    pausedUntil = Date.now() + 15 * 60_000;
    return "Letterboxd declined requests (HTTP " + response.status + "). Try again in 15 minutes.";
  }
  if (!response.ok && response.status !== 404) return "Letterboxd returned HTTP " + response.status;
  const score = response.ok ? parseRating(await response.text(), title) : null;
  await chrome.storage.local.set({ [key]: { score, title, expires: Date.now() + 86400000 } });
  return score;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message?.type !== "rating" ||
      typeof message.title !== "string" || message.title.length > 160) return;
  const title = normalize(message.title);
  const slug = message.slug ?? title;
  if (!title || typeof slug !== "string" || !/^[a-z0-9-]{1,160}$/.test(slug)) {
    reply(null);
    return;
  }
  const key = slug + ":" + title;
  let task = pending.get(key);
  if (!task) {
    task = tail.then(() => lookup(title, slug)).catch(() => RATINGS_API ? "Cannot reach the shared ratings server." : "Could not reach Letterboxd. Check site access and your connection.");
    pending.set(key, task);
    tail = task.then(() => { pending.delete(key); });
  }
  task.then(reply);
  return true;
});
