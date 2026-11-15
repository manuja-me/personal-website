import gsap from 'gsap';
import { $, $$, motionEnabled } from '@/utils/dom';
import { lenisInstance, scrollToTarget } from '@/scripts/smooth-scroll';

const KEY = 'kairo:transition';
let busy = false;

interface Pending {
  label: string;
  fromRight: boolean;
}

const parts = () => {
  const overlay = $('[data-transition]');
  return {
    overlay,
    cols: overlay ? $$('[data-transition-col]', overlay) : [],
    label: overlay ? $('[data-transition-label]', overlay) : null,
    bar: overlay ? $('[data-transition-bar]', overlay) : null,
  };
};

export const leavePage = (url: URL, label: string, fromRight: boolean) => {
  const { overlay, cols, label: labelEl, bar } = parts();
  if (busy) return;
  if (!overlay || !labelEl || !motionEnabled()) {
    window.location.href = url.href;
    return;
  }
  busy = true;
  lenisInstance?.stop();
  labelEl.textContent = label;
  gsap.set(overlay, { visibility: 'visible', pointerEvents: 'auto' });
  gsap.set(labelEl, { yPercent: 110 });
  gsap.set(bar, { scaleX: 0, opacity: 1 });

  gsap
    .timeline({
      onComplete: () => {
        const pending: Pending = { label, fromRight };
        try {
          sessionStorage.setItem(KEY, JSON.stringify(pending));
        } catch {}
        window.location.href = url.href;
      },
    })
    .fromTo(
      cols,
      { yPercent: 101 },
      { yPercent: 0, duration: 0.75, ease: 'power4.inOut', stagger: { each: 0.05, from: fromRight ? 'end' : 'start' } },
    )
    .to(labelEl, { yPercent: 0, duration: 0.55, ease: 'power3.out' }, '-=0.35')
    .to(bar, { scaleX: 0.55, duration: 0.55, ease: 'power2.out' }, '<');
};

export const playArrive = (done?: () => void) => {
  const root = document.documentElement;
  const { overlay, cols, label, bar } = parts();
  let pending: Pending | null = null;
  try {
    pending = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    sessionStorage.removeItem(KEY);
  } catch {}

  if (!overlay) {
    root.classList.remove('is-arriving');
    done?.();
    return;
  }

  gsap.set(overlay, { visibility: 'visible' });
  gsap.set(cols, { yPercent: 0 });
  gsap.set(label, { yPercent: 0 });
  gsap.set(bar, { scaleX: 0.55 });
  root.classList.remove('is-arriving');
  if (!window.location.hash) window.scrollTo(0, 0);

  gsap
    .timeline({
      delay: 0.05,
      onComplete: () => {
        gsap.set(overlay, { visibility: 'hidden', pointerEvents: 'none' });
        gsap.set(cols, { yPercent: 101 });
        gsap.set(bar, { scaleX: 0, opacity: 1 });
        busy = false;
        lenisInstance?.start();
        done?.();
      },
    })
    .to(bar, { scaleX: 1, duration: 0.35, ease: 'power2.inOut' })
    .to(label, { yPercent: -110, duration: 0.45, ease: 'power3.in' }, '-=0.1')
    .add('lift')
    .to(
      cols,
      {
        yPercent: -101,
        duration: 0.85,
        ease: 'power4.inOut',
        stagger: { each: 0.05, from: pending?.fromRight ? 'end' : 'start' },
      },
      'lift-=0.1',
    )
    .to(bar, { opacity: 0, duration: 0.25 }, 'lift');
};

export const resetTransition = () => {
  const { overlay, cols, label, bar } = parts();
  busy = false;
  document.documentElement.classList.remove('is-arriving');
  if (overlay) gsap.set(overlay, { visibility: 'hidden', pointerEvents: 'none' });
  gsap.set(cols, { yPercent: 101 });
  gsap.set(label, { yPercent: 110 });
  gsap.set(bar, { scaleX: 0, opacity: 1 });
  lenisInstance?.start();
};

const routeLabels: Record<string, string> = {
  '/': 'MANUJA MEDHANKARA',
  '/projects': 'ALL PROJECTS',
  '/404': '404 NOT FOUND',
};

const labelFor = (link: HTMLAnchorElement, url: URL) => {
  if (link.dataset.label) return link.dataset.label;
  const path = url.pathname.replace(/\/$/, '') || '/';
  return routeLabels[path] ?? 'MANUJA';
};

export default function initTransition() {
  if (typeof window === 'undefined') return;

  try {
    if (sessionStorage.getItem(KEY)) {
      playArrive();
    }
  } catch {}

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]');
    if (!link || link.target === '_blank' || link.hasAttribute('download') || link.dataset.noTransition !== undefined)
      return;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;

    // Check if it's the exact same page
    if (url.pathname === window.location.pathname) {
      if (url.hash) {
        event.preventDefault();
        const target = document.querySelector<HTMLElement>(url.hash);
        if (target) {
          scrollToTarget(target);
          history.pushState(null, '', url.hash);
        }
      }
      return;
    }

    event.preventDefault();
    document.dispatchEvent(new CustomEvent('kairo:navigate'));
    leavePage(url, labelFor(link, url), event.clientX > window.innerWidth / 2);
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) resetTransition();
  });
}
