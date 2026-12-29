import { siteConfig as site } from "../data/site";
import { categories, projectPath, projects } from "../data/projects";
import { formatWritingMonthYear, getPublishedWriting, writingPath } from "../lib/writing";
import type { CommandIndex, CommandItem } from "../lib/commandPalette";

export async function GET() {
  const articles = await getPublishedWriting();

  const pageItems: CommandItem[] = [
    {
      id: "page-home",
      title: "Home",
      category: "Pages",
      subtitle: "/",
      href: "/",
      keywords: ["index", "start", "landing", "manuja"],
    },
    {
      id: "page-projects",
      title: "Projects",
      category: "Pages",
      subtitle: "/projects/",
      href: "/projects/",
      keywords: ["work", "portfolio", "archive", "apps"],
    },
    {
      id: "page-writing",
      title: "Writing",
      category: "Pages",
      subtitle: "/writing/",
      href: "/writing/",
      keywords: ["blog", "articles", "posts", "notes", "essays"],
    },
    {
      id: "page-about",
      title: "About",
      category: "Pages",
      subtitle: "/#about",
      href: "/#about",
      keywords: ["bio", "skills", "experience", "background"],
    },
    {
      id: "page-contact",
      title: "Contact",
      category: "Pages",
      subtitle: "#contact",
      href: "#contact",
      keywords: ["email", "message", "hire", "reach out", "footer"],
    },
    {
      id: "page-uses",
      title: "Uses",
      category: "Pages",
      subtitle: "/uses/",
      href: "/uses/",
      keywords: ["setup", "workstation", "hardware", "software", "tools", "linux", "neovim"],
    },
    {
      id: "page-resume",
      title: "Résumé (PDF)",
      category: "Pages",
      subtitle: "/resume.pdf",
      href: "/resume.pdf",
      external: true,
      keywords: ["resume", "cv", "pdf", "download"],
    },
  ];

  const projectItems: CommandItem[] = projects.map((project) => ({
    id: `project-${project.slug}`,
    title: project.title,
    category: "Projects",
    subtitle: categories[project.category],
    href: projectPath(project),
    keywords: [
      project.slug,
      categories[project.category],
      ...project.stack,
      ...(project.platform ? [project.platform] : []),
      project.description,
    ],
  }));

  const writingItems: CommandItem[] = articles.map((entry) => ({
    id: `writing-${entry.id}`,
    title: entry.data.title,
    category: "Writing",
    subtitle: formatWritingMonthYear(entry.data.publishedAt),
    href: writingPath(entry),
    keywords: [
      entry.id,
      categories[entry.data.category],
      ...(entry.data.relatedProject ? [entry.data.relatedProject] : []),
      entry.data.description,
    ],
  }));

  const actionItems: CommandItem[] = [
    {
      id: "action-toggle-theme",
      title: "Toggle theme",
      category: "Actions",
      subtitle: "Switch between light and dark mode",
      action: "toggle-theme",
      keywords: ["dark", "light", "color", "mode", "appearance", "theme"],
    },
    {
      id: "action-copy-email",
      title: "Copy email",
      category: "Actions",
      subtitle: site.email,
      action: "copy-email",
      value: site.email,
      keywords: ["email", "mail", "contact", "clipboard", site.email],
    },
    {
      id: "action-copy-url",
      title: "Copy current URL",
      category: "Actions",
      subtitle: "Copy link to this page",
      action: "copy-url",
      keywords: ["link", "url", "share", "clipboard", "address"],
    },
    {
      id: "action-open-github",
      title: "Open GitHub",
      category: "Actions",
      subtitle: "github.com/manuja-me",
      href: site.socials.GitHub,
      external: true,
      keywords: ["github", "code", "source", "repositories", "profile"],
    },
  ];

  const payload: CommandIndex = {
    items: [...pageItems, ...projectItems, ...writingItems, ...actionItems],
  };

  return new Response(JSON.stringify(payload), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
