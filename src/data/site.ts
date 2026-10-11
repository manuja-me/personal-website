export interface ProjectItem {
  index: string;
  title: string;
  url: string;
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
  title: 'Manuja Medhankara | Cybersecurity Specialist & Systems Engineer',
  description: 'Cybersecurity specialist and systems engineer focused on penetration testing, Linux infrastructure hardening, and high-performance open-source security engineering.',
  keywords: 'Manuja Medhankara, Cybersecurity Specialist, Penetration Testing, Systems Engineer, Linux Hardening, VulnRadar, VPN Gate, CIS Benchmarks, NIST 800-53, Application Security, Ethical Hacking, Rust, Tauri, Security Tooling, Sri Lanka, Kegalle, Offensive Security, Network Reconnaissance, Vulnerability Assessment',
  email: 'contact@manuja.dev',
  pgp: '0x4E5AB5C',
  location: 'Kegalle, Sri Lanka',
  region: 'LK-9',
  geoPosition: '7.2513;80.3464',
  timezone: 'UTC+05:30',
  availability: 'AVAILABLE FOR SECURITY AUDITS',
  socials: {
    github: 'https://github.com/manuja-me',
    linkedin: 'https://www.linkedin.com/in/manuja-medhankara-rc96',
    twitter: 'https://x.com/manuja_me',
  },
} as const;

export const specifications: SpecificationItem[] = [
  { label: 'ROLE', value: 'Cybersecurity Specialist & Systems Engineer' },
  { label: 'PRIMARY OS', value: 'Arch Linux / Custom Hardened Kernel' },
  { label: 'SECURITY OS', value: 'Kali Linux / Qubes OS' },
  { label: 'TOOLCHAIN', value: 'Burp Suite, Metasploit, Wireshark, Nmap, Ghidra' },
  { label: 'LANGUAGES', value: 'Rust, Python, TypeScript, Bash' },
  { label: 'STANDARDS', value: 'CIS Benchmarks & NIST 800-53' },
  { label: 'PLATFORMS', value: 'Hack The Box & TryHackMe' },
];

export const projects: ProjectItem[] = [
  {
    index: '01',
    title: 'VulnRadar Security Scanner',
    url: 'https://github.com/manuja-me/vuln-radar',
    version: '1.0.0',
    status: 'v1.0.0 RELEASED',
    statusColor: 'text-emerald-500 border-emerald-500/30',
    description: 'Desktop security workstation and non-intrusive vulnerability auditor. Evaluates web attack surfaces, cryptographic posture, HTTP security headers, and generates 1-click remediation blueprints.',
    highlights: [
      'Passive audits for SSL/TLS, DMARC/SPF, and HTTP header hygiene',
      'RCE risk heuristics detecting parameter abuse (?cmd=, ?tpl=) & CVE correlation',
      'AI-powered 1-click prompt generator for Antigravity & LLM remediation',
      'High-speed async TCP port discovery & crt.sh subdomain reconnaissance',
    ],
    tags: ['Rust', 'Tauri v2', 'Svelte 5', 'Tailwind v4', 'SQLite WAL'],
    schemaType: 'SoftwareApplication',
    operatingSystem: 'Linux, macOS, Windows',
  },
  {
    index: '02',
    title: 'VPN Gate Relay Client',
    url: 'https://github.com/manuja-me',
    status: 'ACTIVE',
    statusColor: 'text-emerald-500 border-emerald-500/30',
    description: 'High-performance lightweight Windows desktop client built in Rust and WebView2 for Tsukuba University\'s global public VPN Gate relays.',
    highlights: [
      'Native Rust and WebView2 desktop client for global public VPN Gate relays',
      'Low-overhead relay discovery, connection management, and route orchestration',
    ],
    tags: ['Rust', 'WebView2', 'Windows', 'Networking'],
    schemaType: 'SoftwareApplication',
    operatingSystem: 'Windows',
  },
  {
    index: '03',
    title: 'Linux Hardening Suite',
    url: 'https://github.com/manuja-me',
    status: 'ACTIVE STAGING',
    statusColor: 'text-primary border-primary/30',
    description: 'Automated compliance and hardening engine for Linux infrastructure aligned with CIS Benchmarks and NIST 800-53 baselines.',
    highlights: [
      'Automated compliance evaluation for SSH, kernel sysctl, and firewall posture',
      'Non-destructive dry-run validation with automatic configuration rollbacks',
      'Modular multi-distribution support (Arch, Debian, Ubuntu)',
    ],
    tags: ['Bash', 'Python', 'CIS Benchmarks', 'Kernel Security'],
    schemaType: 'SoftwareSourceCode',
    programmingLanguage: ['Bash', 'Python'],
  },
];
