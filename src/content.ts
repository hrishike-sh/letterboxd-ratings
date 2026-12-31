import { normalize } from "./ratings";

declare const RATINGS_API: string;

type Placement = "details" | "cover" | "inline" | "hero" | "series" | "featured" | "recommendation";

function render(card: Element, score: number | undefined, placement: Placement, slug?: string) {
  let badge = card.querySelector(":scope > .lb-ratings-badge");
  if (score === undefined) {
    badge?.remove();
    card.classList.remove("lb-ratings-anchor");
    return;
  }

  if (!badge) {
    if (["cover", "hero", "featured", "recommendation"].includes(placement) && getComputedStyle(card).position === "static") card.classList.add("lb-ratings-anchor");
    badge = document.createElement(slug ? "a" : "span");
    badge.className = "lb-ratings-badge";
    if (!slug) badge.setAttribute("role", "img");
    card.append(badge);
  }
  if (slug && badge instanceof HTMLAnchorElement) {
    const url = "https://letterboxd.com/film/" + encodeURIComponent(slug) + "/";
    if (badge.href !== url) badge.href = url;
    badge.target = "_blank";
    badge.rel = "noopener noreferrer";
    badge.title = "Open on Letterboxd (unofficial extension)";
    badge.onclick = event => event.stopPropagation();
  }
  const label = score.toFixed(2);
  if (badge.textContent !== label || badge.getAttribute("data-placement") !== placement) {
    badge.setAttribute("data-placement", placement);
    badge.setAttribute("aria-label", (slug ? "Open on Letterboxd, " : "Letterboxd ") + (placement === "series" ? "series " : "") + "rating " + label + " out of 5");
    badge.textContent = label;
  }
}

export function observeCards(
  selector: string,
  identify: (card: Element) => { title: string; slug?: string } | undefined,
  placement: (card: Element) => Placement,
  context: { roots: string; surfaces: string; focused: (card: Element) => boolean;
    discover: (root: Element) => void },
) {
  function update(card: Element, score: number | undefined) {
    const mode = placement(card);
    const film = mode === "details" || mode === "featured" ? identify(card) : undefined;
    const host = mode === "recommendation" ?
      card.querySelector(".titleCard-imageWrapper, .boxart-container, [data-uia='title-card-image']") ?? card : card;
    if (host !== card) card.querySelector(":scope > .lb-ratings-badge")?.remove();
    render(host, score, mode, film?.slug ?? (film && normalize(film.title)));
  }
  const contextState = globalThis as typeof globalThis & { ratingsActive?: boolean };
  if (contextState.ratingsActive) return;
  contextState.ratingsActive = true;
  const pending = new Set<Element>();
  let scheduled = false;

  const visible = new WeakSet<Element>();
  type RequestState = { key: string; focused: boolean; score?: number; loading: boolean; error?: string };
  const current = new WeakMap<Element, RequestState>();
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type === "ping") { reply(true); return; }
    if (message?.type !== "diagnostics") return;
    const cards = Array.from(document.querySelectorAll(selector)).filter(card =>
      visible.has(card) && !card.parentElement?.closest(selector));
    const states = cards.map(card => current.get(card)).filter(state => state !== undefined);
    reply({
      cards: cards.length,
      identified: states.length,
      badges: cards.filter(card => card.querySelector(".lb-ratings-badge")).length,
      loading: states.filter(state => state.loading).length,
      error: states.find(state => state.error)?.error,
    });
  });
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
    const focused = context.focused(card);
    const prior = current.get(card);
    if (prior && prior.key === key && !(focused && !prior.focused && prior.score === undefined)) {
      prior.focused = focused;
      update(card, prior.score);
      return;
    }
    current.delete(card);
    update(card, undefined);
    if (!film || !visible.has(card)) return;

    const request: RequestState = { key, focused, loading: true };
    current.set(card, request);
    chrome.runtime.sendMessage({ type: "rating", ...film, focused }).then(score => {
      request.loading = false;
      if (typeof score === "string") request.error = score;
      if (current.get(card) !== request || !card.isConnected || JSON.stringify(identify(card)) !== key) return;
      if (score?.retryIn) {
        const delay = score.retryIn + Math.random() * 1500;
        setTimeout(() => {
          if (current.get(card) !== request || !card.isConnected || request.loading) return;
          current.delete(card);
          if (visible.has(card) && chrome.runtime.id) refresh(card);
        }, delay);
        score = score.score;
      }
      if (typeof score === "number") {
        request.score = score;
        update(card, score);
      }
    }).catch(() => {
      request.loading = false;
      request.error = "Waiting for the extension to reconnect.";
    });
  }

  if (RATINGS_API) chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !Object.keys(changes).some(key => key.startsWith(RATINGS_API + ":"))) return;
    for (const card of document.querySelectorAll(selector)) {
      const state = current.get(card);
      if (!state || state.loading) continue;
      const film = identify(card);
      if (!film || JSON.stringify(film) !== state.key) continue;
      const slug = film.slug ?? normalize(film.title);
      const record = changes[RATINGS_API + ":" + slug]?.newValue as { title: string; score: number | null } | undefined;
      if (!record || record.title !== normalize(film.title)) continue;
      state.error = undefined;
      state.score = record.score ?? undefined;
      update(card, state.score);
    }
  });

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
    context.discover(root);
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

  const observer = new MutationObserver(records => {
    if (!chrome.runtime.id && "getManifest" in chrome.runtime) {
      observer.disconnect();
      visibility.disconnect();
      return;
    }
    for (const record of records) {
      const target = record.target instanceof Element ? record.target : record.target.parentElement;
      if (target && !target.closest(".lb-ratings-badge")) {
        queueCard(target);
        const root = target.closest(context.roots);
        if (root) for (const anchor of root.querySelectorAll(context.surfaces)) queueCard(anchor);
      }
      for (const node of record.addedNodes) {
        if (node instanceof Element) collect(node);
      }
    }
    if (pending.size && !scheduled) {
      scheduled = true;
      requestAnimationFrame(flush);
    }
  });
  observer.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["href", "alt", "aria-label"] });

  // Netflix changes jbv with pushState, sometimes before mounting the dialog.
  function routeChanged() {
    for (const card of document.querySelectorAll(selector)) {
      if (visible.has(card)) refresh(card);
    }
  }
  window.navigation?.addEventListener("currententrychange", routeChanged);
  window.addEventListener("popstate", routeChanged);

  collect(document.body);
  flush();
}
