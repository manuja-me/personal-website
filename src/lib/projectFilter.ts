export const PROJECT_CATEGORY_STORAGE_KEY = "projects:category";
export const PROJECT_FILTER_STORAGE_KEY = "projects:filter";

export interface ProjectFilterState {
  category: string | null;
  query: string | null;
  tech: string | null;
}

export interface FilterLink {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
}

export interface FilterControl {
  dataset: { filter?: string };
  setAttribute(name: string, value: string): void;
  querySelector?: (selector: string) => { textContent: string | null } | null;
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

export function saveProjectFilterState(
  { category = null, query = null, tech = null }: Partial<ProjectFilterState>,
  storage: StorageLike | null = typeof sessionStorage !== "undefined" ? sessionStorage : null
): void {
  const normalizedCategory = category && category !== "all" ? category : null;
  const normalizedQuery = query?.trim() || null;
  const normalizedTech = tech?.trim() || null;
  saveSelectedCategory(normalizedCategory ?? "all", storage);
  if (!storage) return;
  try {
    if (normalizedCategory || normalizedQuery || normalizedTech) {
      storage.setItem(
        PROJECT_FILTER_STORAGE_KEY,
        JSON.stringify({
          category: normalizedCategory,
          query: normalizedQuery,
          tech: normalizedTech,
        })
      );
    } else {
      storage.removeItem(PROJECT_FILTER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted/private contexts
  }
}

export function readProjectFilterState(
  storage: StorageLike | null = typeof sessionStorage !== "undefined" ? sessionStorage : null
): ProjectFilterState {
  if (!storage) return { category: null, query: null, tech: null };
  try {
    const raw = storage.getItem(PROJECT_FILTER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === "object") {
        const category =
          typeof parsed.category === "string" && parsed.category.trim() && parsed.category !== "all"
            ? parsed.category.trim()
            : null;
        const query =
          typeof parsed.query === "string" && parsed.query.trim() ? parsed.query.trim() : null;
        const tech =
          typeof parsed.tech === "string" && parsed.tech.trim() ? parsed.tech.trim() : null;
        return { category, query, tech };
      }
    }
  } catch {
    return { category: null, query: null, tech: null };
  }
  return {
    category: readSelectedCategory(storage),
    query: null,
    tech: null,
  };
}

export function withProjectFilterQuery(
  href: string,
  { category = null, query = null, tech = null }: Partial<ProjectFilterState>
): string {
  const url = new URL(href, "https://example.invalid");
  if (!category || category === "all") {
    url.searchParams.delete("category");
  } else {
    url.searchParams.set("category", category);
  }
  const normalizedQuery = query?.trim() ?? "";
  if (normalizedQuery) {
    url.searchParams.set("q", normalizedQuery);
  } else {
    url.searchParams.delete("q");
  }
  const normalizedTech = tech?.trim() ?? "";
  if (normalizedTech) {
    url.searchParams.set("tech", normalizedTech);
  } else {
    url.searchParams.delete("tech");
  }
  return `${url.pathname}${url.search}${url.hash}`;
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
  storage?: StorageLike | null;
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
  storage = typeof sessionStorage !== "undefined" ? sessionStorage : null,
}: ApplyProjectFilterOptions): ApplyProjectFilterResult {
  const controlList = Array.from(controls);
  const selected = controlList.find((c) => c.dataset.filter === category) ?? controlList[0];
  const selectedKey = selected?.dataset.filter ?? "all";
  controlList.forEach((c) => c.setAttribute("aria-pressed", String(c === selected)));

  const visibleRows: FilterRow[] = [];
  const categoryCounts: Record<string, number> = { all: 0 };
  for (const row of Array.from(rows)) {
    const prev = activeAnimations.get(row);
    if (prev) {
      prev.cancel();
      activeAnimations.delete(row);
    }
    const matchesCategory = selectedKey === "all" || selectedKey === row.dataset.category;
    const matchesQuery = matchesProjectQuery(row.dataset.search, query);
    const matchesTech = matchesProjectTech(row.dataset.stack, tech);
    if (matchesQuery && matchesTech) {
      categoryCounts.all += 1;
      if (row.dataset.category) {
        categoryCounts[row.dataset.category] = (categoryCounts[row.dataset.category] ?? 0) + 1;
      }
    }
    const visible = matchesCategory && matchesQuery && matchesTech;
    row.hidden = !visible;
    const link = row.querySelector?.("a.project-link");
    const rawHref = link?.getAttribute("href");
    if (link && rawHref) {
      link.setAttribute(
        "href",
        withProjectFilterQuery(rawHref, { category: selectedKey, query, tech })
      );
    }
    if (visible) visibleRows.push(row);
  }

  for (const control of controlList) {
    const countEl = control.querySelector?.(".filter-count");
    if (countEl) {
      const key = control.dataset.filter ?? "all";
      countEl.textContent = String(categoryCounts[key] ?? 0);
    }
  }

  saveProjectFilterState({ category: selectedKey, query, tech }, storage);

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
