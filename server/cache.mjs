const week = 7 * 86400000;

// No network provider. A miss is a read-only operation, including for legacy rows.
export function createCache(db) {
  const films = db.collection("ratings");
  async function read(title, slug) {
    const row = await films.findOne({ _id: slug + ":" + title }, { projection: { score: 1, ratedAt: 1 } });
    return {
      score: row?.score ?? null,
      needsUpdate: row?.score == null || !(row.ratedAt instanceof Date) || row.ratedAt.getTime() <= Date.now() - week,
    };
  }

  async function contribute(title, slug, score, lease) {
    if (typeof lease !== "string" || !lease) return null;
    const now = new Date();
    const key = slug + ":" + title;
    const result = await films.updateOne({
      _id: key, lease, leaseUntil: { $gt: now.getTime() },
      $or: [{ score: null }, { ratedAt: { $exists: false } }, { ratedAt: { $lte: new Date(now.getTime() - week) } }],
    }, {
      $set: { title, slug, score, ratedAt: now, checkedAt: now, source: "extension", refreshAt: now.getTime() + week },
      $unset: { leaseUntil: "", lease: "", retryAt: "" },
    });
    if (!result.modifiedCount) return null;
    return read(title, slug);
  }
  const limits = db.collection("refresh_limits");
  async function claim(title, slug) {
    const current = await read(title, slug);
    if (!current.needsUpdate) return current;
    const now = Date.now();
    const key = slug + ":" + title;
    const row = await films.findOne({ _id: key }, { projection: { retryAt: 1, leaseUntil: 1 } });
    if (row?.retryAt > now || row?.leaseUntil > now) return { ...current, retryAt: row.retryAt || row.leaseUntil };
    // A shared budget applies even when different clients request different films.
    try {
      await limits.updateOne({ _id: "letterboxd", next: { $lte: now } },
        { $set: { next: now + 3100 } }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
      return { ...current, retryAt: (await limits.findOne({ _id: "letterboxd" }))?.next };
    }
    const lease = crypto.randomUUID();
    try {
      await films.updateOne({ _id: key, $and: [
        { $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lte: now } }] },
        { $or: [{ retryAt: { $exists: false } }, { retryAt: { $lte: now } }] },
        { $or: [{ score: null }, { ratedAt: { $lte: new Date(now - week) } }, { ratedAt: { $exists: false } }] },
      ] }, { $set: { title, slug, lease, leaseUntil: now + 30000 } }, { upsert: true });
      return { ...current, lease };
    } catch (error) {
      if (error.code !== 11000) throw error;
      return read(title, slug);
    }
  }

  async function defer(title, slug, lease, reason, retryAfter) {
    const retryAt = Date.now() + (reason === "missing" ? 86400000 : reason === "blocked" ?
      Math.max(3600000, Math.min(Number(retryAfter) || 0, week)) : 900000);
    const result = await films.updateOne({ _id: slug + ":" + title, lease, leaseUntil: { $gt: Date.now() } },
      { $set: { retryAt }, $unset: { lease: "", leaseUntil: "" } });
    if (!result.modifiedCount) return null;
    if (reason === "blocked") {
      await limits.updateOne({ _id: "letterboxd" }, { $max: { next: retryAt } }, { upsert: true });
    }
    return { retryAt };
  }
  return { read, contribute, claim, defer };
}
