import { createServer } from "node:http";
import { MongoClient } from "mongodb";
import { admissionLimit, validLookup } from "./limits.mjs";
import { createCache } from "./cache.mjs";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("Set MONGODB_URI in .env before starting the ratings server.");
  process.exit(1);
}
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
try {
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || "letterboxd_ratings");
  await db.command({ ping: 1 });
  const cache = createCache(db);
  const writes = admissionLimit(4, 20);
  const admit = admissionLimit();
  const server = createServer({ requestTimeout: 10000, headersTimeout: 5000, maxHeaderSize: 8192 }, async (req, res) => {
    function send(code, body) {
      res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
    }
    if (req.method === "GET" && req.url === "/health") return send(200, { ok: true });
    const writing = req.url === "/contribute";
    if (req.method !== "POST" || (!writing && req.url !== "/rating")) return send(404, {});
    if (req.headers.origin && !/^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin)) return send(403, {});
    if (req.headers["content-type"] !== "application/json") return send(415, {});
    try {
      if (!admit(res)) return send(429, {});
      let data = "";
      for await (const part of req) {
        data += part;
        if (data.length > 1024) return send(413, {});
      }
      const { title, slug, score, claim, lease, reason, retryAfter } = JSON.parse(data);
      if (!validLookup(title, slug)) return send(400, {});
      if (!writing) return send(200, claim === true && req.headers.origin ?
        await cache.claim(title, slug) : await cache.read(title, slug));
      if (!req.headers.origin || typeof lease !== "string" || lease.length !== 36) return send(403, {});
      if (!writes(res)) return send(429, {});
      const deferred = ["blocked", "missing", "error"].includes(reason);
      if (!deferred && (!Number.isFinite(score) || score < 0.5 || score > 5 ||
          Number(score.toFixed(2)) !== score)) return send(400, {});
      const result = deferred ? await cache.defer(title, slug, lease, reason, retryAfter)
        : await cache.contribute(title, slug, score, lease);
      send(result ? 200 : 409, result ?? {});
    } catch (error) {
      send(error instanceof SyntaxError || error instanceof TypeError ? 400 : 503, {});
    }
  });
  server.listen(43127, "127.0.0.1", () => console.log("Ratings server listening on 127.0.0.1:43127"));
} catch {
  console.error("MongoDB connection failed. Check the URI, network access and database permissions.");
  await client.close();
  process.exitCode = 1;
}
