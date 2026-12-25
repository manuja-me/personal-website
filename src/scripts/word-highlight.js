/*
  word-highlight: turns statement words from muted to ink (and <strong> words to accent)
  as the statement scrolls across the viewport. Loaded only on pages that render
  [data-moment="word-highlight"].
*/

const reducedQ =
  typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
const isReduced = () => !!(reducedQ && reducedQ.matches);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function splitWords(el) {
  if (!el.getAttribute("aria-label")) {
    el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
  }
  const words = [];
  const walk = (node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.append(" ");
            return;
          }
          const w = document.createElement("span");
          w.className = "mo-w";
          const inner = document.createElement("span");
          inner.className = "mo-i";
          inner.textContent = part;
          w.append(inner);
          frag.append(w);
          words.push(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && !n.classList.contains("mo-w")) {
        if (n.matches("a[href], button") && !n.getAttribute("aria-label") && n.textContent.trim()) {
          n.setAttribute("aria-label", n.textContent.replace(/\s+/g, " ").trim());
        }
        walk(n);
      }
    });
  };
  walk(el);
  el.querySelectorAll(".mo-w").forEach((w) => w.setAttribute("aria-hidden", "true"));
  return words;
}

function scrub(el, fn, { margin = "25% 0px" } = {}) {
  let on = true;
  let raf = 0;
  let last = -1;
  const tick = () => {
    raf = 0;
    if (!on) return;
    const r = el.getBoundingClientRect();
    const vh = innerHeight;
    const p = clamp((vh - r.top) / (vh + r.height));
    if (p !== last) {
      last = p;
      fn(p, r);
    }
  };
  const req = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(
    (entries) => {
      on = entries[entries.length - 1].isIntersecting;
      removeEventListener("scroll", req);
      removeEventListener("resize", req);
      if (on) {
        addEventListener("scroll", req, { passive: true });
        addEventListener("resize", req);
        req();
      }
    },
    { rootMargin: margin }
  );
  io.observe(el);
  addEventListener("scroll", req, { passive: true });
  addEventListener("resize", req);
  req();
  return {
    destroy() {
      io.disconnect();
      removeEventListener("scroll", req);
      removeEventListener("resize", req);
      if (raf) cancelAnimationFrame(raf);
    },
  };
}

export function mountWordHighlight(root) {
  if (!root || root.dataset.momentMounted === "1") return null;
  let opts = {};
  try {
    opts = JSON.parse(root.dataset.momentOpts || "{}");
  } catch {
    console.warn("word-highlight: invalid data-moment-opts");
  }
  const text = root.matches("p, h2, h3, blockquote")
    ? root
    : root.querySelector(".mo-wh__text") ||
      [...root.querySelectorAll("p, h2, h3, blockquote")].find(
        (p) => !p.matches(".t-label, .t-small, .muted")
      );
  if (!text) return null;

  root.classList.add("mo-wh");
  const words = splitWords(text);
  root.dataset.momentMounted = "1";

  const inCard = !!root.closest(".card, .plan, .result, .knock, [data-card], .bento > *");
  if (inCard || isReduced()) {
    if (inCard) root.dataset.momentStill = "card";
    else root.dataset.momentStill = "reduced";
    words.forEach((w) => w.classList.add("is-on"));
    root.classList.add("is-done");
    return { destroy() {} };
  }

  const from = opts.from ?? 0.85;
  const to = opts.to ?? 0.45;
  let n = -1;
  const s = scrub(text, (_p, r) => {
    const vh = innerHeight;
    const start = vh * from;
    const end = vh * to;
    const t = clamp((start - r.top) / Math.max(1, start - end + r.height));
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    const k = atEnd ? words.length : Math.round(t * words.length);
    if (k === n) return;
    n = k;
    words.forEach((w, i) => w.classList.toggle("is-on", i < k));
  });
  return { destroy: s.destroy };
}

export function initWordHighlight(root = document) {
  const html = document.documentElement;
  html.classList.add("mo-js");
  const els = [...root.querySelectorAll('[data-moment="word-highlight"]')];
  for (const el of els) {
    try {
      mountWordHighlight(el);
    } catch (e) {
      console.warn("word-highlight: mount failed", e);
      el.dataset.momentFailed = e instanceof Error ? e.message : String(e);
      el.classList.add("mo-safe", "is-done");
    }
  }
  if (root === document) html.dataset.momentsReady = String(els.length);
  return els;
}
