import { registerTabs } from "./tabs";
import { normalize, parseRating } from "./ratings";

declare const RATINGS_API: string;

type Result = Awaited<ReturnType<typeof lookup>>;
type Job = { key: string; title: string; slug: string; visible: boolean; result: Promise<Result>; finish: (value: Result) => void };
const pending = new Map<string, Job>();
const waiting: Job[] = [];
let running = false;
let pausedUntil = 0;
let nextClaim = 0;

async function refreshFilm(title: string, slug: string, lease: string, prior: number | null) {
  let reason = "error";
  let retryAfter = 0;
  try {
    const response = await fetch("https://letterboxd.com/film/" + slug + "/", {
      credentials: "omit", referrerPolicy: "no-referrer", redirect: "manual", signal: AbortSignal.timeout(10000),
    });
    if (response.status === 403 || response.status === 429) {
      reason = "blocked";
      const value = response.headers.get("retry-after") ?? "";
      retryAfter = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
    } else if (response.ok || response.status === 404 || response.type === "opaqueredirect") {
      const score = response.ok ? parseRating(await response.text(), title) : null;
      if (score !== null) {
        await chrome.storage.local.set({ ["observed:" + slug]: { title, score, expires: Date.now() + 86400000 } });
        return contribute(title, slug, score);
      }
      reason = "missing";
    }
  } catch {
    // Release the reservation with a cooldown after a network error.
  }
  const deferred = await fetch(RATINGS_API + "/contribute", {
    method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, slug, lease, reason, retryAfter }), signal: AbortSignal.timeout(10000),
  });
  if (!deferred.ok) throw new Error();
  const { retryAt } = await deferred.json();
  await chrome.storage.local.set({
    [RATINGS_API + ":" + slug]: { title, score: prior, expires: Math.min(retryAt, Date.now() + 3600000) },
    lastRatingSync: Date.now(),
  });
  await chrome.storage.local.remove("queue:" + slug);
  return prior;
}

async function lookup(title: string, slug: string, visible: boolean) {
  const key = (RATINGS_API || "film") + ":" + slug;
  const cached = (await chrome.storage.local.get(key))[key] as
    { expires: number; score: number | null; title: string } | undefined;
  if (cached && cached.expires > Date.now() && cached.title === title &&
      !(RATINGS_API && (await chrome.storage.local.get("queue:" + slug))["queue:" + slug])) return cached.score;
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
      const claim = visible && Date.now() >= nextClaim;
      const response = await fetch(RATINGS_API + "/rating", {
        method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(claim ? { title, slug, claim: true } : { title, slug }), signal: AbortSignal.timeout(25000),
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
      const { score, needsUpdate, lease, retryAt } = await response.json();
      if (score !== null && (!Number.isFinite(score) || score < 0.5 || score > 5)) throw new Error();
      if (score === null || needsUpdate) {
        const stored = await chrome.storage.local.get(["observed:" + slug, "film:" + slug]);
        const local = (stored["observed:" + slug] ?? stored["film:" + slug]) as
          { title: string; score: number; expires: number } | undefined;
        if (local?.title === title && local.expires > Date.now() && Number.isFinite(local.score)) {
          return await contribute(title, slug, local.score);
        }
      }
      if (visible && typeof lease === "string" && needsUpdate) {
        nextClaim = Date.now() + 3100;
        return await refreshFilm(title, slug, lease, score);
      }
      if (visible && !claim && needsUpdate && nextClaim > Date.now()) {
        await chrome.storage.local.remove(queueKey);
        return { retryIn: nextClaim - Date.now() + 200, score };
      }
      if (visible && retryAt > Date.now() && retryAt - Date.now() <= 32000) {
        await chrome.storage.local.remove(queueKey);
        return { retryIn: retryAt - Date.now() + 200, score };
      }
      await chrome.storage.local.set({
        [key]: { title, score, needsUpdate, expires: !visible && needsUpdate ? 0 : Date.now() + 3600000 },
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

async function contribute(title: string, slug: string, score: number) {
  const key = RATINGS_API + ":" + slug;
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
  return result.score;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (RATINGS_API && sender.id === chrome.runtime.id && message?.type === "observedRating") {
    const slug = /^https:\/\/letterboxd\.com\/film\/([a-z0-9-]{1,160})\/?(?:[?#].*)?$/.exec(sender.url ?? "")?.[1];
    const { title, score } = message;
    if (!slug || typeof title !== "string" || !Number.isFinite(score) || score < 0.5 || score > 5 ||
        !(slug === title || (slug.startsWith(title + "-") && /^-\d{4}$/.test(slug.slice(title.length))))) return;
    // Keep visits local. Only send a score for a matching Netflix lookup that needs one.
    const save = async () => {
      const key = RATINGS_API + ":" + slug;
      const entry = (await chrome.storage.local.get(key))[key] as
        { title: string; needsUpdate?: boolean; score?: number; expires: number } | undefined;
      await chrome.storage.local.set({ ["observed:" + slug]: { title, score, expires: Date.now() + 86400000 } });
      if (entry?.title === title && (entry.needsUpdate || entry.score === null)) {
        await chrome.storage.local.set({ ["queue:" + slug]: { title, slug } });
        return contribute(title, slug, score);
      }
    };
    save().then(reply, () => reply(null));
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
  enqueue(title, slug, true, message.focused === true).then(reply);
  return true;
});

function enqueue(title: string, slug: string, visible = false, focused = false) {
  const key = slug + ":" + title + ":" + visible;
  let job = pending.get(key);
  if (!job) {
    let finish!: Job["finish"];
    const result = new Promise<Result>(resolve => { finish = resolve; });
    job = { key, title, slug, visible, result, finish };
    pending.set(key, job);
    waiting.push(job);
  }
  if (focused) {
    const index = waiting.indexOf(job);
    if (index > 0) {
      waiting.splice(index, 1);
      waiting.unshift(job);
    }
  }
  if (!running) void drain();
  return job.result;
}

async function drain() {
  running = true;
  while (waiting.length) {
    const job = waiting.shift()!;
    try {
      job.finish(await lookup(job.title, job.slug, job.visible));
    } catch {
      job.finish(RATINGS_API ? "Cannot reach the shared ratings server." : "Could not reach Letterboxd. Check site access and your connection.");
    }
    pending.delete(job.key);
  }
  running = false;
}

if (RATINGS_API) {
  const sync = async () => {
    const records = await chrome.storage.local.get(null);
    const expired = Object.entries(records).filter(([key, record]) =>
      key.startsWith("observed:") && Number((record as { expires: number }).expires) <= Date.now());
    if (expired.length) await chrome.storage.local.remove(expired.map(([key]) => key));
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
    const outdated = Object.entries(records).filter(([key, value]) =>
      key.startsWith(RATINGS_API + ":") && (value as { needsUpdate?: boolean }).needsUpdate);
    if (outdated.length) await chrome.storage.local.remove(outdated.map(([key]) => key));
    const queue: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(records)) {
      if (!key.startsWith("film:") || !value || typeof value !== "object") continue;
      const { title, score } = value as { title: string; score: number };
      const slug = key.slice(5);
      const shared = records[RATINGS_API + ":" + slug] as { needsUpdate?: boolean; score?: number } | undefined;
      if (typeof score === "number" && (!shared || shared.needsUpdate || shared.score === null) &&
          "expires" in value && Number(value.expires) > Date.now()) {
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

if (chrome.scripting) registerTabs();
