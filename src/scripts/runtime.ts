import { createCopyResetTimer, getClipboard, writeClipboardText } from "../lib/clipboard.ts";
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

  return {
    close: () => {
      if (nav.classList.contains("is-open")) setOpen(false);
    },
    isOpen: () => nav.classList.contains("is-open"),
  };
}

/* ---------------------------------------------------------------- lazy command-palette */
export interface CommandPaletteTriggerOptions {
  beforeOpen?: () => void;
  loadPalette?: () => Promise<typeof import("./command-palette")>;
}

export function initCommandPaletteTrigger(
  doc: Document = document,
  win: Window = window,
  opts: CommandPaletteTriggerOptions = {}
) {
  const triggers = [...doc.querySelectorAll<HTMLButtonElement>("[data-command-trigger]")];
  const isApple =
    typeof win.navigator?.userAgent === "string" &&
    /\b(?:mac|iphone|ipad|ipod)\b/i.test(win.navigator.userAgent);

  if (!isApple) {
    triggers.forEach((btn) => {
      const kbd = btn.querySelector<HTMLElement>(".cmd-trigger__kbd");
      if (kbd) kbd.textContent = "Ctrl K";
    });
  }

  let palettePromise: Promise<typeof import("./command-palette")> | null = null;
  const load = () => {
    if (!palettePromise) {
      palettePromise = (opts.loadPalette ?? (() => import("./command-palette")))().catch((err) => {
        palettePromise = null;
        throw err;
      });
    }
    return palettePromise;
  };

  const invoke = (mode: "open" | "toggle", trigger: HTMLElement | null) => {
    opts.beforeOpen?.();
    load()
      .then((mod) =>
        mode === "toggle"
          ? mod.toggleCommandPalette({ trigger })
          : mod.openCommandPalette({ trigger })
      )
      .catch(() => {
        // Ignore dynamic import failures
      });
  };

  triggers.forEach((btn) => {
    btn.addEventListener("click", () => {
      invoke("open", btn);
    });
  });

  doc.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      invoke("toggle", doc.activeElement as HTMLElement | null);
    }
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

/* ---------------------------------------------------------------- lazy contact form */
function initLazyContactForm() {
  const form = document.querySelector<HTMLFormElement>("#contact-form");
  if (!form) return;

  const contactSection = document.querySelector<HTMLElement>("#contact") ?? form;
  let contactFormPromise: Promise<typeof import("../lib/contactForm")> | null = null;
  let contactFormReady = false;
  let pendingSubmit = false;
  let observer: IntersectionObserver | null = null;

  const cleanupTriggers = () => {
    observer?.disconnect();
    observer = null;
    window.removeEventListener("hashchange", onHashChange);
    form.removeEventListener("focusin", triggerLoad);
    form.removeEventListener("pointerdown", triggerLoad);
  };

  const loadContactForm = () => {
    if (!contactFormPromise) {
      cleanupTriggers();
      contactFormPromise = import("../lib/contactForm")
        .then((mod) => {
          mod.initContactForm(form);
          contactFormReady = true;
          form.removeEventListener("submit", onEarlySubmit);
          return mod;
        })
        .catch((error) => {
          contactFormPromise = null;
          throw error;
        });
    }
    return contactFormPromise;
  };

  const triggerLoad = () => {
    loadContactForm().catch(() => {
      // Native form submission remains available if the dynamic chunk fails to load.
    });
  };

  const onHashChange = () => {
    if (location.hash === "#contact") {
      triggerLoad();
    }
  };

  const onEarlySubmit = (event: SubmitEvent) => {
    if (contactFormReady) return;
    event.preventDefault();
    if (pendingSubmit) return;
    pendingSubmit = true;
    loadContactForm()
      .then(() => {
        form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      })
      .catch(() => {
        // Allow retry if the dynamic import failed transiently.
      })
      .finally(() => {
        pendingSubmit = false;
      });
  };

  form.addEventListener("submit", onEarlySubmit);

  const hasProjectParam = new URLSearchParams(location.search).has("project");
  if (location.hash === "#contact" || hasProjectParam || !("IntersectionObserver" in window)) {
    triggerLoad();
  } else {
    window.addEventListener("hashchange", onHashChange);
    form.addEventListener("focusin", triggerLoad, { once: true });
    form.addEventListener("pointerdown", triggerLoad, { once: true });
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          triggerLoad();
          break;
        }
      },
      { rootMargin: "400px 0px" }
    );
    observer.observe(contactSection);
  }
}

/* ---------------------------------------------------------------- copy email */
function initCopyEmail() {
  const copy = document.querySelector<HTMLButtonElement>("button[data-email]");
  const copyStatus = document.querySelector<HTMLElement>(".copy-status");
  const clipboard = getClipboard();
  if (copy && copyStatus && clipboard) {
    copy.hidden = false;
    const resetTimer = createCopyResetTimer(() => {
      copy.classList.remove("copied");
      copyStatus.textContent = "";
    });
    copy.addEventListener("click", async () => {
      resetTimer.cancel();
      const result = await writeClipboardText(copy.dataset.email!, clipboard);
      if (result === "copied") {
        copy.classList.add("copied");
        copyStatus.textContent = "Email address copied";
      } else {
        copyStatus.textContent = "Select the email address to copy it manually.";
      }
      resetTimer.schedule();
    });
  }
}

/* ---------------------------------------------------------------- start */
function init() {
  const html = document.documentElement;
  const nav = initNav();
  initCommandPaletteTrigger(document, window, {
    beforeOpen: () => nav?.close(),
  });
  if (!isMotionOff(html)) {
    if (!html.hasAttribute("data-motion")) html.setAttribute("data-motion", "");
    try {
      initReveals();
    } catch {
      // Fall back to visible state if reveals fail
    }
  }
  initWordHighlight();
  initCopyEmail();
  initLazyContactForm();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
}
