import { samples } from "./samples";

const selector = ".title-card, [data-uia='title-card'], a.slider-refocus";

function update(card: Element) {
  const link = card.matches("a") ? card : card.querySelector("a[href]");
  const href = link?.getAttribute("href") ?? "";
  const id = /^(?:https:\/\/www\.netflix\.com)?\/(?:[a-z]{2}(?:-[A-Za-z]{2})?\/)?(?:watch|title)\/(\d+)(?:[/?#]|$)/.exec(href)?.[1];
  const score = id && samples.get(id);
  let badge = card.querySelector(":scope > .rb-badge");
  if (!score) {
    badge?.remove();
    card.classList.remove("rb-anchor");
    return;
  }

  if (!badge) {
    if (getComputedStyle(card).position === "static") card.classList.add("rb-anchor");
    badge = document.createElement("span");
    badge.className = "rb-badge";
    badge.setAttribute("aria-hidden", "true");
    card.append(badge);
  }
  const label = score.toFixed(1);
  if (badge.textContent !== label) badge.textContent = label;
}

function refresh() {
  for (const card of document.querySelectorAll(selector)) {
    if (!card.parentElement?.closest(selector)) update(card);
  }
}

let scheduled = false;
new MutationObserver(() => {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    refresh();
  });
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });

refresh();
