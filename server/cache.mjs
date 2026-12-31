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

  async function contribute(title, slug, score) {
    const now = new Date();
    const key = slug + ":" + title;
    try {
      // A concurrent or repeated submission cannot overwrite a fresh rating.
      await films.updateOne({
        _id: key,
        $or: [{ score: null }, { ratedAt: { $exists: false } }, { ratedAt: { $lte: new Date(now.getTime() - week) } }],
      }, {
        $set: { title, slug, score, ratedAt: now, checkedAt: now, source: "extension", refreshAt: now.getTime() + week },
        $unset: { leaseUntil: "" },
      }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    return read(title, slug);
  }
  return { read, contribute };
}
