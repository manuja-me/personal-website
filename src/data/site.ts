export type ProjectCategory = 'linux' | 'web' | 'security';

export interface ProjectItem {
  index: string;
  title: string;
  url: string;
  category: ProjectCategory;
  categoryLabel: string;
  featured?: boolean;
  privateRepo?: boolean;
  version?: string;
  status: string;
  statusColor: string;
  description: string;
  highlights: string[];
  tags: string[];
  schemaType: 'SoftwareApplication' | 'SoftwareSourceCode';
  operatingSystem?: string;
  programmingLanguage?: string[];
}

export interface SpecificationItem {
  label: string;
  value: string;
}

export const siteConfig = {
  url: 'https://manuja.dev',
  author: 'Manuja Medhankara',
  shortName: 'Manuja',
  username: 'manuja_me',
  title: 'Manuja Medhankara | Linux Systems Engineer & Full-Stack Developer',
  description: 'Linux systems engineer and full-stack web developer focused on Linux infrastructure, modern web applications, and security-hardened software.',
  keywords: 'Manuja Medhankara, Linux Systems Engineer, Full-Stack Web Developer, Linux Administration, Arch Linux, Astro, Svelte, TypeScript, Rust, Tauri, Web Development, Infrastructure Hardening, Application Security, Sri Lanka, Kegalle',
  email: 'contact@manuja.dev',
  pgp: '0x4E5AB5C',
  location: 'Kegalle, Sri Lanka',
  region: 'LK-9',
  geoPosition: '7.2513;80.3464',
  timezone: 'UTC+05:30',
  availability: 'AVAILABLE FOR SYSTEMS & WEB ENGINEERING',
  socials: {
    github: 'https://github.com/manuja-me',
    linkedin: 'https://www.linkedin.com/in/manuja-medhankara-rc96',
    twitter: 'https://x.com/manuja_me',
  },
} as const;

export const specifications: SpecificationItem[] = [
  { label: 'ROLE', value: 'Linux Systems Engineer & Full-Stack Developer' },
  { label: 'PRIMARY OS', value: 'Arch Linux / Debian & Ubuntu Servers' },
  { label: 'LINUX & INFRA', value: 'Kernel Tuning, systemd, Docker, Nginx, Bash' },
  { label: 'WEB STACK', value: 'Next.js, Astro, React, Svelte, TypeScript, Tailwind' },
  { label: 'SYSTEMS & APPS', value: 'Rust, Tauri v2, Python, PostgreSQL/Supabase, SQLite' },
  { label: 'SECURITY', value: 'Linux Hardening (CIS) & Web AppSec (OWASP)' },
];

export const projects: ProjectItem[] = [
  {
    index: '01',
    title: 'Linux Hardening & Configs Suite',
    url: 'https://github.com/manuja-me/Linux-Configs',
    category: 'linux',
    categoryLabel: 'LINUX & SYSTEMS',
    featured: true,
    status: 'ACTIVE',
    statusColor: 'text-emerald-500 border-emerald-500/30',
    description: 'Automated Linux environment configurations, sysctl kernel tuning, and compliance scripts for Arch, Debian, and Ubuntu workstations and servers.',
    highlights: [
      'Automated SSH, kernel sysctl, and firewall posture tuning with dry-run rollback',
      'Reproducible dotfiles, window manager workflows, and systemd service units',
      'Modular multi-distribution support across Arch, Debian, and Ubuntu',
    ],
    tags: ['Linux', 'Bash', 'Python', 'systemd', 'CIS Baselines'],
    schemaType: 'SoftwareSourceCode',
    programmingLanguage: ['Bash', 'Python', 'CSS'],
  },
  {
    index: '02',
    title: 'Zenith Habit Tracker',
    url: 'https://github.com/manuja-me/habit-tracker',
    category: 'web',
    categoryLabel: 'WEB & APPS',
    featured: true,
    privateRepo: true,
    status: 'ACTIVE',
    statusColor: 'text-emerald-500 border-emerald-500/30',
    description: 'Terminal-inspired minimalist habit tracking web platform and behavioral addiction weaning engine with 0ms optimistic state updates, 52-week consistency heatmaps, and Vim keyboard navigation.',
    highlights: [
      'Dual DO/DON\'T routine engine with expanding-interval scientific behavioral fading',
      '0ms optimistic UI backed by Next.js 16 Server Actions and Supabase PostgreSQL',
      '52-week GitHub-style consistency heatmaps and full Vim/IDE keyboard navigation',
      'Offline PWA support, cross-tab BroadcastChannel sync, and PIN privacy lock',
    ],
    tags: ['Next.js 16', 'React 19', 'TypeScript', 'Tailwind v4', 'Supabase'],
    schemaType: 'SoftwareApplication',
    operatingSystem: 'Web, PWA',
  },
  {
    index: '03',
    title: 'VulnRadar Security Scanner',
    url: 'https://github.com/manuja-me/vuln-radar',
    category: 'security',
    categoryLabel: 'CYBERSECURITY',
    featured: true,
    version: '1.0.0',
    status: 'v1.0.0 RELEASED',
    statusColor: 'text-emerald-500 border-emerald-500/30',
    description: 'Desktop security workstation and non-intrusive web vulnerability auditor built with Rust, Tauri v2, and Svelte 5 for evaluating HTTP headers, TLS posture, and web attack surfaces.',
    highlights: [
      'Passive audits for SSL/TLS, DMARC/SPF, and HTTP security header hygiene',
      'RCE risk heuristics detecting parameter abuse (?cmd=, ?tpl=) & CVE correlation',
      'AI-powered 1-click prompt generator for automated remediation blueprints',
      'High-speed async TCP port discovery & crt.sh subdomain reconnaissance',
    ],
    tags: ['Rust', 'Tauri v2', 'Svelte 5', 'Tailwind v4', 'SQLite WAL'],
    schemaType: 'SoftwareApplication',
    operatingSystem: 'Linux, macOS, Windows',
  },
  {
    index: '04',
    title: 'VPN Gate Relay Client',
    url: 'https://github.com/manuja-me/vpngate-desktop',
    category: 'linux',
    categoryLabel: 'LINUX & SYSTEMS',
    featured: false,
    status: 'ACTIVE',
    statusColor: 'text-emerald-500 border-emerald-500/30',
    description: 'Lightweight native desktop client built in Rust and WebView2 with an embedded OpenVPN orchestrator and real-time community relay browser for Tsukuba University\'s VPN Gate network.',
    highlights: [
      'Native Rust backend managing OpenVPN tunnels, routing tables, and lifecycle hooks',
      'Real-time relay sorting by latency, throughput, and geographic region',
    ],
    tags: ['Rust', 'WebView2', 'OpenVPN', 'Networking', 'Systems'],
    schemaType: 'SoftwareApplication',
    operatingSystem: 'Windows, Linux',
  },
  {
    index: '05',
    title: 'Manuja.dev Swiss Web Portfolio',
    url: 'https://manuja.dev',
    category: 'web',
    categoryLabel: 'WEB & APPS',
    featured: false,
    status: 'PRODUCTION',
    statusColor: 'text-primary border-primary/30',
    description: 'Zero-runtime static web portfolio engineered with Astro 5, TypeScript, and Tailwind CSS around Swiss International Typographic Style grid systems.',
    highlights: [
      '100/100 Lighthouse performance with strict Content-Security-Policy headers',
      'Automated JSON-LD Schema.org graph, sitemap generation, and OG image pipeline',
    ],
    tags: ['Astro 5', 'TypeScript', 'Tailwind CSS', 'Swiss Design', 'SEO'],
    schemaType: 'SoftwareSourceCode',
    programmingLanguage: ['TypeScript', 'Astro', 'CSS'],
  },
  {
    index: '06',
    title: 'Sinhala Explainer AI Suite',
    url: 'https://github.com/manuja-me/sinhala-explainer',
    category: 'web',
    categoryLabel: 'WEB & APPS',
    featured: false,
    status: 'ACTIVE',
    statusColor: 'text-emerald-500 border-emerald-500/30',
    description: 'Modular AI agent skill suite that transforms technical documentation, PDFs, and web articles into natural spoken Sinhala explanations while preserving English technical terms.',
    highlights: [
      'Three specialized modes: full teacher, strict source-only academic, and rapid summary',
      'Handles URLs, PDFs, slides, and codebases with zero terminology distortion',
    ],
    tags: ['AI Agents', 'Prompt Engineering', 'Markdown', 'Education Tech'],
    schemaType: 'SoftwareSourceCode',
    programmingLanguage: ['Markdown'],
  },
];

