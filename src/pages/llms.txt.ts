import { siteConfig as site, skills } from "../data/site";
import { projectPath, projects } from "../data/projects";
import { getPublishedWriting, writingPath } from "../lib/writing";

export async function GET() {
  const articles = await getPublishedWriting();
  const lines = [
    "# " + site.author,
    "",
    "> " + site.description,
    "",
    "## Specialties",
    "",
    ...skills.map(([area, tools]) => `- ${area} — ${tools}`),
    "",
    "## Projects",
    "",
    ...projects.map((p) => `- [${p.title}](${site.url}${projectPath(p)}) — ${p.description}`),
    "",
    "## Writing",
    "",
    `- [Writing archive](${site.url}/writing/)`,
    `- [RSS feed](${site.url}/rss.xml)`,
    ...articles.map(
      (post) => `- [${post.data.title}](${site.url}${writingPath(post)}) — ${post.data.description}`
    ),
    "",
    "## Contact",
    "",
    site.email,
    ...Object.values(site.socials),
    site.url + "/rss.xml",
    site.url + "/.well-known/security.txt",
    "",
  ];
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
