import { observeCards } from "../content";

// Fictional values for checking the overlay, keyed by Netflix title ID.
const samples = new Map([
  ["80186608", 4.1], // The Irishman
  ["80091936", 3.8], // Okja
  ["80223779", 4.2], // Marriage Story
  ["81458416", 3.6], // Glass Onion
  ["80234304", 4.0], // The Queen's Gambit
]);

const selector = ".title-card, [data-uia='title-card'], a.slider-refocus";

observeCards(selector, card => {
  const link = card.matches("a") ? card : card.querySelector("a[href]");
  const href = link?.getAttribute("href") ?? "";
  const id = /^(?:https:\/\/www\.netflix\.com)?\/(?:[a-z]{2}(?:-[A-Za-z]{2})?\/)?(?:watch|title)\/(\d+)(?:[/?#]|$)/.exec(href)?.[1];
  return id ? samples.get(id) : undefined;
});
