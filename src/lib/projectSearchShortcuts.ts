import { isEditableElement } from "./commandPalette.ts";

export interface ProjectSearchShortcutsOptions {
  doc?: Pick<Document, "addEventListener" | "removeEventListener" | "querySelector">;
  win?: { navigator?: { userAgent?: string } };
  searchInput: {
    value: string;
    focus: () => void;
    blur: () => void;
    select?: () => void;
    addEventListener: (type: string, listener: (e: KeyboardEvent) => void) => void;
    removeEventListener?: (type: string, listener: (e: KeyboardEvent) => void) => void;
  };
  searchHint?: { textContent: string | null } | null;
  isEditable?: (target: EventTarget | null) => boolean;
  onClear: () => void;
}

export function initProjectSearchShortcuts({
  doc = document,
  win = typeof window !== "undefined" ? window : undefined,
  searchInput,
  searchHint,
  isEditable = isEditableElement,
  onClear,
}: ProjectSearchShortcutsOptions): () => void {
  const isApple =
    typeof win?.navigator?.userAgent === "string" &&
    /\b(?:mac|iphone|ipad|ipod)\b/i.test(win.navigator.userAgent);

  if (!isApple && searchHint) {
    searchHint.textContent = "Ctrl /";
  }

  const handleGlobalKeydown = (e: KeyboardEvent) => {
    if (e.key !== "/" || !(e.metaKey || e.ctrlKey) || e.altKey) return;
    if (isEditable(e.target)) return;
    if (typeof doc.querySelector === "function" && doc.querySelector("dialog[open]")) return;
    e.preventDefault();
    searchInput.focus();
    searchInput.select?.();
  };

  const handleInputKeydown = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    if (searchInput.value.length > 0) {
      onClear();
    } else {
      searchInput.blur();
    }
  };

  doc.addEventListener("keydown", handleGlobalKeydown as EventListener);
  searchInput.addEventListener("keydown", handleInputKeydown);

  return () => {
    doc.removeEventListener("keydown", handleGlobalKeydown as EventListener);
    searchInput.removeEventListener?.("keydown", handleInputKeydown);
  };
}
