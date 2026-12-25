/*
  Bundled motion layer:
  - nav menu hover intent (.m-menu-open)
  - scroll reveals ([data-reveal]) via ./reveal.js
*/
import { initReveals } from "./reveal.js";

const html = document.documentElement;

function nav() {
  const bar = document.querySelector(".nav");
  const links = bar?.querySelector(".nav__links");
  if (!links || bar.dataset.mNav) return;
  bar.dataset.mNav = "1";

  let t = 0;
  bar.querySelectorAll(".nav__item").forEach((item) => {
    const has = !!item.querySelector(".nav__menu");
    item.addEventListener("pointerenter", () => {
      clearTimeout(t);
      if (has) t = setTimeout(() => bar.classList.add("m-menu-open"), 150);
      else bar.classList.remove("m-menu-open");
    });
  });
  bar.addEventListener("pointerleave", () => {
    clearTimeout(t);
    bar.classList.remove("m-menu-open");
  });
}

export function init() {
  if (html.dataset.motion === "off") return;
  if (!html.hasAttribute("data-motion")) html.setAttribute("data-motion", "");
  try {
    nav();
  } catch (e) {
    console.warn("motion.js: nav", e);
  }
  try {
    initReveals();
  } catch (e) {
    console.warn("motion.js: reveal", e);
  }
}

export const refresh = init;
export default { init, refresh };
