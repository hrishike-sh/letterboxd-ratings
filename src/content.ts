function update(card: Element, score: number | undefined) {
  let badge = card.querySelector(":scope > .lb-ratings-badge");
  if (score === undefined) {
    badge?.remove();
    card.classList.remove("lb-ratings-anchor");
    return;
  }

  if (!badge) {
    if (getComputedStyle(card).position === "static") card.classList.add("lb-ratings-anchor");
    badge = document.createElement("span");
    badge.className = "lb-ratings-badge";
    badge.setAttribute("aria-hidden", "true");
    card.append(badge);
  }
  const label = score.toFixed(1);
  if (badge.textContent !== label) badge.textContent = label;
}

export function observeCards(selector: string, ratingFor: (card: Element) => number | undefined) {
  const pending = new Set<Element>();
  let scheduled = false;

  function queueCard(element: Element) {
    let card = element.closest(selector);
    if (!card) return;
    // A link may match inside a wrapper that owns the badge.
    let wrapper = card.parentElement?.closest(selector);
    while (wrapper) {
      card = wrapper;
      wrapper = card.parentElement?.closest(selector);
    }
    pending.add(card);
  }

  function collect(root: Element) {
    queueCard(root);
    for (const card of root.querySelectorAll(selector)) queueCard(card);
  }

  function flush() {
    scheduled = false;
    for (const card of pending) {
      if (card.isConnected) {
        update(card, ratingFor(card));
      }
    }
    pending.clear();
  }

  new MutationObserver(records => {
    for (const record of records) {
      if (record.target instanceof Element) {
        queueCard(record.target);
      }
      for (const node of record.addedNodes) {
        if (node instanceof Element) collect(node);
      }
    }
    if (pending.size && !scheduled) {
      scheduled = true;
      requestAnimationFrame(flush);
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });

  collect(document.body);
  flush();
}
