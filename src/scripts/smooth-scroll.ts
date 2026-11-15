import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export let lenisInstance: Lenis | null = null;

export default function initSmoothScroll() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  lenisInstance = new Lenis({
    duration: 1.15,
    autoRaf: false,
    orientation: 'vertical',
    smoothWheel: true,
  });

  lenisInstance.on('scroll', ScrollTrigger.update);
  ScrollTrigger.config({ ignoreMobileResize: true });
  gsap.ticker.add((time) => lenisInstance?.raf(time * 1000), false, true);
  gsap.ticker.lagSmoothing(0);
}

export function scrollToTarget(target: number | string | HTMLElement) {
  if (lenisInstance) {
    lenisInstance.scrollTo(target, { offset: typeof target === 'number' ? 0 : -70 });
  } else {
    if (typeof target === 'number') {
      window.scrollTo({ top: target, behavior: 'smooth' });
    } else if (typeof target === 'string') {
      const el = document.querySelector<HTMLElement>(target);
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY - 70;
        window.scrollTo({ top, behavior: 'smooth' });
      }
    } else if (target instanceof HTMLElement) {
      const top = target.getBoundingClientRect().top + window.scrollY - 70;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  }
}
