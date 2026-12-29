import {
  buildProjectSearchText,
  buildProjectStackValue,
  matchesProjectQuery,
  matchesProjectTech,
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

export function resolveActiveProjectFilters({
  search,
  referrer,
  origin,
  storedFilters,
  categories,
}: ResolveActiveProjectFiltersOptions): ActiveProjectFilters {
  const params = new URLSearchParams(search);
  if (params.has("category") || params.has("q") || params.has("tech")) {
    const queryCategory = params.get("category");
    const category = isValidCategory(queryCategory, categories) ? queryCategory : null;
    const query = (params.get("q") ?? "").trim() || null;
    const tech = (params.get("tech") ?? "").trim() || null;
    return { category, query, tech };
  }

  if (isProjectsArchiveReferrer(referrer, origin) && storedFilters) {
    const category = isValidCategory(storedFilters.category, categories)
      ? storedFilters.category
      : null;
    const query = (storedFilters.query ?? "").trim() || null;
    const tech = (storedFilters.tech ?? "").trim() || null;
    return { category, query, tech };
  }

  return { category: null, query: null, tech: null };
}

function formatBackLabel(
  activeCategory: string | null,
  activeQuery: string | null,
  activeTech: string | null,
  categories: Record<string, string>
): string {
  if (!activeCategory && !activeQuery && !activeTech) {
    return "All projects";
  }
  if (activeCategory && !activeQuery && !activeTech) {
    return `Back to ${categories[activeCategory]}`;
  }
  if (!activeCategory && activeQuery && !activeTech) {
    return `Back to "${activeQuery}" results`;
  }
  if (!activeCategory && !activeQuery && activeTech) {
    return `Back to ${activeTech} projects`;
  }

  const parts: string[] = [];
  if (activeCategory) parts.push(categories[activeCategory]);
  if (activeQuery) parts.push(`"${activeQuery}"`);
  if (activeTech) parts.push(activeTech);
  return `Back to ${parts.join(" · ")}`;
}

export function getProjectNavigationState(
  currentSlug: string,
  filter: string | null | Partial<ActiveProjectFilters>,
  projects: readonly NavProject[],
  categories: Record<string, string>
): ProjectNavigationState | null {
  const rawCategory = typeof filter === "string" || filter === null ? filter : filter.category;
  const rawQuery = typeof filter === "object" && filter !== null ? filter.query : null;
  const rawTech = typeof filter === "object" && filter !== null ? filter.tech : null;

  const validCategory = isValidCategory(rawCategory, categories) ? rawCategory : null;
  const validQuery = (rawQuery ?? "").trim() || null;
  const validTech = (rawTech ?? "").trim() || null;
  const hasFilter = Boolean(validCategory || validQuery || validTech);

  const scoped = hasFilter
    ? projects.filter((project) => {
        if (validCategory && project.category !== validCategory) return false;
        if (validQuery) {
          const searchText = buildProjectSearchText({
            title: project.title,
            description: project.description ?? "",
            categoryLabel: categories[project.category] ?? "",
            platform: project.platform,
            stack: project.stack ?? [],
          });
          if (!matchesProjectQuery(searchText, validQuery)) return false;
        }
        if (validTech) {
          const stackValue = buildProjectStackValue(project.stack ?? []);
          if (!matchesProjectTech(stackValue, validTech)) return false;
        }
        return true;
      })
    : projects;
  const scopedIndex = scoped.findIndex((project) => project.slug === currentSlug);

  const useScoped = Boolean(hasFilter && scopedIndex !== -1 && scoped.length > 0);
  const list = useScoped ? scoped : projects;
  const currentIndex = useScoped
    ? scopedIndex
    : projects.findIndex((project) => project.slug === currentSlug);

  if (currentIndex === -1 || list.length === 0) return null;

  const activeCategory = useScoped ? validCategory : null;
  const activeQuery = useScoped ? validQuery : null;
  const activeTech = useScoped ? validTech : null;
  const prevProject = list[(currentIndex - 1 + list.length) % list.length];
  const nextProject = list[(currentIndex + 1) % list.length];

  const params = new URLSearchParams();
  if (activeCategory) params.set("category", activeCategory);
  if (activeQuery) params.set("q", activeQuery);
  if (activeTech) params.set("tech", activeTech);
  const queryString = params.toString();
  const querySuffix = queryString ? `?${queryString}` : "";

  return {
    activeCategory,
    backHref: `/projects/${querySuffix}`,
    backLabel: formatBackLabel(activeCategory, activeQuery, activeTech, categories),
    prev: {
      slug: prevProject.slug,
      title: prevProject.title,
      href: `/projects/${prevProject.slug}/${querySuffix}`,
    },
    next: {
      slug: nextProject.slug,
      title: nextProject.title,
      href: `/projects/${nextProject.slug}/${querySuffix}`,
    },
  };
}
