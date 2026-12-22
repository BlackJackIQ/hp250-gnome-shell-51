#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
DST="$HOME/.local/share/gnome-shell/extensions"
mkdir -p "$DST"
for dir in "$ROOT"/extensions/hp250g6-*@local; do
  [ -d "$dir" ] || continue
  uuid="$(basename "$dir")"
  rm -rf "$DST/$uuid"
  cp -a "$dir" "$DST/$uuid"
  [ -d "$DST/$uuid/schemas" ] && glib-compile-schemas --strict "$DST/$uuid/schemas"
  echo "Installed $uuid -> $DST/$uuid"
done
echo "Done. Log out/in (Wayland) and enable extensions via gnome-extensions enable <uuid>."
