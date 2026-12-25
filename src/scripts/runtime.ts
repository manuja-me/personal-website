import { initReveals } from "./reveal";

const html = document.documentElement;
const reducedQ = matchMedia("(prefers-reduced-motion: reduce)");
const reduced = () => reducedQ.matches;
const shot = () => /HeadlessChrome/.test(navigator.userAgent) && html.dataset.motion !== "live";

/* ---------------------------------------------------------------- nav */
function initNav() {
  const nav = document.querySelector<HTMLElement>(".nav");
  if (!nav) return;
  const toggle = nav.querySelector<HTMLButtonElement>(".nav__toggle");
  const bars =
    '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const cross =
    '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  const setOpen = (open: boolean) => {
    nav.classList.toggle("is-open", open);
    document.body.classList.toggle("nav-locked", open);
    if (toggle) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.innerHTML = open ? cross : bars;
    }
  };

  toggle?.addEventListener("click", () => setOpen(!nav.classList.contains("is-open")));

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (nav.classList.contains("is-open")) {
      setOpen(false);
      toggle?.focus();
      return;
    }
    if (document.activeElement instanceof HTMLElement && nav.contains(document.activeElement)) {
      document.activeElement.blur();
    }
  });

  nav.addEventListener("click", (e) => {
    if (
      nav.classList.contains("is-open") &&
      e.target instanceof Element &&
      e.target.closest("a[href]")
    ) {
      setOpen(false);
    }
  });

  window.matchMedia("(min-width: 1024px)").addEventListener("change", (e) => {
    if (e.matches) setOpen(false);
  });
}

/* ---------------------------------------------------------------- hero entrance */
const ENTER_MEDIA =
  "[data-enter-media], .hero__bg, .hero__media, .hero__stage, .hero__art, .hero__window, .hero-visual, .ly-collage";
const ENTER_TEXT = "h1 ~ *, :has(> h1) ~ *, :has(~ h1)";
const ENTER_LEAF =
  "p, dl, ul, ol, a, button, img, picture, video, figure, blockquote, h2, h3, .pill, .btn";

function maskWords(h1: HTMLElement) {
  if (
    h1.matches("[data-ly-letters], [data-enter-whole]") ||
    h1.querySelector(".ly-word, .ly-pic, .ly-mark, svg, img")
  ) {
    return null;
  }
  const own = document.createDocumentFragment();
  own.append(...h1.childNodes);
  const copy = own.cloneNode(true);
  const words: Array<{ outer: HTMLSpanElement; inner: HTMLSpanElement }> = [];

  const walk = (node: Node) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === Node.ELEMENT_NODE) {
        walk(n);
        continue;
      }
      if (n.nodeType !== Node.TEXT_NODE) continue;
      const frag = document.createDocumentFragment();
      (n.textContent ?? "").split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          frag.append(part);
          return;
        }
        const outer = document.createElement("span");
        const inner = document.createElement("span");
        outer.className = "m-w";
        outer.setAttribute("aria-hidden", "true");
        inner.className = "m-w__in";
        inner.textContent = part;
        outer.append(inner);
        frag.append(outer);
        words.push({ outer, inner });
      });
      n.parentNode?.replaceChild(frag, n);
    }
  };
  walk(copy);

  const hasLabel = h1.hasAttribute("aria-label");
  if (!hasLabel) h1.setAttribute("aria-label", (own.textContent ?? "").replace(/\s+/g, " ").trim());
  h1.append(copy);

  const lines: HTMLElement[][] = [];
  let top: number | null = null;
  for (const { outer, inner } of words) {
    const t = outer.getBoundingClientRect().top;
    if (top === null || Math.abs(t - top) > 3) {
      lines.push([]);
      top = t;
    }
    lines[lines.length - 1].push(inner);
  }

  return {
    lines,
    restore() {
      h1.replaceChildren(own);
      if (!hasLabel) h1.removeAttribute("aria-label");
    },
  };
}

function enterSteps(hero: HTMLElement, h1: HTMLElement, media: Element[]): HTMLElement[] {
  const out: HTMLElement[] = [];
  const take = (el: Element) => {
    if (
      !(el instanceof HTMLElement) ||
      el === h1 ||
      el.contains(h1) ||
      out.includes(el) ||
      el.matches("img, picture, video, canvas, .frame__img")
    ) {
      return;
    }
    if (media.includes(el) || media.some((m) => el.contains(m))) return;
    if (el.matches(".btn-row")) {
      [...el.children].forEach(take);
      return;
    }
    const ownText = [...el.childNodes].some(
      (n) => n.nodeType === Node.TEXT_NODE && Boolean(n.textContent?.trim())
    );
    if (ownText || !el.children.length || el.matches(ENTER_LEAF)) out.push(el);
    else [...el.children].forEach(take);
  };
  hero.querySelectorAll(ENTER_TEXT).forEach(take);
  return out
    .filter(
      (el) => !el.closest('[aria-hidden="true"]') && !out.some((o) => o !== el && o.contains(el))
    )
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

function initHeroEnter() {
  const hero = document.querySelector<HTMLElement>('.hero[data-enter]:not([data-enter="off"])');
  if (!hero || hero.classList.contains("is-entered") || hero.classList.contains("is-entering")) {
    return;
  }

  const done = (still = false) => {
    if (still) hero.classList.add("is-still");
    hero.classList.add("is-entered");
  };
  const late = () => setTimeout(done, 1150);

  if (
    !html.classList.contains("m-enter") ||
    reduced() ||
    shot() ||
    hero.getBoundingClientRect().bottom < 0
  ) {
    done(true);
    return;
  }
  if (html.classList.contains("m-enter-done")) {
    late();
    return;
  }

  const h1 = hero.querySelector<HTMLElement>("h1");
  if (!h1) {
    done(true);
    return;
  }

  const media = [...hero.querySelectorAll(ENTER_MEDIA)].filter(
    (m, _i, all) => !all.some((o) => o !== m && o.contains(m))
  );
  const steps = enterSteps(hero, h1, media);
  const EASE = "cubic-bezier(.22, 1, .36, 1)";
  const anims: Array<{ finished: Promise<unknown>; cancel: () => void }> = [];
  let masks: ReturnType<typeof maskWords> = null;
  let over = false;

  const finish = () => {
    if (over) return;
    over = true;
    anims.forEach((a) => {
      try {
        a.cancel();
      } catch {
        // Animation already finished or cancelled
      }
    });
    masks?.restore();
    hero.classList.remove("is-entering");
    done();
  };

  Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise((r) => setTimeout(r, 250))])
    .then(() => {
      if (html.classList.contains("m-enter-done") && !hero.classList.contains("is-entering")) {
        over = true;
        late();
        return;
      }
      masks = maskWords(h1);
      hero.classList.add("is-entering");
      const lines = masks ? masks.lines : [[h1]];
      const lineStep = Math.min(80, 240 / Math.max(1, lines.length - 1));

      lines.forEach((ws, k) =>
        ws.forEach((w) =>
          anims.push(
            w.animate(
              masks
                ? [{ transform: "translateY(calc(100% + .2em))" }, { transform: "none" }]
                : [
                    { transform: "translateY(.35em)", opacity: 0 },
                    { transform: "none", opacity: 1 },
                  ],
              { duration: 700, delay: 80 + k * lineStep, easing: EASE, fill: "both" }
            )
          )
        )
      );

      const after = 80 + (lines.length - 1) * lineStep + 220;
      let k = 0;
      steps.forEach((el) => {
        const above = !!(el.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING);
        const timing: KeyframeAnimationOptions = {
          duration: 520,
          delay: above ? 40 : after + Math.min(k++, 6) * 60,
          easing: EASE,
          fill: "both",
        };
        anims.push(
          el.animate([{ opacity: 0 }, { opacity: 1 }], timing),
          el.animate([{ transform: "translateY(12px)" }, { transform: "none" }], {
            ...timing,
            composite: "add",
          })
        );
      });

      anims.push({ finished: new Promise((r) => setTimeout(r, 1150)), cancel() {} });
      Promise.all(anims.map((a) => a.finished)).then(finish, finish);
    })
    .catch(finish);

  setTimeout(finish, 2400);
}

/* ---------------------------------------------------------------- lazy word-highlight */
function initWordHighlight() {
  const targets = [...document.querySelectorAll<HTMLElement>('[data-moment="word-highlight"]')];
  if (!targets.length) return;

  const load = (target: HTMLElement) => {
    import("./word-highlight")
      .then(({ mountWordHighlight }) => {
        mountWordHighlight(target);
      })
      .catch(() => {
        target.classList.add("mo-safe", "is-done");
      });
  };

  if (!("IntersectionObserver" in window)) {
    targets.forEach(load);
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const target = entry.target as HTMLElement;
        io.unobserve(target);
        load(target);
      }
    },
    { rootMargin: "300px 0px" }
  );

  targets.forEach((target) => io.observe(target));
}

/* ---------------------------------------------------------------- start */
function init() {
  initNav();
  if (html.dataset.motion === "off") {
    html.classList.add("m-enter-done");
  } else {
    if (!html.hasAttribute("data-motion")) html.setAttribute("data-motion", "");
    try {
      initHeroEnter();
    } catch {
      document.querySelector(".hero[data-enter]")?.classList.add("is-entered");
    }
    try {
      initReveals();
    } catch {
      // Fall back to visible state if reveals fail
    }
  }
  initWordHighlight();
  html.dataset.ready = "1";
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
