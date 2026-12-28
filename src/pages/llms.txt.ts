import { siteConfig as site, skills } from "../data/site";
import { projectPath, projects } from "../data/projects";
import { usesCategories, usesPage } from "../data/uses";

export function GET() {
  const lines = [
    "# " + site.author,
    "",
    "> " + site.description,
    "",
    "## Specialties",
    "",
    ...skills.map(([area, tools]) => `- ${area} — ${tools}`),
    "",
    "## Workstation & Tools",
    "",
    `- [Uses](${site.url}/uses/) — ${usesPage.intro}`,
    ...usesCategories.map(
      (category) => `- ${category.title}: ${category.items.map((item) => item.name).join(", ")}`
    ),
    "",
    "## Projects",
    "",
    ...projects.map((p) => `- [${p.title}](${site.url}${projectPath(p)}) — ${p.description}`),
    "",
    "## Contact",
    "",
    site.email,
    ...Object.values(site.socials),
    site.url + "/.well-known/security.txt",
    "",
  ];
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
