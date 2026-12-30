export type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "theme";

const THEME_COLORS: Record<Theme, string> = {
  dark: "#141518",
  light: "#ffffff",
};

const THEME_BUTTON_LABELS: Record<Theme, string> = {
  dark: "Switch to light mode",
  light: "Switch to dark mode",
};

export function syncTheme(doc: Document = document): void {
  const dark = doc.documentElement.dataset.theme === "dark";
  const currentTheme: Theme = dark ? "dark" : "light";
  const themeBtn = doc.querySelector<HTMLButtonElement>(".theme");
  if (themeBtn) {
    themeBtn.setAttribute("aria-pressed", String(dark));
    themeBtn.setAttribute("aria-label", THEME_BUTTON_LABELS[currentTheme]);
  }
  doc.querySelector("meta[name=theme-color]")?.setAttribute("content", THEME_COLORS[currentTheme]);
}

export function toggleTheme(doc: Document = document, win: Window = window): Theme {
  const root = doc.documentElement;
  const nextTheme: Theme = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = nextTheme;
  try {
    win.localStorage?.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  syncTheme(doc);
  return nextTheme;
}
