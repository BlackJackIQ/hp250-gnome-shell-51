# hp250g6-gnome-shell-51

[![CI](https://github.com/BlackJackIQ/hp250g6-gnome-shell-51/actions/workflows/ci.yml/badge.svg)](https://github.com/BlackJackIQ/hp250g6-gnome-shell-51/actions/workflows/ci.yml)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-blue.svg)](LICENSE)

Four single-screen **GNOME Shell 51 (Wayland, strict ESM)** extensions for **HP 250 G6** (`1366×768` TN, AC-powered Intel Pentium N4200), ported 1:1 from [`ux581-gnome-shell-51`](https://github.com/BlackJackIQ/ux581-gnome-shell-51) with **zero top-bar clutter** (all controls live in Libadwaita `prefs.js` and Quick Settings). See [CHANGELOG.md](CHANGELOG.md).

## Extensions (`extensions/`)
- **`hp250g6-shell-polish@local`** — `2×2` Quick Settings (`Wi-Fi | Bluetooth / Dark Style | Night Light`), Light/Dark TN sync (`adw-gtk3` + `Bibata-Modern-Classic` <-> `adw-gtk3-dark` + `Bibata-Modern-Ice`), clean layout names, English `Pictures/Screenshots`, hidden a11y icon, and GNOME/Zen inspector.
- **`hp250g6-cpu@local`** — Libadwaita telemetry for N4200 (`x86_pkg_temp`, `intel_cpufreq` governor selector, Turbo Boost, and `6–15W` RAPL presets via `hp250g6-sys-ctl`).
- **`hp250g6-system@local`** — Libadwaita inspector/toggles for Quad9 DoT, BBR+FQ, Intel AC 3168 / BT, 16 GiB + `zram0`, THP (`hp250-mm.conf`), SATA SSD, `paccache.timer`, `journald` (`64M`), and `efi=noruntime`/`RMI4`.
- **`hp250g6-updater@local`** — Silent background Arch + AUR updater via `hp250g6-auto-update` (`/tmp`-backed `paru`), D-Bus `RunNow`/`Finished`, `.pacnew` status, and GNOME 51 `MessageTray` notifications.

## Installation
~~~bash
./install.sh
~~~

## License
GPL-3.0-or-later — see [LICENSE](LICENSE).
