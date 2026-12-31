export function normalize(title: string) {
  return title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/['\u2019]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
}

export function parseRating(html: string, title: string): number | null {
  const scripts = html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, body] of scripts) {
    if (!body) continue;
    try {
      const film = JSON.parse(body.slice(body.indexOf("{"), body.lastIndexOf("}") + 1));
      if (film?.["@type"] !== "Movie" || typeof film.name !== "string" ||
          normalize(film.name) !== normalize(title)) continue;
      const rating = film.aggregateRating;
      const score = rating?.ratingValue;
      if (rating?.bestRating === 5 && Number.isFinite(score) && score >= 0.5 && score <= 5) return score;
    } catch {
      // A page may contain unrelated or malformed structured data.
    }
  }
  return null;
}
