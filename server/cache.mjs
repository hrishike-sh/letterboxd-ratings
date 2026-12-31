import { parseRating } from "../src/ratings.ts";

const day = 86_400_000;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export function createCache(db, fetchPage = fetch, interval = 1500) {
  const films = db.collection("ratings");
  const limits = db.collection("refresh_limits");
  const pending = new Map();
  let queue = Promise.resolve();

  async function refresh(key, title, slug) {
    // Claim a global time slot across server processes. A duplicate _id means
    // another process owns the slot or the provider is cooling down.
    for (;;) {
      const now = Date.now();
      try {
        await limits.updateOne({ _id: "letterboxd", next: { $lte: now } },
          { $set: { next: now + interval } }, { upsert: true });
        break;
      } catch (error) {
        if (error.code !== 11000) throw error;
        const limit = await limits.findOne({ _id: "letterboxd" });
        if (limit?.next > Date.now() + interval) return;
        await sleep(Math.max(50, (limit?.next ?? 0) - Date.now()));
      }
    }

    const now = Date.now();
    // Delay insertion until a slot is available. During provider backoff a
    // stream of unseen titles must never produce empty database records.
    await films.updateOne({ _id: key }, {
      $setOnInsert: { title, slug, refreshAt: 0 },
    }, { upsert: true });
    const claim = await films.updateOne({
      _id: key, refreshAt: { $lte: now },
      $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lte: now } }],
    }, { $set: { leaseUntil: now + 30000 } });
    if (!claim.modifiedCount) return;

    try {
      const response = await fetchPage("https://letterboxd.com/film/" + slug + "/", {
        redirect: "error", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(8000),
      });
      if (response.status === 403 || response.status === 429) {
        const value = response.headers.get("retry-after") ?? "";
        const retry = /^\d+$/.test(value) ? Date.now() + Number(value) * 1000 : Date.parse(value);
        await limits.updateOne({ _id: "letterboxd" },
          { $max: { next: Math.max(Date.now() + 3600000, retry || 0) } });
        return;
      }
      if (!response.ok && response.status !== 404) return;
      const score = response.ok ? parseRating(await response.text(), title) : null;
      const checkedAt = new Date();
      const update = { checkedAt, refreshAt: checkedAt.getTime() + (score === null ? day : 7 * day) };
      if (score !== null) Object.assign(update, { score, ratedAt: checkedAt });
      await films.updateOne({ _id: key }, { $set: update });
    } finally {
      // Preserve any last good score on a transient error or missing metadata.
      await films.updateOne({ _id: key }, {
        $unset: { leaseUntil: "" }, $max: { refreshAt: Date.now() + 15 * 60000 },
      });
    }
  }

  return async function lookup(title, slug) {
    const key = slug + ":" + title;
    const film = await films.findOne({ _id: key });
    if (film?.refreshAt > Date.now()) return film.score ?? (film.checkedAt ? null : undefined);
    let task = pending.get(key);
    if (!task && pending.size < 60) {
      task = queue.then(() => refresh(key, title, slug))
        .catch(() => console.warn("Rating refresh failed"))
        .finally(() => pending.delete(key));
      pending.set(key, task);
      queue = task;
    }
    if (film?.score != null) return film.score;
    if (!task) return;
    await task;
    const updated = await films.findOne({ _id: key });
    return updated?.score ?? (updated?.checkedAt ? null : undefined);
  };
}
