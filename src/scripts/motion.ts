export interface MotionRootElement {
  dataset?: {
    motion?: string;
  };
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function isMotionOff(
  rootEl: MotionRootElement | null | undefined = globalThis.document?.documentElement
): boolean {
  return rootEl?.dataset?.motion === "off";
}

export function isHeadlessCapture(
  rootEl: MotionRootElement | null | undefined = globalThis.document?.documentElement
): boolean {
  return (
    /HeadlessChrome/.test(globalThis.navigator?.userAgent ?? "") &&
    rootEl?.dataset?.motion !== "live"
  );
}
