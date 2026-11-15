import Lenis from 'lenis';

export let lenisInstance: Lenis | null = null;

export default function initSmoothScroll() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  lenisInstance = new Lenis({
    duration: 1.15,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    orientation: 'vertical',
    smoothWheel: true,
  });

  function raf(time: number) {
    lenisInstance?.raf(time);
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);
}

export function scrollToTarget(target: number | string | HTMLElement) {
  lenisInstance?.scrollTo(target, { offset: typeof target === 'number' ? 0 : -70 });
}
