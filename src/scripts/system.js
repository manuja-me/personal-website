/*
  Shared page behavior bundled by Astro:
  - nav: mobile sheet toggle, Escape handling, link-tap close, and desktop breakpoint reset.
  - pictures: eager-loads lazy images after load and flags broken images.
*/

function nav() {
  const navEl = document.querySelector(".nav");
  if (!navEl) return;
  const toggle = navEl.querySelector(".nav__toggle");
  const bars =
    '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const cross =
    '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const setOpen = (open) => {
    navEl.classList.toggle("is-open", open);
    document.body.classList.toggle("nav-locked", open);
    if (toggle) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.innerHTML = open ? cross : bars;
    }
  };
  toggle?.addEventListener("click", () => setOpen(!navEl.classList.contains("is-open")));
  navEl.querySelectorAll(".nav__item").forEach((item) => {
    if (!item.querySelector(".nav__menu")) return;
    let btn = item.querySelector(".nav__expand");
    if (!btn) {
      btn = document.createElement("button");
      btn.className = "nav__expand";
      btn.type = "button";
      btn.innerHTML =
        '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      item.querySelector(".nav__link")?.after(btn);
    }
    const label = item.querySelector(".nav__link")?.textContent?.trim() || "section";
    btn.setAttribute("aria-label", `Show ${label} links`);
    btn.setAttribute("aria-expanded", "false");
    btn.addEventListener("click", () => {
      const open = !item.classList.contains("is-expanded");
      item.classList.toggle("is-expanded", open);
      btn.setAttribute("aria-expanded", String(open));
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (navEl.classList.contains("is-open")) {
      setOpen(false);
      toggle?.focus();
      return;
    }
    if (navEl.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  navEl.addEventListener("click", (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (navEl.classList.contains("is-open") && target?.closest("a[href]")) setOpen(false);
  });
  window.matchMedia("(min-width: 1024px)").addEventListener("change", (e) => {
    if (e.matches) setOpen(false);
  });
}

function pictures() {
  const html = document.documentElement;
  let broken = 0;
  const fail = (img) => {
    if (img.dataset.broken != null) return;
    img.dataset.broken = "";
    img.setAttribute("data-placeholder", "");
    html.dataset.broken = String(++broken);
    console.warn(`system.js: a picture did not load: ${img.currentSrc || img.src}`);
  };
  document.querySelectorAll("img").forEach((img) => {
    if (img.complete && img.getAttribute("src") && !img.naturalWidth) {
      img.decode().catch(() => fail(img));
    } else {
      img.addEventListener("error", () => fail(img), { once: true });
    }
  });
  const eager = () =>
    document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
      img.loading = "eager";
    });
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
  if (document.readyState === "complete") idle(eager);
  else window.addEventListener("load", () => idle(eager), { once: true });
}

export function init() {
  nav();
  try {
    pictures();
  } catch (e) {
    console.warn("system.js: pictures", e);
  }
  document.documentElement.dataset.ready = "1";
}

export default { init };
