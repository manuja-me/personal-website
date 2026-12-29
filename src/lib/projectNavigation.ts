import {
  buildProjectSearchText,
  buildProjectStackValue,
  matchesProjectQuery,
  matchesProjectTech,
} from "./projectFilter.ts";
import {
  isValidCategory,
  type ActiveProjectFilters,
  type ResolveActiveCategoryOptions,
  type ResolveActiveProjectFiltersOptions,
  isProjectsArchiveReferrer,
  resolveActiveCategory,
  resolveActiveProjectFilters,
} from "./projectNavigationResolver.ts";

export {
  isProjectsArchiveReferrer,
  isValidCategory,
  resolveActiveCategory,
  resolveActiveProjectFilters,
  type ActiveProjectFilters,
  type ResolveActiveCategoryOptions,
  type ResolveActiveProjectFiltersOptions,
};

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
