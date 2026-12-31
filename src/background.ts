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
    const queueKey = "queue:" + slug;
    const queued = (await chrome.storage.local.get(queueKey))[queueKey] as { retryAt?: number } | undefined;
    async function fallback(message: string) {
      const legacy = (await chrome.storage.local.get("film:" + slug))["film:" + slug] as
        { title: string; score: number | null } | undefined;
      const prior = cached ?? legacy;
      return prior?.title === title && typeof prior.score === "number" ? prior.score : message;
    }
    if (queued?.retryAt && queued.retryAt > Date.now()) return fallback("Rating unavailable. Retry scheduled.");
    if (!queued) await chrome.storage.local.set({ [queueKey]: { title, slug } });
    if (pausedUntil > Date.now()) return fallback("Lookups paused briefly. Retry queued.");
    try {
      const response = await fetch(RATINGS_API + "/rating", {
        method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, slug }), signal: AbortSignal.timeout(25000),
      });
      if (response.status === 400) {
        await chrome.storage.local.remove(queueKey);
        return null;
      }
      if (response.status === 503) {
        // A single unavailable film must not block unrelated cache hits.
        await chrome.storage.local.set({ [queueKey]: { title, slug, retryAt: Date.now() + 900000 } });
        return fallback("Rating temporarily unavailable (503). Retry scheduled.");
      }
      if (response.status === 429) {
        pausedUntil = Date.now() + 60000;
        return fallback("Server rate limit reached. Retrying in a minute.");
      }
      if (!response.ok) throw new Error();
      const { score, needsUpdate } = await response.json();
      if (score !== null && (!Number.isFinite(score) || score < 0.5 || score > 5)) throw new Error();
      await chrome.storage.local.set({
        [key]: { title, score, needsUpdate, expires: Date.now() + 3600000 },
        lastRatingSync: Date.now(),
      });
      await chrome.storage.local.remove(queueKey);
      return score;
    } catch {
      pausedUntil = Date.now() + 30000;
      return fallback("Shared lookup failed. Retry queued.");
    }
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

async function contribute(title: string, slug: string) {
  const key = RATINGS_API + ":" + slug;
  const entry = (await chrome.storage.local.get(key))[key] as { title: string; needsUpdate?: boolean; score?: number } | undefined;
  if (entry?.title !== title || !(entry.needsUpdate || entry.score === null)) return "No update needed.";
  const until = (await chrome.storage.local.get("providerPause")).providerPause;
  if (typeof until === "number" && until > Date.now()) return "Letterboxd lookups are paused.";
  const response = await fetch("https://letterboxd.com/film/" + slug + "/", {
    credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10000),
  });
  if (response.status === 403 || response.status === 429) {
    const retry = response.headers.get("retry-after") ?? "";
    const next = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
    await chrome.storage.local.set({ providerPause: Math.max(Date.now() + 3600000, next || 0) });
    return "Letterboxd declined the request. Lookups paused.";
  }
  if (!response.ok) return "No film page available.";
  const score = parseRating(await response.text(), title);
  if (score === null) return "No matching rating found.";
  const saved = await fetch(RATINGS_API + "/contribute", {
    method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, slug, score }), signal: AbortSignal.timeout(10000),
  });
  if (!saved.ok) return "Could not save the score.";
  const result = await saved.json();
  if (!Number.isFinite(result.score) || result.score < 0.5 || result.score > 5) return "Invalid server response.";
  await chrome.storage.local.set({
    [key]: { title, score: result.score, needsUpdate: false, expires: Date.now() + 3600000 },
    lastRatingSync: Date.now(),
  });
  await chrome.storage.local.remove("queue:" + slug);
  return "Saved " + result.score.toFixed(2) + " / 5";
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (RATINGS_API && message?.type === "contribute" && sender.url === chrome.runtime.getURL("popup.html")) {
    const { title, slug } = message;
    if (typeof title !== "string" || typeof slug !== "string" || !/^[a-z0-9-]{1,160}$/.test(slug)) return;
    contribute(title, slug).then(reply, () => reply("Lookup failed. Try again later."));
    return true;
  }
  if (sender.id !== chrome.runtime.id || message?.type !== "rating" ||
      typeof message.title !== "string" || message.title.length > 160) return;
  const title = normalize(message.title);
  const slug = message.slug ?? title;
  if (!title || typeof slug !== "string" || !/^[a-z0-9-]{1,160}$/.test(slug)) {
    reply(null);
    return;
  }
  enqueue(title, slug).then(reply);
  return true;
});

function enqueue(title: string, slug: string) {
  const key = slug + ":" + title;
  let task = pending.get(key);
  if (!task) {
    task = tail.then(() => lookup(title, slug)).catch(() => RATINGS_API ? "Cannot reach the shared ratings server." : "Could not reach Letterboxd. Check site access and your connection.");
    pending.set(key, task);
    tail = task.then(() => { pending.delete(key); });
  }
  return task;
}

if (RATINGS_API) {
  const sync = async () => {
    const records = await chrome.storage.local.get(null);
    let remaining = 10;
    for (const [key, value] of Object.entries(records)) {
      if (!key.startsWith("queue:") || !value || typeof value !== "object") continue;
      const { title, slug } = value as { title: string; slug: string };
      if (Date.now() < pausedUntil || remaining <= 0) break;
      if ("retryAt" in value && Number(value.retryAt) > Date.now()) {
        continue;
      }
      remaining--;
      // Only the lookup itself can tell a cached fallback from a successful refresh.
      await enqueue(title, slug);
    }
  };
  chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === "ratings-sync") void sync();
  });
  chrome.runtime.onInstalled.addListener(async () => {
    const records = await chrome.storage.local.get(null);
    const queue: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(records)) {
      if (!key.startsWith("film:") || !value || typeof value !== "object") continue;
      const { title, score } = value as { title: string; score: number };
      const slug = key.slice(5);
      if (typeof score === "number" && !records[RATINGS_API + ":" + slug]) {
        queue["queue:" + slug] = { title, slug };
      }
    }
    await chrome.storage.local.set(queue);
    await sync();
  });
  void chrome.alarms.get("ratings-sync").then(alarm => {
    if (!alarm) void chrome.alarms.create("ratings-sync", { periodInMinutes: 1 });
  });
}
