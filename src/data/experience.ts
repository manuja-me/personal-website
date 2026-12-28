export type TimelineKind = "experience" | "education";

export interface TimelineEntry {
  id: string;
  kind: TimelineKind;
  title: string;
  organization: string;
  startDate: string;
  endDate: string;
  summary?: string;
  highlights: readonly string[];
  tags: readonly string[];
}

export const workExperience: readonly TimelineEntry[] = [
  {
    id: "teskill-full-stack-developer",
    kind: "experience",
    title: "Full Stack Developer",
    organization: "Teskill",
    startDate: "2024",
    endDate: "Present",
    highlights: [
      "Engineered interactive user dashboards and backend services for web platform modules.",
      "Developed full-stack web features using modern frontend frameworks and scalable backend services.",
      "Collaborated with cross-functional teams to debug, test, and deploy scalable features.",
    ],
    tags: ["TypeScript", "React", "Next.js", "PostgreSQL", "Docker"],
  },
];

export const education: readonly TimelineEntry[] = [
  {
    id: "uwu-bsc-cst",
    kind: "education",
    title: "BSc in Computer Science & Technology",
    organization: "Uva Wellassa University of Sri Lanka",
    startDate: "2024",
    endDate: "Present",
    summary:
      "Undergraduate study focusing on software engineering, Linux systems, and cybersecurity.",
    highlights: [],
    tags: [],
  },
];

export const timeline: readonly TimelineEntry[] = [...workExperience, ...education];
