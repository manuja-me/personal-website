/*
  taste-skill motion.js - the moving half of the micro-interaction layer (motion.css is the rest).
  Load it once, after system.js (motion.css needs no attribute; <html data-motion="off"> turns the layer off, JS too):
    <script type="module" src="assets/motion/motion.js"></script>
  It starts by itself. references/motion.md says what moves and how fast.

  - scroll reveals: [data-reveal] elements reveal via ./reveal.js.

  Under prefers-reduced-motion: reveals appear immediately.
*/
import { initReveals } from './reveal.js';

const html = document.documentElement;

/* ---------------------------------------------------------------- start */
export function init() {
  if (html.dataset.motion === 'off') return;
  if (!html.hasAttribute('data-motion')) html.setAttribute('data-motion', '');
  try { initReveals(); } catch (e) { console.warn('motion.js: reveal', e); }
}
/** call again after the page adds markup */
export const refresh = init;
export default { init, refresh };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();
