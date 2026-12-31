import { observeCards } from "../content";

const known = new Map([
  ["80186608", { title: "The Irishman", slug: "the-irishman-2019" }],
  ["80091936", { title: "Okja" }],
  ["80223779", { title: "Marriage Story", slug: "marriage-story-2019" }],
  ["81458416", { title: "Glass Onion", slug: "glass-onion" }],
  ["80234304", { title: "The Queen's Gambit" }],
]);

const selector = [
  ".title-card", ".title-card-container", "[data-uia='title-card']", "a.slider-refocus",
  "a[href*='/watch/']", "a[href*='/title/']", "a[href*='jbv=']", ".boxart-container",
].join(", ");

observeCards(selector, card => {
  const link = card.matches("a") ? card : card.querySelector("a[href*='/watch/'], a[href*='/title/'], a[href*='jbv='], a.slider-refocus");
  const href = link?.getAttribute("href") ?? "";
  const id = /(?:\/(?:watch|title)\/|[?&]jbv=)(\d+)(?:[/?&#]|$)/.exec(href)?.[1];
  if (id && known.has(id)) return known.get(id);

  const title = card.querySelector(".fallback-text, .title-card-title")?.textContent?.trim() ||
    card.querySelector("img[alt]")?.getAttribute("alt")?.trim() ||
    (href && link?.getAttribute("aria-label")?.trim()) ||
    (!card.matches("a") && card.getAttribute("aria-label")?.trim()) ||
    card.querySelector(".boxart-container[aria-label]")?.getAttribute("aria-label")?.trim();
  if (!title || title.length > 160 || /^(play|more info|details|add to my list)$/i.test(title)) return;
  return { title };
});
