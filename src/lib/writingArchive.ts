export const FEATURED_ARCHIVE_MIN_ARTICLES = 5;

export interface WritingArchiveItem {
  data: {
    featured?: boolean;
    relatedProject?: string;
  };
}

export interface WritingArchivePartition<T extends WritingArchiveItem> {
  showFeatured: boolean;
  featuredArticles: T[];
  listArticles: T[];
  listHeading: "All articles" | "More articles";
}

export function filterWritingByProject<T extends WritingArchiveItem>(
  articles: readonly T[],
  projectSlug: string
): T[] {
  return articles.filter((post) => post.data.relatedProject === projectSlug);
}

export function partitionWritingArchive<T extends WritingArchiveItem>(
  articles: readonly T[]
): WritingArchivePartition<T> {
  const candidateFeatured = articles.filter((post) => Boolean(post.data.featured));
  const showFeatured =
    articles.length >= FEATURED_ARCHIVE_MIN_ARTICLES && candidateFeatured.length > 0;

  if (showFeatured) {
    return {
      showFeatured: true,
      featuredArticles: candidateFeatured,
      listArticles: articles.filter((post) => !post.data.featured),
      listHeading: "More articles",
    };
  }

  return {
    showFeatured: false,
    featuredArticles: [],
    listArticles: [...articles],
    listHeading: "All articles",
  };
}

export function getAdjacentWriting<T>(
  articles: readonly T[],
  index: number
): { prev: T | null; next: T | null } {
  if (articles.length < 2 || index < 0 || index >= articles.length) {
    return { prev: null, next: null };
  }

  return {
    prev: articles[(index - 1 + articles.length) % articles.length],
    next: articles[(index + 1) % articles.length],
  };
}
