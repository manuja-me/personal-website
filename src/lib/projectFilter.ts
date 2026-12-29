export const PROJECT_CATEGORY_STORAGE_KEY = "projects:category";

export interface FilterLink {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
}

export interface FilterControl {
  dataset: { filter?: string };
  setAttribute(name: string, value: string): void;
}

export interface FilterAnimationHandle {
  cancel(): void;
  finished?: Promise<unknown>;
}

export interface FilterRow {
  dataset: { category?: string; search?: string; stack?: string };
  hidden: boolean;
  animate?: (keyframes: Keyframe[], options?: KeyframeAnimationOptions) => FilterAnimationHandle;
  querySelector?: (selector: string) => FilterLink | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function saveSelectedCategory(
  category: string,
  storage: StorageLike | null = typeof sessionStorage !== "undefined" ? sessionStorage : null
): void {
  if (!storage) return;
  try {
    if (category === "all") {
      storage.removeItem(PROJECT_CATEGORY_STORAGE_KEY);
    } else {
      storage.setItem(PROJECT_CATEGORY_STORAGE_KEY, category);
    }
  } catch {
    // Ignore storage access errors in restricted/private contexts
  }
}

export function readSelectedCategory(
  storage: StorageLike | null = typeof sessionStorage !== "undefined" ? sessionStorage : null
): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(PROJECT_CATEGORY_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function withCategoryQuery(href: string, category: string): string {
  const url = new URL(href, "https://example.invalid");
  if (category === "all") {
    url.searchParams.delete("category");
  } else {
    url.searchParams.set("category", category);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export interface ProjectSearchFields {
  title: string;
  description: string;
  categoryLabel: string;
  platform?: string;
  stack: readonly string[];
}

export function buildProjectSearchText({
  title,
  description,
  categoryLabel,
  platform,
  stack,
}: ProjectSearchFields): string {
  return [title, description, categoryLabel, platform ?? "", ...stack]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function buildProjectStackValue(stack: readonly string[]): string {
  return stack
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .join("|");
}

export function matchesProjectQuery(searchText: string | undefined, query: string | null): boolean {
  const normalized = (query ?? "").trim().toLowerCase();
  if (!normalized) return true;
  const haystack = (searchText ?? "").toLowerCase();
  return normalized
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

export function matchesProjectTech(stackValue: string | undefined, tech: string | null): boolean {
  const normalized = (tech ?? "").trim().toLowerCase();
  if (!normalized) return true;
  const tokens = (stackValue ?? "")
    .split(/[|,]/)
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
  return tokens.includes(normalized);
}

export interface ApplyProjectFilterOptions {
  category: string | null;
  query?: string | null;
  tech?: string | null;
  controls: ArrayLike<FilterControl>;
  rows: ArrayLike<FilterRow>;
  status: { textContent: string | null };
  emptyState?: { hidden: boolean } | null;
  animate?: boolean;
  reduced?: boolean;
  staggerMs?: number;
  maxStagger?: number;
  activeAnimations?: Map<unknown, FilterAnimationHandle>;
}

export interface ApplyProjectFilterResult {
  selectedKey: string;
  visibleCount: number;
  animatedCount: number;
}

export function applyProjectFilter({
  category,
  query = null,
  tech = null,
  controls,
  rows,
  status,
  emptyState = null,
  animate = false,
  reduced = false,
  staggerMs = 40,
  maxStagger = 6,
  activeAnimations = new Map(),
}: ApplyProjectFilterOptions): ApplyProjectFilterResult {
  const controlList = Array.from(controls);
  const selected = controlList.find((c) => c.dataset.filter === category) ?? controlList[0];
  const selectedKey = selected?.dataset.filter ?? "all";
  controlList.forEach((c) => c.setAttribute("aria-pressed", String(c === selected)));

  const visibleRows: FilterRow[] = [];
  for (const row of Array.from(rows)) {
    const prev = activeAnimations.get(row);
    if (prev) {
      prev.cancel();
      activeAnimations.delete(row);
    }
    const matchesCategory = selectedKey === "all" || selectedKey === row.dataset.category;
    const matchesQuery = matchesProjectQuery(row.dataset.search, query);
    const matchesTech = matchesProjectTech(row.dataset.stack, tech);
    const visible = matchesCategory && matchesQuery && matchesTech;
    row.hidden = !visible;
    const link = row.querySelector?.("a.project-link");
    const rawHref = link?.getAttribute("href");
    if (link && rawHref) {
      link.setAttribute("href", withCategoryQuery(rawHref, selectedKey));
    }
    if (visible) visibleRows.push(row);
  }

  status.textContent = visibleRows.length === 1 ? "1 project" : `${visibleRows.length} projects`;
  if (emptyState) {
    emptyState.hidden = visibleRows.length > 0;
  }

  let animatedCount = 0;
  if (animate && !reduced) {
    visibleRows.forEach((row, idx) => {
      if (typeof row.animate !== "function") return;
      const anim = row.animate(
        [
          { opacity: 0, transform: "translateY(10px)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 240,
          delay: Math.min(idx, maxStagger) * staggerMs,
          easing: "cubic-bezier(.22, 1, .36, 1)",
          fill: "backwards",
        }
      );
      activeAnimations.set(row, anim);
      const cleanup = () => {
        if (activeAnimations.get(row) === anim) {
          activeAnimations.delete(row);
        }
      };
      anim.finished?.then(cleanup, cleanup);
      animatedCount++;
    });
  }

  return { selectedKey, visibleCount: visibleRows.length, animatedCount };
}

export interface ProjectSearchShortcutsOptions {
  doc?: Pick<Document, "addEventListener" | "removeEventListener" | "querySelector">;
  searchInput: {
    value: string;
    focus: () => void;
    blur: () => void;
    select?: () => void;
    addEventListener: (type: string, listener: (e: KeyboardEvent) => void) => void;
    removeEventListener?: (type: string, listener: (e: KeyboardEvent) => void) => void;
  };
  isEditable?: (target: EventTarget | null) => boolean;
  onClear: () => void;
}

export function initProjectSearchShortcuts({
  doc = document,
  searchInput,
  isEditable,
  onClear,
}: ProjectSearchShortcutsOptions): () => void {
  const checkEditable =
    isEditable ??
    ((target: EventTarget | null) => {
      if (!target || typeof target !== "object") return false;
      const el = target as {
        tagName?: string;
        isContentEditable?: boolean;
        getAttribute?: (name: string) => string | null;
      };
      const tag = (el.tagName ?? "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      if (el.isContentEditable) return true;
      if (typeof el.getAttribute === "function") {
        const attr = el.getAttribute("contenteditable");
        if (attr !== null && attr !== "false") return true;
      }
      return false;
    });

  const handleGlobalKeydown = (e: KeyboardEvent) => {
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (checkEditable(e.target)) return;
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
