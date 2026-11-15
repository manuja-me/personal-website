import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { $$, motionEnabled } from '@/utils/dom';

gsap.registerPlugin(ScrollTrigger);

export default function initReveal() {
  if (typeof window === 'undefined') return;
  if (!motionEnabled()) return;

  const items = $$('[data-reveal]');
  if (items.length) {
    ScrollTrigger.batch(items, {
      start: 'top 88%',
      once: true,
      onEnter: (batch) =>
        gsap.fromTo(
          batch,
          { opacity: 0, y: 28 },
          { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.08, overwrite: 'auto' },
        ),
    });
  }
}
