# hp250-gnome-shell-51

[![CI](https://github.com/BlackJackIQ/hp250-gnome-shell-51/actions/workflows/ci.yml/badge.svg)](https://github.com/BlackJackIQ/hp250-gnome-shell-51/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/BlackJackIQ/hp250-gnome-shell-51)](https://github.com/BlackJackIQ/hp250-gnome-shell-51/releases)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-blue.svg)](LICENSE)

Four single-screen **GNOME Shell 51 (Wayland, strict ESM)** extensions for **HP 250 G6 (`2XZ15ES` / board `832E`, `1366×768` TN, AC-powered Intel Pentium N4200)**, ported from [`BlackJackIQ/ux581-gnome-shell-51`](https://github.com/BlackJackIQ/ux581-gnome-shell-51) with **zero top-bar clutter** (all controls live in Libadwaita `prefs.js` and Quick Settings). See [CHANGELOG.md](CHANGELOG.md).

## Extensions (`extensions/`)

- **`hp250-shell-polish@local`** — `2×2` Quick Settings (`Wi-Fi | Bluetooth / Dark Style | Night Light`), Light/Dark TN sync (`adw-gtk3` + `Bibata-Modern-Classic` ↔ `adw-gtk3-dark` + `Bibata-Modern-Ice`), clean layout names, English `Pictures/Screenshots`, hidden a11y icon, and GNOME/Zen inspector.
- **`hp250-cpu@local`** — Libadwaita telemetry for N4200 (`x86_pkg_temp`, `intel_cpufreq` governor selector, Turbo Boost, and `6–15W` RAPL presets via `hp250-sys-ctl`).
- **`hp250-system@local`** — Libadwaita inspector/toggles for Quad9 DoT, BBR+FQ, Intel AC 3168 / BT, `16 GiB` + `zram0`, THP (`hp250-mm.conf`), SATA SSD, `paccache.timer`, `journald` (`64M`), and `efi=noruntime`/`RMI4`.
- **`hp250-updater@local`** — Silent background Arch + AUR updater via `hp250-auto-update` (`/tmp`-backed `paru`), D-Bus `RunNow`/`Finished`, `.pacnew` status, and GNOME 51 `MessageTray` notifications.

## Installation

```bash
./install.sh
```

Log out and back in under Wayland, then enable all four extensions via `gnome-extensions enable hp250-*@local`. Verified live with SpiderMonkey `gjs-Reflect.parse` (`js_errors=0`) and zero shell JS errors post-reboot.

## Hardware Warning

Designed for single-screen `1366×768` TN HP 250 G6 (`2XZ15ES`) and relies on `hp250-sys-ctl` / `hp250-auto-update` from [`BlackJackIQ/hp250-rs`](https://github.com/BlackJackIQ/hp250-rs).

## Related Repositories

- [`BlackJackIQ/hp250-linux-stack`](https://github.com/BlackJackIQ/hp250-linux-stack) — Installer, `linux-hp250g6-2xz15es` kernel builder, 2-pass PGO `systemd 262.3-3.10`, and `etc-configs/`.
- [`BlackJackIQ/hp250-rs`](https://github.com/BlackJackIQ/hp250-rs) — Backend CLI (`hp250-sys-ctl`, `hp250-auto-update`, `hp250-health`).
- [`BlackJackIQ/hp250-efi`](https://github.com/BlackJackIQ/hp250-efi) — Minimal `10.5 KiB` `no_std` Rust UEFI bootloader.
- [`BlackJackIQ/ux581-gnome-shell-51`](https://github.com/BlackJackIQ/ux581-gnome-shell-51) — Upstream ASUS UX581GV GNOME Shell 51 extensions.

## License

GPL-3.0-or-later — see [LICENSE](LICENSE).
