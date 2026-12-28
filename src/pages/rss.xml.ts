import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { categories } from "../data/projects";
import { siteConfig as site } from "../data/site";
import { getPublishedWriting, writingPath } from "../lib/writing";

export async function GET(context: APIContext) {
  const articles = await getPublishedWriting();

  return rss({
    title: `${site.author} — Writing`,
    description: site.description,
    site: context.site ?? site.url,
    items: articles.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.publishedAt,
      link: writingPath(post),
      categories: [categories[post.data.category]],
    })),
  });
}
