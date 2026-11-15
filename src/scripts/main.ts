import initSmoothScroll from './smooth-scroll';
import initButtons from './buttons';
import initMagnetic from './magnetic';
import initSignalField from './signal-field';
import initSignalLine from './signal-line';
import initNavbar from './navbar';
import initCapabilities from './capabilities';
import initFooter from './footer';
import initTransition from './page-transition';
import initViewChip from './view-chip';
import initReveal from './reveal';

export function initApp() {
  if (typeof window === 'undefined') return;

  // Add js class to root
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
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
