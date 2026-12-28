import type { ImageMetadata } from "astro";
import gHelperLinuxImage from "../assets/projects/g-helper-linux.png";
import zenithHeatmapImage from "../assets/projects/zenith-heatmap.png";
import zenithPlannerImage from "../assets/projects/zenith-planner.png";
import zenithPinImage from "../assets/projects/zenith-pin.png";
import vulnRadarImage from "../assets/projects/vulnradar.png";

export const categories = {
  linux: "Linux & systems",
  web: "Web apps",
  security: "Security",
  ai: "AI",
};

export interface ProjectImage {
  src: ImageMetadata;
  alt: string;
  caption?: string;
}

export interface Project {
  slug: string;
  title: string;
  category: keyof typeof categories;
  featured?: boolean;
  description: string;
  stack: string[];
  highlights: string[];
  site?: string;
  source?: string;
  privateRepo?: boolean;
  platform?: string;
  release?: string;
  image?: ProjectImage;
  gallery?: ProjectImage[];
  ogImage?: ImageMetadata | ProjectImage;
}

export const projectPath = (project: Project) => `/projects/${project.slug}/`;

export const projects: Project[] = [
  {
    slug: "g-helper-linux",
    title: "G-Helper Linux",
    category: "linux",
    featured: true,
    description:
      "A native Linux utility for adjusting fan curves, power limits and battery charging on ASUS gaming laptops.",
    stack: ["Rust", "GTK4", "Libadwaita", "Cairo"],
    highlights: [
      "The desktop app and command line share a single Rust binary of about 590 KB. It calls GTK4 and Cairo directly through their C interfaces.",
      "An eight-point curve editor lets you choose how the fans respond as the CPU and GPU warm up.",
      "On supported TUF and ROG models, the app uses the Linux kernel’s ASUS driver to switch thermal profiles and set charge limits.",
    ],
    platform: "Linux",
    privateRepo: true,
    image: {
      src: gHelperLinuxImage,
      alt: "G-Helper Linux desktop window showing thermal profile controls, an eight-point CPU and GPU fan curve editor, and an 80 percent battery charge limit slider",
    },
  },
  {
    slug: "zenith",
    title: "Zenith Habit Tracker",
    category: "web",
    featured: true,
    description:
      "A self-hosted habit tracker and daily planner with a 52-week consistency heatmap and offline support.",
    stack: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Supabase"],
    highlights: [
      "Track a routine you want to build or gradually stretch the interval between habits you want to break.",
      "Vim shortcuts move between entries. Changes appear immediately while the app saves them to PostgreSQL.",
      "The app works offline, keeps open tabs in sync and offers a 6-digit Scrypt PIN lock for privacy.",
    ],
    platform: "Web",
    site: "https://habits.manuja.dev",
    source: "https://github.com/manuja-me/habit-tracker",
    image: {
      src: zenithHeatmapImage,
      alt: "Zenith Habit Tracker interface showing a 52-week green consistency heatmap and daily habits checklist with streak counters",
      caption: "52-week consistency heatmap",
    },
    gallery: [
      {
        src: zenithPlannerImage,
        alt: "Zenith Habit Tracker daily planner view displaying a time-blocked schedule, focus progress summary, and keyboard navigation hints",
        caption: "Daily planner schedule",
      },
      {
        src: zenithPinImage,
        alt: "Zenith Habit Tracker privacy lock screen requesting a 6-digit Scrypt PIN to unlock the local habit log",
        caption: "6-digit PIN lock screen",
      },
    ],
  },
  {
    slug: "vulnradar",
    title: "VulnRadar",
    release: "v1.5.2",
    category: "security",
    featured: true,
    description:
      "A desktop app that brings web security headers, TLS settings and email authentication checks into one report.",
    stack: ["Rust", "Tauri", "Svelte", "Tailwind CSS", "SQLite"],
    highlights: [
      "Site owners can review HTTP response headers and TLS settings together with their domain’s SPF and DMARC records.",
      "A Rust backend handles the checks asynchronously. The Svelte interface runs inside a native Tauri window.",
      "The app stores findings locally in SQLite and can turn them into a prompt for remediation guidance.",
    ],
    platform: "Linux, macOS, Windows",
    source: "https://github.com/manuja-me/vuln-radar",
    image: {
      src: vulnRadarImage,
      alt: "VulnRadar desktop security report displaying an A+ grade, HTTP response header checks, TLS 1.3 cipher details, and SPF and DMARC audit findings",
    },
  },
  {
    slug: "linux-configs",
    title: "Linux Hardening & Configs",
    category: "linux",
    release: "Upcoming",
    description:
      "Reproducible NixOS Flakes and Arch Linux Hyprland workstation configurations, with bootstrap scripts and hardening baselines in development.",
    stack: ["Arch Linux", "NixOS Flakes", "Hyprland", "Bash", "systemd"],
    highlights: [
      "NixOS Flakes and Home Manager modules describe the operating system and user environment together.",
      "The Arch Linux setup brings together Hyprland, Waybar, Neovim and SDDM/GRUB themes with one-line bootstrap and snapshot rollback scripts.",
    ],
    source: "https://github.com/manuja-me/Linux-Configs",
  },
  {
    slug: "vpn-gate",
    title: "VPN Gate Studio",
    category: "security",
    release: "v2.1.0",
    description:
      "A portable Windows app for browsing and connecting to the University of Tsukuba’s public VPN Gate relays.",
    stack: ["Rust", "WebView2", "OpenVPN"],
    highlights: [
      "The relay browser sorts connections by latency, throughput and region so you can compare available servers.",
      "The Rust backend manages OpenVPN sessions and cleans up routes when you disconnect. The desktop app includes live diagnostics and an updater.",
    ],
    platform: "Windows 10 and 11",
    source: "https://github.com/manuja-me/vpngate-desktop",
  },
  {
    slug: "kumana-guest",
    title: "Kumana Guest",
    category: "web",
    description:
      "A direct booking site for villas near the national park, with live room availability and online payments.",
    stack: ["Next.js", "React", "Prisma", "PostgreSQL", "Tailwind CSS", "PayHere"],
    highlights: [
      "Guests choose dates in a shared availability calendar and see the total for a multi-night stay in their chosen currency.",
      "PayHere processes the payment. A webhook matches the result to the reservation in PostgreSQL.",
    ],
    platform: "Web",
    site: "https://kumanaguest.com",
  },
  {
    slug: "synapse",
    title: "Synapse MCQ Studio",
    category: "ai",
    release: "v0.2.3",
    description:
      "A desktop study app for turning course PDFs into practice questions, flashcards and timed exams.",
    stack: ["Rust", "Tauri", "React", "Tailwind CSS"],
    highlights: [
      "Prompt Studio builds structured JSON-enforcing prompts for your PDF course materials, then validates and imports the generated MCQ decks locally.",
      "Students can review questions with keyboard shortcuts and take timed tests offline. Questions and progress stay on the device.",
    ],
    platform: "Linux, macOS, Windows",
    source: "https://github.com/manuja-me/synapse-mcq-desktop",
  },
  {
    slug: "apex",
    title: "Apex Coding Agent",
    category: "ai",
    release: "v0.1.0",
    description:
      "A coding assistant that runs in the terminal and shows compiler feedback alongside its work.",
    stack: ["Rust", "Ratatui", "Tokio", "OmniRoute", "ripgrep"],
    highlights: [
      "The terminal interface displays token usage and progress as the agent works through a codebase.",
      "Built-in workflows cover planning, testing, reviewing and committing changes. OmniRoute manages connections to multiple model providers.",
    ],
    platform: "Linux, macOS, Windows",
    privateRepo: true,
  },
  {
    slug: "heckzar",
    title: "Heckzar Web Inspector",
    category: "security",
    release: "v1.0.0",
    description:
      "A browser extension for reviewing the technology and security settings of a website.",
    stack: ["JavaScript", "Manifest V3", "Web APIs"],
    highlights: [
      "A single browser panel brings together framework information, HTTP headers and certificate details via heckzar.app.",
      "Teams can export their findings as a Markdown document for a project review.",
    ],
    platform: "Chrome, Chromium, Edge, Brave, Firefox",
    site: "https://heckzar.app",
    privateRepo: true,
  },
  {
    slug: "ieee-uwu",
    title: "IEEE UWU Student Branch Portal",
    category: "web",
    description:
      "A shared home for IEEE student societies and their events at Uva Wellassa University.",
    stack: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Motion"],
    highlights: [
      "Each society has a distinct visual identity within a shared page structure.",
      "A single calendar supplies events to the homepage, the individual society pages and the events directory.",
    ],
    platform: "Web",
    site: "https://www.ieeeuwu.org",
    source: "https://github.com/IEEEUWU/ieee-frontend",
  },
  {
    slug: "lan-challenge",
    title: "LAN Challenge 3D",
    category: "web",
    description:
      "A tournament website with live results for the Call of Duty 4 competition at Uva Wellassa University.",
    stack: ["Next.js", "Three.js", "WebGL", "TypeScript", "Tailwind CSS", "Web Audio"],
    highlights: [
      "Referees manage rosters and results through one interface. Scores update on a live leaderboard for spectators.",
      "The venue display combines a fullscreen scoreboard with Web Audio effects. The site pauses 3D rendering when the scene leaves the screen.",
    ],
    platform: "Web",
    site: "https://lan-challenge.vercel.app",
    source: "https://github.com/CSTUWU/lan-challenge",
  },
  {
    slug: "portfolio",
    title: "Personal portfolio",
    category: "web",
    description:
      "The site you’re reading, built as a collection of static pages with Astro and TypeScript.",
    stack: ["Astro", "TypeScript", "CSS"],
    highlights: [
      "One project list supplies the homepage, archive, individual project pages and machine-readable summaries.",
      "Every project has its own URL. The pages work without JavaScript, with client-side enhancements for filtering and navigation.",
    ],
  },
  {
    slug: "sinhala-explainer",
    title: "Sinhala Explainer AI Suite",
    category: "ai",
    description:
      "A set of AI skills that explains technical material in spoken Sinhala while keeping technical terms in English.",
    stack: ["Markdown", "AI agents"],
    highlights: [
      "The skills accept documentation, articles, slide decks, PDFs and source code.",
      "Readers can choose a detailed lesson, a quick summary or an explanation limited to the supplied material.",
    ],
    source: "https://github.com/manuja-me/sinhala-explainer",
  },
];
