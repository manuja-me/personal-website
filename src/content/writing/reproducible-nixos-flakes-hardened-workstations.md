---
title: "Reproducible NixOS Flakes for Hardened Workstations"
description: "Declarative workstation configurations with bootstrap scripts and security baselines."
publishedAt: 2026-09-28
category: "linux"
featured: false
draft: false
readingTime: "7 min read"
relatedProject: "linux-configs"
---

Configuring a Linux workstation by hand works fine until you need to rebuild a laptop before a deadline or verify that a kernel sysctl change did not drift after a package upgrade. Over the past year I consolidated my daily machines into declarative **NixOS Flakes** alongside a scripted Arch Linux Hyprland setup with snapshot rollbacks.

## Structuring a multi-host flake

Rather than keeping one monolithic `configuration.nix`, splitting the repository into composable modules makes it easy to share security baselines across machines while keeping hardware quirks isolated:

- `hosts/<machine>/`: hardware scan outputs, bootloader settings, and machine-specific power or GPU tweaks.
- `modules/hardening/`: kernel sysctl defaults, firewall rules, SSH restrictions, and systemd service sandboxing.
- `home/`: Home Manager modules for Neovim, shell tooling, Git signing, and desktop theming.

Pinning `nixpkgs` and `home-manager` in `flake.lock` guarantees that rebuilding the same commit on a fresh disk produces the exact same binaries, unit files, and desktop environment.

## Applying practical workstation hardening baselines

Server hardening guides often disable features that break desktop workflows such as containers, local development servers, or Wayland portals. A workstation baseline should reduce attack surface without making daily engineering miserable.

The core settings I enable by default include:

1. **Kernel sysctl posture**: restrict unprivileged `dmesg` (`kernel.dmesg_restrict = 1`), hide kernel pointers (`kernel.kptr_restrict = 2`), enable strict reverse-path filtering, and disable ICMP redirects.
2. **Default-deny inbound firewall**: block unsolicited incoming connections while allowing explicit loopback and local development interfaces.
3. **Systemd unit sandboxing**: apply `ProtectSystem = "strict"`, `ProtectHome = true`, `PrivateTmp = true`, and `NoNewPrivileges = true` to custom background services.

```nix
{
  boot.kernel.sysctl = {
    "kernel.kptr_restrict" = 2;
    "kernel.dmesg_restrict" = 1;
    "net.ipv4.conf.all.rp_filter" = 1;
    "net.ipv4.conf.all.accept_redirects" = 0;
  };
}
```

## Safe rollbacks on both NixOS and Arch Linux

Declarative builds shine when an upgrade goes sideways: NixOS generations let you reboot into the previous known-good tree from the boot menu in seconds. For my Arch Linux Hyprland machines, I mirror that safety net with one-line bootstrap scripts paired with filesystem snapshots before major upgrades.

Whether you run NixOS or Arch, treating workstation configuration as versioned, reviewable code turns machine setup from a weekend chore into a repeatable engineering artifact.
