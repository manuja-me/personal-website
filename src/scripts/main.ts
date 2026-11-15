import initSmoothScroll from './smooth-scroll';
import initButtons from './buttons';
import initMagnetic from './magnetic';
import initSignalField from './signal-field';
import initSignalLine from './signal-line';
import initNavbar from './navbar';
import initCapabilities from './capabilities';
import initFooter from './footer';
import initTransition, { playArrive } from './page-transition';
import initViewChip from './view-chip';
import initReveal from './reveal';
import initNumberFlow from './number-flow';
import playLoader from './loader';
import { onIntro, releaseIntro } from './intro';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function initApp() {
  if (typeof window === 'undefined') return;

  document.documentElement.classList.add('js');

  initSmoothScroll();
  initTransition();
  initButtons();
  initMagnetic();
  initSignalField();
  initSignalLine();
  initNavbar();
  initCapabilities();
  initFooter();
  initViewChip();
  initReveal();
  initNumberFlow();

  const root = document.documentElement;
  if (root.classList.contains('is-loading')) {
    playLoader(releaseIntro);
  } else if (root.classList.contains('is-arriving')) {
    playArrive(releaseIntro);
  } else {
    releaseIntro();
  }

  onIntro(() => {
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    document.dispatchEvent(new CustomEvent('kairo:intro'));
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
