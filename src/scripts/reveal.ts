export interface RevealElement {
  parentElement: unknown;
  dataset: Record<string, string | undefined>;
  classList: {
    add: (...tokens: string[]) => void;
  };
  style: {
    setProperty: (property: string, value: string) => void;
  };
}

export interface RevealRootElement {
  dataset?: Record<string, string | undefined>;
  classList?: {
    add: (...tokens: string[]) => void;
  };
}

export interface RevealRoot {
  documentElement?: RevealRootElement;
  querySelectorAll?: (selector: string) => Iterable<RevealElement>;
  addEventListener?: (type: string, listener: (event: unknown) => void) => void;
  removeEventListener?: (type: string, listener: (event: unknown) => void) => void;
}

export interface RevealObserverEntry {
  isIntersecting: boolean;
  target: RevealElement;
}

export interface RevealObserverInstance {
  observe: (target: RevealElement) => void;
  unobserve: (target: RevealElement) => void;
  disconnect: () => void;
}

export type RevealObserverConstructor = new (
  callback: (entries: RevealObserverEntry[]) => void,
  options?: IntersectionObserverInit
) => RevealObserverInstance;

export interface InitRevealsOptions {
  staggerMs?: number;
  maxStagger?: number;
  rootEl?: RevealRootElement;
  reduced?: boolean;
  shot?: boolean;
  motionOff?: boolean;
  Observer?: RevealObserverConstructor | null;
}

export interface InitRevealsResult {
  count: number;
  immediate: boolean;
  destroy: () => void;
}

export function initReveals(
  root: RevealRoot | undefined = globalThis.document as unknown as RevealRoot | undefined,
  opts: InitRevealsOptions = {}
): InitRevealsResult {
  const {
    staggerMs = 50,
    maxStagger = 6,
    rootEl = root?.documentElement ??
      (globalThis.document?.documentElement as RevealRootElement | undefined),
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
  const Observer =
    "Observer" in opts
      ? opts.Observer
      : (globalThis.IntersectionObserver as unknown as RevealObserverConstructor | undefined);

  const els = [...(root?.querySelectorAll?.("[data-reveal]") ?? [])].filter(
    (el) => el.dataset?.revealInit !== "1"
  );
  const immediate = !!(reduced || shot || motionOff || !Observer);
  if (!els.length) return { count: 0, immediate, destroy() {} };

  const counts = new Map<unknown, number>();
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
  const pending = new Set(els);
  const reveal = (el: RevealElement) => {
    el.classList.add("is-revealed");
    io.unobserve(el);
    pending.delete(el);
  };
  const io = new Observer(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        reveal(entry.target);
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );

  const onFocusIn = (event: unknown) => {
    let node = (event as { target?: unknown } | null)?.target as
      | { closest?: (selector: string) => RevealElement | null; parentElement?: unknown }
      | null
      | undefined;
    while (node && typeof node.closest === "function") {
      const target = node.closest("[data-reveal]");
      if (!target) break;
      if (pending.has(target)) reveal(target);
      node = target.parentElement as typeof node;
    }
  };
  root?.addEventListener?.("focusin", onFocusIn);

  for (const el of els) io.observe(el);
  return {
    count: els.length,
    immediate: false,
    destroy() {
      io.disconnect();
      root?.removeEventListener?.("focusin", onFocusIn);
    },
  };
}
