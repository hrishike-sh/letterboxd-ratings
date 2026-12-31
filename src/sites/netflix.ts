import { observeCards } from "../content";

const known = new Map([
  ["80186608", { title: "The Irishman", slug: "the-irishman-2019" }],
  ["80091936", { title: "Okja" }],
  ["80223779", { title: "Marriage Story", slug: "marriage-story-2019" }],
  ["81458416", { title: "Glass Onion", slug: "glass-onion" }],
  ["80234304", { title: "The Queen's Gambit" }],
]);

observeCards(".title-card, [data-uia='title-card'], a.slider-refocus", card => {
  const link = card.matches("a") ? card : card.querySelector("a[href]");
  const href = link?.getAttribute("href") ?? "";
  const id = /^(?:https:\/\/www\.netflix\.com)?\/(?:[a-z]{2}(?:-[A-Za-z]{2})?\/)?(?:watch|title)\/(\d+)(?:[/?#]|$)/.exec(href)?.[1];
  if (!id) return;
  const title = link?.getAttribute("aria-label")?.trim() ||
    card.querySelector("img[alt]")?.getAttribute("alt")?.trim() ||
    card.querySelector(".fallback-text")?.textContent?.trim();
  return known.get(id) ?? (title ? { title } : undefined);
});
