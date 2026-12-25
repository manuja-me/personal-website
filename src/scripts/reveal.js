export function initReveals(root = globalThis.document, opts = {}) {
  const {
    staggerMs = 50,
    maxStagger = 6,
    rootEl = root?.documentElement ?? globalThis.document?.documentElement,
  } = opts;
  const reduced =
    opts.reduced ??
    (typeof matchMedia === "function"
      ? matchMedia("(prefers-reduced-motion: reduce)").matches
      : false);
  const shot =
    opts.shot ??
    (/HeadlessChrome/.test(globalThis.navigator?.userAgent ?? "") &&
      rootEl?.dataset?.motion !== "live");
  const motionOff = opts.motionOff ?? rootEl?.dataset?.motion === "off";
  const Observer = "Observer" in opts ? opts.Observer : globalThis.IntersectionObserver;

  const els = [...(root?.querySelectorAll?.("[data-reveal]") ?? [])].filter(
    (el) => el.dataset?.revealInit !== "1"
  );
  const immediate = !!(reduced || shot || motionOff || !Observer);
  if (!els.length) return { count: 0, immediate, destroy() {} };

  const counts = new Map();
  for (const el of els) {
    const parent = el.parentElement ?? null;
    const idx = counts.get(parent) ?? 0;
    counts.set(parent, idx + 1);
    const raw = el.dataset.revealDelay?.trim();
    const delay = raw
      ? /^-?\d+(?:\.\d+)?$/.test(raw)
        ? `${raw}ms`
        : raw
      : `${Math.min(idx, maxStagger) * staggerMs}ms`;
    el.style.setProperty("--reveal-delay", delay);
    el.dataset.revealInit = "1";
  }

  if (immediate) {
    for (const el of els) el.classList.add("is-revealed");
    return { count: els.length, immediate: true, destroy() {} };
  }

  rootEl?.classList?.add("m-reveal-ready");
  const io = new Observer(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-revealed");
        io.unobserve(entry.target);
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );

  for (const el of els) io.observe(el);
  return {
    count: els.length,
    immediate: false,
    destroy() {
      io.disconnect();
    },
  };
}
