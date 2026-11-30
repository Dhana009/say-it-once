#!/bin/sh
# Tests install.sh against a fake `claude` that records its calls. Run: sh tests/test_install.sh
# Each case names the harm it guards against.
here=$(cd "$(dirname "$0")/.." && pwd)
fails=0
tmp=$(mktemp -d)
mkdir -p "$tmp/bin"
cat > "$tmp/bin/claude" <<'EOF'
#!/bin/sh
echo "$*" >> "$FAKE_LOG"
case "$1 $2" in
  "--version ") [ -n "$FAKE_VERSION" ] && echo "$FAKE_VERSION (Claude Code)" ;;
  "plugin marketplace") [ -n "$FAKE_AGAIN" ] && { echo "already added" >&2; exit 1; } ;;
  "plugin install") [ -n "$FAKE_AGAIN" ] && { echo "already installed" >&2; exit 1; } ;;
  "plugin list") [ -z "$FAKE_DISABLED" ] && printf '  say-it-once@say-it-once\n    Status: enabled\n' ;;
esac
exit 0
EOF
chmod +x "$tmp/bin/claude"
run() { # version, answer, extra environment (NAME=value ...)
  : > "$tmp/log"
  v=$1; a=$2; shift 2
  printf '%s\n' "$a" | env PATH="$tmp/bin:$PATH" FAKE_LOG="$tmp/log" FAKE_VERSION="$v" "$@" sh "$here/install.sh" > "$tmp/out" 2>&1
  echo $?
}
expect() { # name, condition result (0 = holds)
  if [ "$2" -eq 0 ]; then echo "pass: $1"; else echo "FAIL: $1"; cat "$tmp/out"; fails=$((fails + 1)); fi
}

code=$(run 2.1.332 "")
expect "a new enough Claude Code: installed and enabled (harm: the mod never loads)" "$([ "$code" = 0 ] && grep -q 'plugin install say-it-once@say-it-once' "$tmp/log"; echo $?)"
code=$(run 2.1.200 n)
expect "too old, update refused: nothing installed (harm: a plugin that cannot run)" "$([ "$code" = 1 ] && ! grep -q 'plugin install' "$tmp/log"; echo $?)"
code=$(run 2.1.200 y)
expect "too old, update accepted but still old: nothing installed (harm: a plugin that cannot run, after all)" "$([ "$code" = 1 ] && grep -q '^update' "$tmp/log" && ! grep -q 'plugin install' "$tmp/log"; echo $?)"
code=$(run 2.10.0 "")
expect "versions compare by number, not by text (harm: 2.10 read as older than 2.1.305)" "$([ "$code" = 0 ] && ! grep -q '^update' "$tmp/log"; echo $?)"
code=$(run 2.1.305 "")
expect "exactly the needed version installs (harm: the boundary refused)" "$([ "$code" = 0 ] && ! grep -q '^update' "$tmp/log"; echo $?)"
code=$(run "" "")
expect "Claude Code not found: says so, installs nothing (harm: a confusing failure)" "$([ "$code" = 1 ] && grep -q 'not found' "$tmp/out"; echo $?)"
code=$(run 2.1.332 "" FAKE_AGAIN=1)
expect "a second run still ends enabled, without stopping (harm: a re-run that dies half way)" "$([ "$code" = 0 ] && grep -q 'installed and enabled' "$tmp/out"; echo $?)"
code=$(run 2.1.332 "" FAKE_DISABLED=1)
expect "installed but not enabled: says how to enable it (harm: a plugin silently off)" "$([ "$code" = 1 ] && grep -q 'not shown as enabled' "$tmp/out"; echo $?)"
code=$(run 2.1.200 "" )
expect "no answer at the update question (no terminal): nothing installed, with the next step (harm: a silent exit)" "$([ "$code" = 1 ] && grep -q 'claude update' "$tmp/out"; echo $?)"
rm -rf "$tmp"

[ "$fails" -eq 0 ] && echo "all pass" || { echo "$fails failed"; exit 1; }
