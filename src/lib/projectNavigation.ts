export interface NavProject {
  slug: string;
  title: string;
  category: string;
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

export function getProjectNavigationState(
  currentSlug: string,
  category: string | null,
  projects: readonly NavProject[],
  categories: Record<string, string>
): ProjectNavigationState | null {
  const validCategory = isValidCategory(category, categories) ? category : null;
  const scoped = validCategory
    ? projects.filter((project) => project.category === validCategory)
    : projects;
  const scopedIndex = scoped.findIndex((project) => project.slug === currentSlug);

  const useCategoryScope = Boolean(validCategory && scopedIndex !== -1 && scoped.length > 0);
  const list = useCategoryScope ? scoped : projects;
  const currentIndex = useCategoryScope
    ? scopedIndex
    : projects.findIndex((project) => project.slug === currentSlug);

  if (currentIndex === -1 || list.length === 0) return null;

  const activeCategory = useCategoryScope ? validCategory : null;
  const prevProject = list[(currentIndex - 1 + list.length) % list.length];
  const nextProject = list[(currentIndex + 1) % list.length];
  const querySuffix = activeCategory ? `?category=${encodeURIComponent(activeCategory)}` : "";

  return {
    activeCategory,
    backHref: activeCategory ? `/projects/${querySuffix}` : "/projects/",
    backLabel: activeCategory ? `Back to ${categories[activeCategory]}` : "All projects",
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
