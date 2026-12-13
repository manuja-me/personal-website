export const categories = {
  linux: 'Linux & systems',
  web: 'Web apps',
  security: 'Security',
  ai: 'AI',
};

export interface Project {
  slug: string;
  title: string;
  category: keyof typeof categories;
  featured?: boolean;
  description: string;
  stack: string[];
  highlights: string[];
  link: { kind: 'source' | 'site'; href: string } | null;
  platform?: string;
}

export const projectPath = (project: Project) => `/projects/${project.slug}/`;

export const projects: Project[] = [
  {
    slug: 'g-helper-linux',
    title: 'G-Helper Linux',
    category: 'linux',
    featured: true,
    description: 'A native Linux utility for adjusting fan curves, power limits and battery charging on ASUS gaming laptops.',
    stack: ['Rust', 'GTK4', 'Libadwaita', 'Cairo'],
    highlights: [
      'The desktop app and command line share a single Rust binary of about 590 KB. It calls GTK4 and Cairo directly through their C interfaces.',
      'An eight-point curve editor lets you choose how the fans respond as the CPU and GPU warm up.',
      'On supported TUF and ROG models, the app uses the Linux kernel’s ASUS driver to switch thermal profiles and set charge limits.',
    ],
    platform: 'Linux',
    link: { kind: 'source', href: 'https://github.com/manuja-me/g-helper-linux' },
  },
  {
    slug: 'zenith',
    title: 'Zenith Habit Tracker',
    category: 'web',
    featured: true,
    description: 'A keyboard-driven habit tracker with a 52-week activity calendar and offline support.',
    stack: ['Next.js', 'TypeScript', 'React', 'Supabase'],
    highlights: [
      'Track a routine you want to build or gradually stretch the interval between habits you want to break.',
      'Vim shortcuts move between entries. Changes appear immediately while the app saves them to PostgreSQL.',
      'The app works offline, keeps open tabs in sync and offers a PIN lock for privacy.',
    ],
    platform: 'Web',
    link: null,
  },
  {
    slug: 'vulnradar',
    title: 'VulnRadar',
    category: 'security',
    featured: true,
    description: 'A desktop app that brings web security headers, TLS settings and email authentication checks into one report.',
    stack: ['Rust', 'Tauri', 'Svelte', 'SQLite'],
    highlights: [
      'Site owners can review HTTP response headers and TLS settings together with their domain’s SPF and DMARC records.',
      'A Rust backend handles the checks asynchronously. The Svelte interface runs inside a native Tauri window.',
      'The app stores findings locally in SQLite and can turn them into a prompt for remediation guidance.',
    ],
    platform: 'Linux, macOS, Windows',
    link: { kind: 'source', href: 'https://github.com/manuja-me/vuln-radar' },
  },
  {
    slug: 'linux-configs',
    title: 'Linux Hardening & Configs',
    category: 'linux',
    description: 'Reusable workstation and server configurations for Arch Linux, Debian and Ubuntu.',
    stack: ['Bash', 'Python', 'systemd'],
    highlights: [
      'Shared dotfiles and service units make it easier to reproduce a working environment on a new installation.',
      'The scripts cover kernel settings, SSH and firewall configuration, with a dry run to preview changes and rollback support.',
    ],
    link: { kind: 'source', href: 'https://github.com/manuja-me/Linux-Configs' },
  },
  {
    slug: 'vpn-gate',
    title: 'VPN Gate Relay Client',
    category: 'linux',
    description: 'A desktop client for browsing and connecting to the University of Tsukuba’s public VPN Gate relays.',
    stack: ['Rust', 'WebView2', 'OpenVPN'],
    highlights: [
      'The relay browser sorts connections by latency, throughput and region so you can compare available servers.',
      'The Rust backend handles OpenVPN connections, route changes and cleanup when a session ends.',
    ],
    platform: 'Windows, Linux',
    link: { kind: 'source', href: 'https://github.com/manuja-me/vpngate-desktop' },
  },
  {
    slug: 'portfolio',
    title: 'Personal portfolio',
    category: 'web',
    description: 'The site you’re reading, built as a collection of static pages with Astro and TypeScript.',
    stack: ['Astro', 'TypeScript', 'CSS'],
    highlights: [
      'One project list supplies the homepage, archive, individual project pages and machine-readable summaries.',
      'Every project has its own URL. The pages work without JavaScript, with client-side enhancements for filtering and navigation.',
    ],
    link: { kind: 'site', href: '/' },
  },
  {
    slug: 'sinhala-explainer',
    title: 'Sinhala Explainer AI Suite',
    category: 'ai',
    description: 'A set of AI skills that explains technical material in spoken Sinhala while keeping technical terms in English.',
    stack: ['Markdown', 'AI agents'],
    highlights: [
      'The skills accept documentation, articles, slide decks, PDFs and source code.',
      'Readers can choose a detailed lesson, a quick summary or an explanation limited to the supplied material.',
    ],
    link: { kind: 'source', href: 'https://github.com/manuja-me/sinhala-explainer' },
  },
];
