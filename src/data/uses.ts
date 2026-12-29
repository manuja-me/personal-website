export interface UsesItem {
  name: string;
  role: string;
  href?: string;
  linkLabel?: string;
  external?: boolean;
}

export interface UsesCategory {
  id: string;
  title: string;
  items: UsesItem[];
}

export const usesPage = {
  title: "Uses | Manuja Medhankara",
  description:
    "The Linux workstation, server stack, editor, security tooling, and hardware setup Manuja Medhankara uses daily.",
  intro:
    "The Linux workstation, server stack, and daily tools I use to build software and harden infrastructure.",
} as const;

export const usesCategories: UsesCategory[] = [
  {
    id: "os-wm",
    title: "Operating Systems & Window Managers",
    items: [
      {
        name: "Arch Linux",
        role: "Daily driver workstation with rolling kernel updates and custom snapshot rollback scripts.",
        href: "/projects/linux-configs/",
        linkLabel: "Configs",
      },
      {
        name: "NixOS Flakes",
        role: "Declarative system and Home Manager modules for reproducible workstation setups.",
        href: "https://github.com/manuja-me/Linux-Configs",
        linkLabel: "GitHub",
        external: true,
      },
      {
        name: "Hyprland",
        role: "Wayland tiling compositor driving a fast, keyboard-centric desktop workflow.",
        href: "https://hyprland.org/",
        linkLabel: "Hyprland",
        external: true,
      },
      {
        name: "Waybar",
        role: "Minimal Wayland status bar paired with Hyprland for workspace and system telemetry.",
        href: "https://github.com/Alexays/Waybar",
        linkLabel: "GitHub",
        external: true,
      },
      {
        name: "Debian & Ubuntu",
        role: "Production Linux servers managed via systemd, Docker, and Nginx.",
        href: "https://www.debian.org/",
        linkLabel: "Debian",
        external: true,
      },
    ],
  },
  {
    id: "editor-terminal",
    title: "Editor & Terminal",
    items: [
      {
        name: "Neovim",
        role: "Primary code editor configured in Lua for Rust, TypeScript, and shell scripting.",
        href: "/projects/linux-configs/",
        linkLabel: "Dotfiles",
      },
      {
        name: "Bash & systemd",
        role: "Automation scripts, one-line workstation bootstrap, and service hardening.",
        href: "https://systemd.io/",
        linkLabel: "systemd Docs",
        external: true,
      },
    ],
  },
  {
    id: "self-hosting-security",
    title: "Self-Hosting & Security",
    items: [
      {
        name: "Docker & Nginx",
        role: "Containerized workloads and reverse-proxy routing on self-managed Debian and Ubuntu servers.",
        href: "https://docs.docker.com/",
        linkLabel: "Docker Docs",
        external: true,
      },
      {
        name: "CIS Benchmarks & Hardening",
        role: "Linux hardening baselines, systemd service isolation, and OWASP security checks.",
        href: "https://www.cisecurity.org/cis-benchmarks",
        linkLabel: "CIS Benchmarks",
        external: true,
      },
      {
        name: "VulnRadar",
        role: "Local Rust and Tauri desktop utility for auditing HTTP security headers, TLS settings, and SPF/DMARC records.",
        href: "/projects/vulnradar/",
        linkLabel: "Project",
      },
    ],
  },
  {
    id: "hardware",
    title: "Hardware",
    items: [
      {
        name: "Primary Workstation",
        role: "Arch Linux workstation laptop tuned for daily development and kernel power management.",
        href: "/projects/g-helper-linux/",
        linkLabel: "G-Helper Linux",
      },
      {
        name: "Peripherals & Display",
        role: "Keyboard-driven tiling workstation layout configured with custom Wayland keybindings.",
        href: "/projects/linux-configs/",
        linkLabel: "Configs",
      },
    ],
  },
];
