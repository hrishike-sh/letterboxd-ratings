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
  const label = score.toFixed(2);
  if (badge.textContent !== label) badge.textContent = label;
}

export function observeCards(selector: string, identify: (card: Element) => { title: string; slug?: string } | undefined) {
  const pending = new Set<Element>();
  let scheduled = false;

  const visible = new WeakSet<Element>();
  const current = new WeakMap<Element, { key: string; score?: number }>();
  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        visible.add(entry.target);
        refresh(entry.target);
      } else visible.delete(entry.target);
    }
  });

  function refresh(card: Element) {
    const film = identify(card);
    const key = JSON.stringify(film);
    const prior = current.get(card);
    if (prior && prior.key === key) {
      update(card, prior.score);
      return;
    }
    current.delete(card);
    update(card, undefined);
    if (!film || !visible.has(card)) return;

    const request: { key: string; score?: number } = { key };
    current.set(card, request);
    chrome.runtime.sendMessage({ type: "rating", ...film }).then(score => {
      if (current.get(card) !== request || !card.isConnected || JSON.stringify(identify(card)) !== key) return;
      if (typeof score === "number") {
        request.score = score;
        update(card, score);
      }
    }).catch(() => current.delete(card));
  }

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
        visibility.observe(card);
        refresh(card);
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
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href", "alt", "aria-label"] });

  collect(document.body);
  flush();
}
