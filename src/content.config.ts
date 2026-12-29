import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const writing = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/writing" }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      publishedAt: z.coerce.date(),
      updatedAt: z.coerce.date().optional(),
      category: z.enum(["linux", "web", "security", "ai"]),
      featured: z.boolean().default(false),
      draft: z.boolean().default(false),
      readingTime: z.string().optional(),
      relatedProject: z.string().optional(),
      ogImage: z.union([image(), z.string()]).optional(),
      ogImageAlt: z.string().optional(),
    }),
});

export const collections = { writing };
