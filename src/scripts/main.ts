import initSmoothScroll from './smooth-scroll';
import initButtons from './buttons';
import initMagnetic from './magnetic';
import initSignalField from './signal-field';
import initSignalLine from './signal-line';
import initNavbar from './navbar';
import initCapabilities from './capabilities';
import initFooter from './footer';

export function initApp() {
  if (typeof window === 'undefined') return;

  // Add js class to root
  document.documentElement.classList.add('js');

  initSmoothScroll();
  initButtons();
  initMagnetic();
  initSignalField();
  initSignalLine();
  initNavbar();
  initCapabilities();
  initFooter();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
