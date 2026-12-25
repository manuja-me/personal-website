const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));

const reduced = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function split(el: HTMLElement): HTMLElement[] {
  if (!el.getAttribute("aria-label")) {
    el.setAttribute("aria-label", (el.textContent ?? "").replace(/\s+/g, " ").trim());
  }
  const words: HTMLElement[] = [];
  const walk = (node: Node) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        (n.textContent ?? "").split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.append(" ");
            return;
          }
          const outer = document.createElement("span");
          outer.className = "mo-w";
          outer.setAttribute("aria-hidden", "true");
          const inner = document.createElement("span");
          inner.className = "mo-i";
          inner.textContent = part;
          outer.append(inner);
          words.push(outer);
          frag.append(outer);
        });
        n.parentNode?.replaceChild(frag, n);
      } else if (n instanceof HTMLElement && !n.classList.contains("mo-w")) {
        if (
          n.matches("a[href], button") &&
          !n.getAttribute("aria-label") &&
          n.textContent?.trim()
        ) {
          n.setAttribute("aria-label", n.textContent.replace(/\s+/g, " ").trim());
        }
        walk(n);
      }
    }
  };
  walk(el);
  return words;
}

function scrub(
  el: Element,
  fn: (progress: number, rect: DOMRect) => void,
  margin = "25% 0px"
): { destroy: () => void } {
  let on = true;
  let raf = 0;
  let last = -1;

  const tick = () => {
    raf = 0;
    if (!on) return;
    const r = el.getBoundingClientRect();
    const vh = innerHeight;
    const p = clamp((vh - r.top) / Math.max(1, vh + r.height));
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

export function mountWordHighlight(root: HTMLElement): { destroy?: () => void } {
  if (root.dataset.momentMounted === "1") return {};

  let opts: { from?: number; to?: number } = {};
  try {
    opts = JSON.parse(root.dataset.momentOpts || "{}") as { from?: number; to?: number };
  } catch {
    // Use default bounds when data-moment-opts is invalid JSON
  }

  const text = root.matches("p, h2, h3, blockquote")
    ? root
    : root.querySelector<HTMLElement>(".mo-wh__text") ||
      [...root.querySelectorAll<HTMLElement>("p, h2, h3, blockquote")].find(
        (p) => !p.matches(".t-label, .t-small, .muted")
      );
  if (!text) return {};

  root.classList.add("mo-wh");
  const words = split(text);
  root.dataset.momentMounted = "1";

  if (reduced()) {
    words.forEach((w) => w.classList.add("is-on"));
    root.classList.add("is-done");
    root.dataset.momentStill = "reduced";
    return {};
  }

  const from = opts.from ?? 0.85;
  const to = opts.to ?? 0.45;
  let activeCount = -1;

  const s = scrub(text, (_progress, r) => {
    const vh = innerHeight;
    const start = vh * from;
    const end = vh * to;
    const t = clamp((start - r.top) / Math.max(1, start - end + r.height));
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    const k = atEnd ? words.length : Math.round(t * words.length);
    if (k === activeCount) return;
    activeCount = k;
    words.forEach((w, i) => w.classList.toggle("is-on", i < k));
  });

  return { destroy: s.destroy };
}
