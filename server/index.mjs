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
  const lookup = createCache(db);
  const admit = admissionLimit();
  const server = createServer({ requestTimeout: 10000, headersTimeout: 5000, maxHeaderSize: 8192 }, async (req, res) => {
    function send(code, body) {
      res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
    }
    if (req.method === "GET" && req.url === "/health") return send(200, { ok: true });
    if (req.method !== "POST" || req.url !== "/rating") return send(404, {});
    if (req.headers.origin && !/^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin)) return send(403, {});
    if (req.headers["content-type"] !== "application/json") return send(415, {});
    try {
      if (!admit(res)) return send(429, {});
      let data = "";
      for await (const part of req) {
        data += part;
        if (data.length > 1024) return send(413, {});
      }
      const { title, slug } = JSON.parse(data);
      if (!validLookup(title, slug)) return send(400, {});
      const score = await lookup(title, slug);
      if (score === undefined) return send(503, {});
      send(200, { score });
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
