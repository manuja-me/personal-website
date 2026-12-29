import {
  buildProjectSearchText,
  buildProjectStackValue,
  matchesProjectQuery,
  matchesProjectTech,
  withProjectFilterQuery,
  type ProjectFilterState,
} from "./projectFilter.ts";

export interface NavProject {
  slug: string;
  title: string;
  category: string;
  description?: string;
  platform?: string;
  stack?: readonly string[];
}

export interface ProjectNavTarget {
  slug: string;
  title: string;
  href: string;
}

export interface ProjectNavigationState {
  activeCategory: string | null;
  backHref: string;
  backLabel: string;
  prev: ProjectNavTarget;
  next: ProjectNavTarget;
}

export interface ResolveActiveCategoryOptions {
  search: string;
  referrer: string;
  origin: string;
  storedCategory: string | null;
  categories: Record<string, string>;
}

export interface ResolveActiveFiltersOptions {
  search: string;
  referrer: string;
  origin: string;
  storedFilter: Partial<ProjectFilterState> | null;
  categories: Record<string, string>;
}

export function isValidCategory(
  value: string | null | undefined,
  categories: Record<string, string>
): value is string {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(categories, value);
}

export function isProjectsArchiveReferrer(referrer: string, origin: string): boolean {
  if (!referrer || !origin) return false;
  try {
    const refUrl = new URL(referrer);
    return (
      refUrl.origin === origin &&
      (refUrl.pathname === "/projects/" || refUrl.pathname === "/projects")
    );
  } catch {
    return false;
  }
}

function normalizeFilterText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function resolveActiveFilters({
  search,
  referrer,
  origin,
  storedFilter,
  categories,
}: ResolveActiveFiltersOptions): ProjectFilterState {
  const params = new URLSearchParams(search);
  const hasExplicitFilter = params.has("category") || params.has("q") || params.has("tech");

  if (hasExplicitFilter) {
    const queryCategory = params.get("category");
    return {
      category: isValidCategory(queryCategory, categories) ? queryCategory : null,
      query: normalizeFilterText(params.get("q")),
      tech: normalizeFilterText(params.get("tech")),
    };
  }

  if (isProjectsArchiveReferrer(referrer, origin) && storedFilter) {
    return {
      category: isValidCategory(storedFilter.category, categories) ? storedFilter.category : null,
      query: normalizeFilterText(storedFilter.query),
      tech: normalizeFilterText(storedFilter.tech),
    };
  }

  return { category: null, query: null, tech: null };
}

export function resolveActiveCategory({
  search,
  referrer,
  origin,
  storedCategory,
  categories,
}: ResolveActiveCategoryOptions): string | null {
  return resolveActiveFilters({
    search,
    referrer,
    origin,
    storedFilter: { category: storedCategory },
    categories,
  }).category;
}

export function getProjectNavigationState(
  currentSlug: string,
  filter: string | Partial<ProjectFilterState> | null,
  projects: readonly NavProject[],
  categories: Record<string, string>
): ProjectNavigationState | null {
  const rawCategory = typeof filter === "string" ? filter : (filter?.category ?? null);
  const rawQuery = typeof filter === "object" && filter ? normalizeFilterText(filter.query) : null;
  const rawTech = typeof filter === "object" && filter ? normalizeFilterText(filter.tech) : null;

  const validCategory = isValidCategory(rawCategory, categories) ? rawCategory : null;
  const hasActiveFilter = Boolean(validCategory || rawQuery || rawTech);

  const scoped = hasActiveFilter
    ? projects.filter((project) => {
        if (validCategory && project.category !== validCategory) return false;
        if (rawQuery) {
          const searchText = buildProjectSearchText({
            title: project.title,
            description: project.description ?? "",
            categoryLabel: categories[project.category] ?? "",
            platform: project.platform,
            stack: project.stack ?? [],
          });
          if (!matchesProjectQuery(searchText, rawQuery)) return false;
        }
        if (rawTech) {
          const stackValue = buildProjectStackValue(project.stack ?? []);
          if (!matchesProjectTech(stackValue, rawTech)) return false;
        }
        return true;
      })
    : projects;
  const scopedIndex = scoped.findIndex((project) => project.slug === currentSlug);

  const useFilterScope = Boolean(hasActiveFilter && scopedIndex !== -1 && scoped.length > 0);
  const list = useFilterScope ? scoped : projects;
  const currentIndex = useFilterScope
    ? scopedIndex
    : projects.findIndex((project) => project.slug === currentSlug);

  if (currentIndex === -1 || list.length === 0) return null;

  const activeCategory = useFilterScope ? validCategory : null;
  const activeQuery = useFilterScope ? rawQuery : null;
  const activeTech = useFilterScope ? rawTech : null;
  const activeFilters: ProjectFilterState = {
    category: activeCategory,
    query: activeQuery,
    tech: activeTech,
  };
  const prevProject = list[(currentIndex - 1 + list.length) % list.length];
  const nextProject = list[(currentIndex + 1) % list.length];
  const backLabel =
    activeQuery || activeTech
      ? "Back to filtered projects"
      : activeCategory
        ? `Back to ${categories[activeCategory]}`
        : "All projects";

  return {
    activeCategory,
    backHref: withProjectFilterQuery("/projects/", activeFilters),
    backLabel,
    prev: {
      slug: prevProject.slug,
      title: prevProject.title,
      href: withProjectFilterQuery(`/projects/${prevProject.slug}/`, activeFilters),
    },
    next: {
      slug: nextProject.slug,
      title: nextProject.title,
      href: withProjectFilterQuery(`/projects/${nextProject.slug}/`, activeFilters),
    },
  };
}
