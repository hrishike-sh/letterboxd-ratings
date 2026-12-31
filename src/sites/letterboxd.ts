import { normalize } from "../ratings";

// Read only the public aggregate on the current film page, never member data.
for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
  const body = script.textContent ?? "";
  try {
    const film = JSON.parse(body.slice(body.indexOf("{"), body.lastIndexOf("}") + 1));
    const rating = film.aggregateRating;
    if (film["@type"] !== "Movie" || typeof film.name !== "string" ||
        rating?.bestRating !== 5 || !Number.isFinite(rating.ratingValue)) continue;
    void chrome.runtime.sendMessage({
      type: "observedRating", title: normalize(film.name), score: rating.ratingValue,
    }).catch(() => {});
    break;
  } catch {
    // Ignore unrelated structured data.
  }
}
