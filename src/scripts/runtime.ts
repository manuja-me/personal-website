import { isMotionOff } from "./motion.ts";
import { initReveals } from "./reveal.ts";

const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/* ---------------------------------------------------------------- nav */
export function initNav(doc: Document = document, win: Window = window) {
  const nav = doc.querySelector<HTMLElement>(".nav");
  if (!nav) return;
  const toggle = nav.querySelector<HTMLButtonElement>(".nav__toggle");
  const bar = nav.querySelector<HTMLElement>(".nav__bar");
  const outsideHeaderItems = nav.querySelectorAll<HTMLElement>(".skip-link, .nav__logo");

  const isVisibleFocusable = (el: HTMLElement) => {
    if (el.inert || el.hidden || el.closest("[inert], [hidden]")) return false;
    const style = typeof win.getComputedStyle === "function" ? win.getComputedStyle(el) : null;
    if (style && (style.display === "none" || style.visibility === "hidden")) return false;
    if (typeof el.getClientRects === "function" && el.getClientRects().length === 0) return false;
    return true;
  };

  const getOpenFocusables = () =>
    [...nav.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(isVisibleFocusable);

  const setOpen = (open: boolean) => {
    nav.classList.toggle("is-open", open);
    doc.body.classList.toggle("nav-locked", open);
    if (toggle) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    }
    if (bar) {
      if (open) {
        bar.setAttribute("role", "dialog");
        bar.setAttribute("aria-modal", "true");
        bar.setAttribute("aria-label", "Site navigation");
      } else {
        bar.removeAttribute("role");
        bar.removeAttribute("aria-modal");
        bar.removeAttribute("aria-label");
      }
    }
    outsideHeaderItems.forEach((el) => {
      el.inert = open;
    });
    doc.querySelectorAll<HTMLElement>("main, footer").forEach((el) => {
      el.inert = open;
    });
    if (open) {
      getOpenFocusables()[0]?.focus();
    }
  };

  toggle?.addEventListener("click", () => {
    const wasOpen = nav.classList.contains("is-open");
    setOpen(!wasOpen);
    if (wasOpen) toggle.focus();
  });

  doc.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (nav.classList.contains("is-open")) {
        setOpen(false);
        toggle?.focus();
      }
      return;
    }
    if (e.key !== "Tab" || !nav.classList.contains("is-open")) return;
    const focusables = getOpenFocusables();
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = doc.activeElement;
    if (e.shiftKey) {
      if (active === first || !focusables.includes(active as HTMLElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last || !focusables.includes(active as HTMLElement)) {
      e.preventDefault();
      first.focus();
    }
  });

  nav.addEventListener("click", (e) => {
    const clickTarget = e.target as Element | null;
    if (!nav.classList.contains("is-open") || typeof clickTarget?.closest !== "function") return;
    const link = clickTarget.closest<HTMLAnchorElement>("a[href]");
    if (!link) return;
    setOpen(false);
    const href = link.getAttribute("href");
    if (href && href.startsWith("#") && href.length > 1) {
      const target = doc.getElementById(href.slice(1));
      if (target) {
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus();
      }
    }
  });

  win.matchMedia("(min-width: 1024px)").addEventListener("change", (e) => {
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
        // Text remains visible without progressive word-highlight enhancement.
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

/* ---------------------------------------------------------------- footer */
function initFooter() {
  const copy = document.querySelector<HTMLButtonElement>("button[data-email]");
  const copyStatus = document.querySelector<HTMLElement>(".copy-status");
  if (copy && copyStatus && navigator.clipboard) {
    copy.hidden = false;
    let timer: number;
    copy.addEventListener("click", async () => {
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(copy.dataset.email!);
        copy.classList.add("copied");
        copyStatus.textContent = "Email address copied";
      } catch {
        copyStatus.textContent = "Select the email address to copy it manually.";
      }
      timer = window.setTimeout(() => {
        copy.classList.remove("copied");
        copyStatus.textContent = "";
      }, 2500);
    });
  }

  const form = document.querySelector<HTMLFormElement>("#contact-form");
  if (form) {
    let loaded = false;
    const loadForm = () => {
      if (loaded) return;
      loaded = true;
      import("../lib/contactForm.ts")
        .then(({ initContactForm }) => {
          initContactForm(form);
        })
        .catch(() => {
          // Native form submission remains available if script loading fails.
        });
    };

    const wantsImmediate =
      location.search.includes("project=") ||
      location.hash === "#contact" ||
      !("IntersectionObserver" in window);

    if (wantsImmediate) {
      loadForm();
    } else {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            io.disconnect();
            loadForm();
          }
        },
        { rootMargin: "400px 0px" }
      );
      io.observe(form);
      form.addEventListener("focusin", loadForm, { once: true });
    }
  }
}

/* ---------------------------------------------------------------- start */
function init() {
  const html = document.documentElement;
  initNav();
  initFooter();
  if (!isMotionOff(html)) {
    if (!html.hasAttribute("data-motion")) html.setAttribute("data-motion", "");
    try {
      initReveals();
    } catch {
      // Fall back to visible state if reveals fail
    }
  }
  initWordHighlight();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
}
