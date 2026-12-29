import type { APIRoute, GetStaticPaths } from "astro";
import { categories, projects } from "../../data/projects";
import { getProjectMedia } from "../../data/projectMedia";
import { usesPage } from "../../data/uses";
import { formatWritingDate, getPublishedWriting, getReadingTime } from "../../lib/writing";
import { renderOgCardPng, type OgCardInput } from "../../lib/og";

export const prerender = true;

interface StaticOgProps {
  card: OgCardInput;
}

export const getStaticPaths: GetStaticPaths = async () => {
  const articles = await getPublishedWriting();

  const sectionPaths = [
    {
      params: { slug: "projects" },
      props: {
        card: {
          eyebrow: "Projects",
          title: "All projects",
          description:
            "Linux utilities, web applications, security software, and Sinhala language tools.",
          meta: `${projects.length} projects`,
        },
      } satisfies StaticOgProps,
    },
    {
      params: { slug: "writing" },
      props: {
        card: {
          eyebrow: "Writing",
          title: "Technical writing",
          description:
            "Articles on Linux systems, Rust utilities, security auditing, and reproducible infrastructure.",
          meta: `${articles.length} articles`,
        },
      } satisfies StaticOgProps,
    },
    {
      params: { slug: "uses" },
      props: {
        card: {
          eyebrow: "Uses",
          title: "Workstation & tools",
          description: usesPage.intro,
          meta: "Arch Linux · NixOS · Neovim",
        },
      } satisfies StaticOgProps,
    },
  ];

  const projectPaths = projects
    .filter((project) => {
      const media = getProjectMedia(project);
      return !media.image && !media.ogImage;
    })
    .map((project) => ({
      params: { slug: `projects/${project.slug}` },
      props: {
        card: {
          eyebrow: `Project · ${categories[project.category]}`,
          title: project.title,
          description: project.description,
          tags: project.stack,
        },
      } satisfies StaticOgProps,
    }));

  const writingPaths = articles
    .filter((post) => !post.data.ogImage)
    .map((post) => ({
      params: { slug: `writing/${post.id}` },
      props: {
        card: {
          eyebrow: `Writing · ${categories[post.data.category]}`,
          title: post.data.title,
          description: post.data.description,
          meta: `${formatWritingDate(post.data.publishedAt)} · ${getReadingTime(post)}`,
        },
      } satisfies StaticOgProps,
    }));

  return [...sectionPaths, ...projectPaths, ...writingPaths];
};

export const GET: APIRoute = async ({ props }) => {
  const { card } = props as StaticOgProps;
  const png = await renderOgCardPng(card);

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
};
