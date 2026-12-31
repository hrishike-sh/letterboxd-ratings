import { normalize, parseRating } from "./ratings";

const pending = new Map<string, Promise<number | null>>();
let tail = Promise.resolve();
let pausedUntil = 0;

async function lookup(title: string, slug: string) {
  const key = "film:" + slug;
  const cached = (await chrome.storage.local.get(key))[key] as
    { expires: number; score: number | null; title: string } | undefined;
  if (cached && cached.expires > Date.now() && cached.title === title) return cached.score;
  if (Date.now() < pausedUntil) return null;
  const response = await fetch("https://letterboxd.com/film/" + slug + "/", {
    credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(8000),
  });
  if (response.status === 429 || response.status === 403) {
    pausedUntil = Date.now() + 15 * 60_000;
    return null;
  }
  if (!response.ok && response.status !== 404) return null;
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
    task = tail.then(() => lookup(title, slug)).catch(() => null);
    pending.set(key, task);
    tail = task.then(() => { pending.delete(key); });
  }
  task.then(reply);
  return true;
});
