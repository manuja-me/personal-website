import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { education, timeline, workExperience } from "../src/data/experience.ts";
import { readDist } from "./helpers/dist.mjs";

function extractAboutSection(html) {
  const startMatch = html.match(/<section\b[^>]*\bid="about"[^>]*>/i);
  if (!startMatch || startMatch.index === undefined) return null;
  const contentStart = startMatch.index + startMatch[0].length;
  const tagRe = /<\/?section(?:\s[^>]*)?>/gi;
  tagRe.lastIndex = contentStart;
  let depth = 1;
  let tagMatch;
  while ((tagMatch = tagRe.exec(html)) !== null) {
    if (tagMatch[0].startsWith("</")) {
      depth -= 1;
      if (depth === 0) {
        return html.slice(contentStart, tagMatch.index);
      }
    } else {
      depth += 1;
    }
  }
  return null;
}

describe("About Experience & Education timeline", () => {
  it("exports typed work experience and education records with required fields", () => {
    assert.ok(workExperience.length >= 1, "workExperience should contain at least one entry");
    assert.ok(education.length >= 1, "education should contain at least one entry");
    assert.equal(
      timeline.length,
      workExperience.length + education.length,
      "timeline should combine workExperience and education"
    );

    const teskill = workExperience.find((item) => item.organization === "Teskill");
    assert.ok(teskill, "workExperience should include Teskill");
    assert.equal(teskill.title, "Full Stack Developer");
    assert.equal(teskill.startDate, "2024");
    assert.equal(teskill.endDate, "Present");
    assert.ok(teskill.highlights.length >= 3, "Teskill entry should include impact highlights");
    assert.ok(teskill.tags.length >= 4, "Teskill entry should include technology tags");

    const uwu = education.find((item) =>
      item.organization.includes("Uva Wellassa University of Sri Lanka")
    );
    assert.ok(uwu, "education should include Uva Wellassa University of Sri Lanka");
    assert.match(uwu.title, /Computer Science/i);
    assert.equal(uwu.startDate, "2024");
    assert.equal(uwu.endDate, "Present");
  });

  it("renders semantic Experience & Education timeline inside #about while keeping resume CTA", () => {
    const html = readDist("index.html");
    const about = extractAboutSection(html);
    assert.ok(about, "dist/index.html should contain #about section");

    assert.match(about, /<h2\b[^>]*id="about-h"[^>]*>[\s\S]*?About me/i);
    assert.match(about, /<a\b[^>]*href="\/resume\.pdf"[^>]*>[\s\S]*?View résumé/i);
    assert.match(about, /<dl\b[^>]*id="skills"/i);

    assert.match(
      about,
      /<section\b[^>]*class="timeline[^"]*"[^>]*aria-labelledby="experience-h"[^>]*>/i,
      "#about should wrap the timeline in a semantic <section> labeled by experience-h"
    );
    assert.doesNotMatch(
      about,
      /<(?:div|span)\b[^>]*\b(?:aria-label|aria-labelledby)=/i,
      "#about must not place aria-label or aria-labelledby on generic <div> or <span>"
    );
    assert.match(about, /<h3\b[^>]*id="experience-h"[^>]*>\s*Experience &amp; Education\s*<\/h3>/);
    assert.match(about, /<ol\b[^>]*class="timeline__list[^"]*"/);
    assert.match(about, /<time\b[^>]*datetime="2024"[^>]*>2024<\/time>/);
    assert.match(about, /<h4\b[^>]*>[\s\S]*?Full Stack Developer · Teskill[\s\S]*?<\/h4>/);
    assert.match(
      about,
      /<h4\b[^>]*>[\s\S]*?BSc in Computer Science &amp; Technology · Uva Wellassa University of Sri Lanka[\s\S]*?<\/h4>/
    );
    assert.match(
      about,
      /Engineered interactive user dashboards and backend services for web platform modules\./
    );
    for (const tag of ["TypeScript", "React", "Next.js", "PostgreSQL"]) {
      assert.match(
        about,
        new RegExp(
          `<a\\b[^>]*class="[^"]*\\btimeline__tag-link\\b[^"]*"[^>]*href="/projects/\\?q=${encodeURIComponent(tag).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>${tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}<\\/a>`
        ),
        `#about should link matching Experience tag ${tag} to /projects/?q=`
      );
    }
    assert.match(
      about,
      /<li\b[^>]*>\s*Docker\s*<\/li>/,
      "#about should render non-matching Experience tag Docker as plain text"
    );
    assert.doesNotMatch(
      about,
      /href="\/projects\/\?q=Docker"/i,
      "#about must not link non-matching Experience tag Docker"
    );

    // Ensure no personal phone numbers appear in built homepage HTML
    assert.doesNotMatch(html, /\+94[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{4}/);
  });
});
