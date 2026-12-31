import { observeCards } from "../content";

const known = new Map([
  ["80186608", { title: "The Irishman", slug: "the-irishman-2019" }],
  ["80091936", { title: "Okja" }],
  ["80223779", { title: "Marriage Story", slug: "marriage-story-2019" }],
  ["81458416", { title: "Glass Onion", slug: "glass-onion" }],
  ["80234304", { title: "The Queen's Gambit" }],
]);

const covers = [
  ".title-card", ".title-card-container", "[data-uia='title-card']", "a.slider-refocus",
  "a[href*='/watch/']", "a[href*='/title/']", "a[href*='jbv=']", ".boxart-container",
  ".titleCard--container", ".more-like-this-item",
].join(", ");
const billboard = ".billboard-row, .billboard, [data-uia='billboard'], [data-uia='hero']";
const modal = ".previewModal--container, .previewModal--wrapper, [data-uia='preview-modal'], [role='dialog']";
const episodeHeading = "[data-uia='episodes'] h2, .episodeSelector-header, .episodeSelector .episodeSelector-title";
const sidebar = ".previewModal--detailsMetadata-right, :is(.previewModal--detailsMetadata, .previewModal--info) div:has(> :is(.previewModal--tags, [data-uia='previewModal--tags']))";
const metadata = "[data-uia='metadata'] h2, .previewModal--detailsMetadata .videoMetadata--container, .previewModal--info .videoMetadata--container";
const hero = "[data-uia='hero'], .billboard-row .info .billboard-links, .billboard .info .billboard-links, [data-uia='billboard'] .billboard-links";
const surfaces = [sidebar, episodeHeading, metadata, hero].join(", ");

function text(element: Element | null) {
  if (!element) return;
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll(".lb-ratings-badge").forEach(badge => badge.remove());
  return copy.textContent?.trim();
}

function identify(id: string | undefined, label?: string) {
  if (id && known.has(id)) return known.get(id);
  const title = label?.replace(/^Go to /i, "").trim();
  if (!title || title.length > 160 || /^(play|more info|details|add to my list)$/i.test(title)) return;
  return { title };
}

function titleId(url: string) {
  return /(?:\/(?:watch|title)\/|[?&]jbv=)(\d+)(?:[/?&#]|$)/.exec(url)?.[1];
}

function identifySurface(anchor: Element) {
  const banner = anchor.closest(billboard);
  const dialog = anchor.closest(modal);
  const root = dialog ?? banner;
  const logo = root?.querySelector("img.title-logo[alt], .titleWrapper img[alt], .previewModal--player-titleTreatment-logo[alt], .previewModal--player-titleTreatment img[alt], .previewModal--player-titleTreatmentWrapper img[alt], img[alt].logo, img[alt][class*='titleTreatment'], [data-uia='title-logo'] img[alt]");
  const title = logo?.getAttribute("alt")?.trim() ||
    text(root?.querySelector(".title-text, .previewModal--player-titleTreatment, [data-uia='title-logo']") ?? null) ||
    dialog?.getAttribute("aria-label")?.trim();
  if (banner && !banner.matches("[data-uia='hero']")) {
    return identify(titleId(banner.querySelector("a[href*='/watch/']")?.getAttribute("href") ?? ""), title);
  }
  if (dialog) {
    const id = new URLSearchParams(location.search).get("jbv") ?? undefined;
    const matching = id && /^\d+$/.test(id) ? document.querySelector(`a[href*="/watch/${id}"], a[href*="jbv=${id}"]`) : null;
    return identify(id, title || text(matching?.querySelector(".fallback-text") ?? null) ||
      matching?.querySelector("img[alt]")?.getAttribute("alt") || matching?.getAttribute("aria-label") || undefined);
  }
  return identify(titleId(location.pathname), text(document.querySelector("[data-uia='metadata'] h2, [data-uia='lodp'] h1")));
}

observeCards([covers, surfaces].join(", "), card => {
  if (card.matches(".videoMetadata--container") && card.closest(modal)?.querySelector(sidebar)) return;
  if (card.matches(surfaces)) return identifySurface(card);
  if (card.closest(".episodeSelector, .episode-item, [data-uia='episode-card'], [data-uia='episodes']")) return;
  if (card.matches("a[href*='/watch/']") && !card.querySelector("img, .boxart-container") &&
      !card.matches(".slider-refocus")) return;
  const link = card.matches("a") ? card : card.querySelector("a[href*='/watch/'], a[href*='/title/'], a[href*='jbv='], a.slider-refocus");
  const href = link?.getAttribute("href") ?? "";
  const title = text(card.querySelector(".fallback-text, .title-card-title, .titleCard-title_text")) ||
    card.querySelector("img[alt]")?.getAttribute("alt")?.trim() ||
    (href && link?.getAttribute("aria-label")?.trim()) ||
    (!card.matches("a") && card.getAttribute("aria-label")?.trim()) ||
    card.querySelector(".boxart-container[aria-label]")?.getAttribute("aria-label")?.trim();
  return identify(titleId(href), title);
}, card => card.matches(sidebar) ? "details" : card.matches(episodeHeading) ? "series" :
  card.matches("[data-uia='hero']") ? "hero" : card.matches(surfaces) ? "inline" : "cover",
  { roots: [modal, billboard, "[data-uia='lodp']"].join(", "), surfaces,
    focused: card => {
      if (card.matches(surfaces) && card.closest(modal)) return true;
      const id = new URLSearchParams(location.search).get("jbv");
      if (!id) return false;
      const link = card.matches("a") ? card : card.querySelector("a[href*='/watch/'], a[href*='jbv='], a[href*='/title/']");
      return titleId(link?.getAttribute("href") ?? "") === id;
    } });
