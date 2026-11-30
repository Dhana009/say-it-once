#!/bin/sh
# Installs say-it-once into Claude Code from this folder, after checking Claude Code can run its mod.
#
# say-it-once is a mod (a plugin with a hooks module). Mods need Claude Code 2.1.305 or later, and the plugin must be
# installed and enabled. A plugin that is not loaded cannot turn itself on, so this script does it, once.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
need=2.1.305

have=$(claude --version 2>/dev/null | sed -n 's/^\([0-9][0-9.]*\).*/\1/p')
if [ -z "$have" ]; then
  echo "say-it-once: Claude Code was not found. Install it first, then run this again."
  exit 1
fi

# True when version $1 is older than version $2 (each a.b.c).
older() {
  awk -v a="$1" -v b="$2" 'BEGIN {
    split(a, x, "."); split(b, y, ".")
    for (i = 1; i <= 3; i++) { if (x[i] + 0 < y[i] + 0) exit 0; if (x[i] + 0 > y[i] + 0) exit 1 }
    exit 1
  }'
}

if older "$have" "$need"; then
  echo "say-it-once needs Claude Code $need or later to run its mod; this one is $have."
  printf 'Update Claude Code now (claude update)? [y/N] '
  answer=''
  read -r answer || true
  case "$answer" in
    y|Y) claude update ;;
    *) echo "Nothing installed. Update Claude Code (claude update), then run this again."; exit 1 ;;
  esac
  have=$(claude --version 2>/dev/null | sed -n 's/^\([0-9][0-9.]*\).*/\1/p')
  if older "$have" "$need"; then
    echo "Claude Code is still $have after the update. Nothing installed."
    exit 1
  fi
fi

claude plugin validate "$here" >/dev/null 2>&1 || { claude plugin validate "$here"; exit 1; }
# A second run finds the marketplace and the plugin already there: both steps may say so without stopping the script.
claude plugin marketplace add "$here" || echo "(the say-it-once marketplace is already added)"
claude plugin install say-it-once@say-it-once || echo "(say-it-once is already installed)"
claude plugin enable say-it-once@say-it-once >/dev/null 2>&1 || true

if claude plugin list 2>/dev/null | grep -A4 'say-it-once@say-it-once' | grep -q 'enabled'; then
  echo "say-it-once is installed and enabled. Restart Claude Code to load it."
else
  echo "say-it-once was installed but is not shown as enabled: run 'claude plugin list' and enable it in /plugin."
  exit 1
fi
