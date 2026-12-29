export interface ActiveProjectFilters {
  category: string | null;
  query: string | null;
  tech: string | null;
}

export interface ResolveActiveCategoryOptions {
  search: string;
  referrer: string;
  origin: string;
  storedCategory: string | null;
  categories: Record<string, string>;
}

export interface ResolveActiveProjectFiltersOptions {
  search: string;
  referrer: string;
  origin: string;
  storedFilters: Partial<ActiveProjectFilters> | null;
  categories: Record<string, string>;
}

export function isValidCategory(
  value: string | null | undefined,
  categories: Record<string, string>
): value is string {
  return typeof value === "string" && Object.hasOwn(categories, value);
}

export function isProjectsArchiveReferrer(referrer: string, origin: string): boolean {
  if (!referrer || !origin) return false;
  try {
    const refUrl = new URL(referrer);
    return refUrl.origin === origin && /^\/projects\/?$/.test(refUrl.pathname);
  } catch {
    return false;
  }
}

export function resolveActiveCategory({
  search,
  referrer,
  origin,
  storedCategory,
  categories,
}: ResolveActiveCategoryOptions): string | null {
  const params = new URLSearchParams(search);
  if (params.has("category")) {
    const queryCategory = params.get("category");
    return isValidCategory(queryCategory, categories) ? queryCategory : null;
  }

  if (isProjectsArchiveReferrer(referrer, origin) && isValidCategory(storedCategory, categories)) {
    return storedCategory;
  }

  return null;
}

const trimOrNull = (value: string | null | undefined): string | null =>
  (value ?? "").trim() || null;

export function resolveActiveProjectFilters({
  search,
  referrer,
  origin,
  storedFilters,
  categories,
}: ResolveActiveProjectFiltersOptions): ActiveProjectFilters {
  const params = new URLSearchParams(search);
  const source =
    params.has("category") || params.has("q") || params.has("tech")
      ? { category: params.get("category"), query: params.get("q"), tech: params.get("tech") }
      : isProjectsArchiveReferrer(referrer, origin)
        ? storedFilters
        : null;

  return {
    category: isValidCategory(source?.category, categories) ? source.category : null,
    query: trimOrNull(source?.query),
    tech: trimOrNull(source?.tech),
  };
}
