---
title: "Reverse-Engineering ASUS Fan Curves on Linux"
description: "How G-Helper Linux talks directly to kernel sysfs interfaces for quiet thermals and safe battery limits."
publishedAt: 2026-11-14
category: "linux"
featured: true
draft: false
readingTime: "8 min read"
relatedProject: "g-helper-linux"
---

Modern ASUS TUF and ROG laptops ship with capable cooling hardware, but on Windows that hardware is gated behind heavy background services. When I moved my daily development workflow to Linux, I wanted the same thermal profile switching, eight-point custom fan curves, and battery charge limits without running an Electron wrapper or a background daemon that polls every hundred milliseconds.

That constraint shaped **G-Helper Linux**: a single Rust binary of roughly 590 KB that serves both the command-line tool and a native GTK4/Libadwaita desktop window, speaking directly to the Linux kernel's `asus-nb-wmi` and `hwmon` sysfs attributes.

## Mapping the kernel sysfs surface

Instead of issuing raw ACPI WMI method calls from userspace, Linux already exposes the firmware controls through standard kernel interfaces once `asus-nb-wmi` is loaded. The key paths fall into three groups:

- **Thermal profiles**: `/sys/devices/platform/asus-nb-wmi/throttle_thermal_policy` accepts integer modes (`0` Balanced, `1` Performance, `2` Silent) and updates the embedded controller's fan ceiling and power envelope.
- **Battery charge ceiling**: `/sys/class/power_supply/BAT0/charge_control_end_threshold` (or `BAT1` on certain models) caps charging at a percentage such as `80` to reduce lithium-ion wear during desk use.
- **Custom fan curves**: under `/sys/class/hwmon/hwmon*/`, the `asus_custom_fan_curve` driver exposes `pwm1_enable` (CPU fan) and `pwm2_enable` (GPU fan), along with eight `(temp, pwm)` point pairs named `pwm1_auto_point1_temp` through `pwm1_auto_point8_pwm`.

Discovering the right `hwmon` index dynamically is critical because `hwmon` numbering is not stable across reboots or kernel updates. At startup, the binary scans `/sys/class/hwmon/*/name` and matches the `asus_custom_fan_curve` device before reading or writing any point.

```rust
fn find_fan_curve_hwmon() -> Option<std::path::PathBuf> {
    let entries = std::fs::read_dir("/sys/class/hwmon").ok()?;
    for entry in entries.flatten() {
        let name_path = entry.path().join("name");
        if let Ok(name) = std::fs::read_to_string(name_path) {
            if name.trim() == "asus_custom_fan_curve" {
                return Some(entry.path());
            }
        }
    }
    None
}
```

## Enforcing monotonic curves before writing to firmware

The embedded controller rejects or silently clamps malformed curves if temperatures are out of order or PWM values drop below firmware minimums. Rather than letting a write fail halfway through updating eight files, G-Helper Linux validates and normalizes the curve in memory first:

1. Sort and clamp all eight temperature points into the supported `30 °C`–`100 °C` window while preserving strictly non-decreasing steps.
2. Convert user-facing percentages (`0%`–`100%`) into `0`–`255` PWM duty cycles with safe minimum ramp floors above `75 °C`.
3. Write all eight `temp` and `pwm` nodes sequentially, then set `pwm1_enable` to `1` to activate the custom curve only after every point is persisted.

If any single write returns `EACCES` or `EINVAL`, the editor surfaces the exact sysfs path that failed rather than showing a generic error dialog.

## Keeping the desktop app small with direct C FFI

Most Rust GTK4 projects pull in large wrapper crates and build-time code generators that inflate both compile times and release binary size. Because G-Helper Linux only needs a compact window, Libadwaita header controls, and a Cairo drawing area for the eight-point interactive curve editor, it binds directly to the GTK4, Libadwaita, and Cairo C ABIs.

The payoff is immediate:

- **Fast cold starts**: the window opens in a few milliseconds with zero runtime interpreter overhead.
- **Shared core logic**: the CLI subcommands and the graphical curve editor call the exact same sysfs validation and profile serializer.
- **Predictable memory footprint**: rendering the curve on a Cairo surface avoids DOM layout passes and keeps idle memory usage minimal while the app sits open during thermal testing.

## Handling privileges cleanly

Writing to `/sys` requires elevated privileges, but running a graphical GTK4 application as `root` is an anti-pattern that breaks desktop portals and widens the attack surface. Instead, the GUI runs strictly as the unprivileged user and delegates sysfs writes through a minimal `udev` rule or a narrowly scoped helper that only accepts validated profile and curve payloads.

That separation keeps the interactive curve editor responsive and safe while giving Linux laptop users first-class control over acoustics, thermals, and battery longevity.
