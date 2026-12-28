import { isMotionOff } from "./motion";
import { initReveals } from "./reveal";

const html = document.documentElement;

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
  if (!isMotionOff(html)) {
    if (!html.hasAttribute("data-motion")) html.setAttribute("data-motion", "");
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
