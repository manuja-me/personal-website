import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { $, $$, motionEnabled } from '@/utils/dom';

gsap.registerPlugin(ScrollTrigger);

export default function initNavbar() {
  const nav = $('[data-nav]');
  if (!nav) return;

  const pill = $('[data-nav-pill]', nav);
  const highlight = $('[data-nav-highlight]', nav);
  const progress = $('[data-nav-progress]', nav);
  const links = $$<HTMLAnchorElement>('[data-nav-link]', nav);
  const toggle = $('[data-menu-toggle]');
  const menu = $('[data-menu]');
  const menuLinks = $$<HTMLAnchorElement>('[data-menu-link]', menu || document);

  // Nav highlight glide
  if (pill && highlight && links.length) {
    const move = (link: HTMLElement) => {
      const pBox = pill.getBoundingClientRect();
      const lBox = link.getBoundingClientRect();
      gsap.to(highlight, {
        x: lBox.left - pBox.left,
        width: lBox.width,
        opacity: 1,
        duration: 0.35,
        ease: 'power2.out',
      });
    };

    const leave = () => {
      const active = links.find((l) => l.getAttribute('aria-current') === 'page' || l.classList.contains('active'));
      if (active) move(active);
      else gsap.to(highlight, { opacity: 0, duration: 0.3 });
    };

    links.forEach((link) => {
      link.addEventListener('mouseenter', () => move(link));
    });
    pill.addEventListener('mouseleave', leave);
  }

  // Scroll progress line in nav
  if (progress) {
    const updateProgress = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0;
      progress.style.transform = `scaleX(${ratio})`;
    };
    window.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();
  }

  // Auto-hide on scroll down past threshold, reveal on scroll up
  if (motionEnabled()) {
    let hidden = false;
    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self) => {
        const isMenuOpen = document.documentElement.hasAttribute('data-menu-open');
        const shouldHide = self.direction === 1 && self.scroll() > 240 && !isMenuOpen;
        if (shouldHide === hidden) return;
        hidden = shouldHide;
        gsap.to(nav, {
          yPercent: hidden ? -130 : 0,
          duration: hidden ? 0.45 : 0.65,
          ease: hidden ? 'power3.in' : 'expo.out',
        });
      },
    });
  }

  // Mobile menu clip-path
  if (toggle && menu) {
    let isOpen = false;

    const setMenu = (open: boolean) => {
      isOpen = open;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.classList.toggle('overflow-hidden', open);

      if (open) {
        menu.classList.remove('invisible');
        menu.setAttribute('aria-hidden', 'false');
        document.documentElement.setAttribute('data-menu-open', '');
        gsap.fromTo(
          menu,
          { clipPath: 'circle(0% at 95% 4%)' },
          { clipPath: 'circle(150% at 95% 4%)', duration: 0.7, ease: 'power3.inOut' }
        );
      } else {
        document.documentElement.removeAttribute('data-menu-open');
        menu.setAttribute('aria-hidden', 'true');
        gsap.to(menu, {
          clipPath: 'circle(0% at 95% 4%)',
          duration: 0.5,
          ease: 'power3.inOut',
          onComplete: () => {
            if (!isOpen) menu.classList.add('invisible');
          },
        });
      }
    };

    toggle.addEventListener('click', () => setMenu(!isOpen));

    menuLinks.forEach((link) => {
      link.addEventListener('click', () => setMenu(false));
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) setMenu(false);
    });
  }

  // ScrollSpy for active section
  const sections = $$('section[id]');
  if (sections.length && links.length && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            links.forEach((l) => {
              const href = l.getAttribute('href') || '';
              const match = href === `#${id}` || href === `/#${id}`;
              l.classList.toggle('active', match);
              l.classList.toggle('text-bone', match);
              if (match) l.setAttribute('aria-current', 'page');
              else l.removeAttribute('aria-current');
            });
          }
        });
      },
      { rootMargin: '-25% 0px -65% 0px' }
    );
    sections.forEach((s) => observer.observe(s));
  }
}
