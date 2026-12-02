#!/usr/bin/env bash
# terse-mode installer
#   curl -fsSL https://raw.githubusercontent.com/TheEmber7/terse-mode/main/install.sh | bash
#   ... | bash -s -- --uninstall
#   ... | bash -s -- --skill-only     (install skill, don't add always-on rules)
set -euo pipefail

REPO_RAW="https://raw.githubusercontent.com/TheEmber7/terse-mode/main"
BEGIN="<!-- terse-mode:begin -->"
END="<!-- terse-mode:end -->"
MODE="install"
ALWAYS_ON=1
for arg in "$@"; do
  case "$arg" in
    --uninstall) MODE="uninstall" ;;
    --skill-only) ALWAYS_ON=0 ;;
    *) echo "unknown option: $arg" >&2; exit 1 ;;
  esac
done

# Use local files if run from a clone, otherwise download.
SRC="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
fetch() {
  if [ -n "$SRC" ] && [ -f "$SRC/$1" ]; then cp "$SRC/$1" "$TMP/$1"
  else curl -fsSL "$REPO_RAW/$1" -o "$TMP/$1"; fi
}

# agent home : skills dir : global instructions file
AGENTS=(
  "$HOME/.claude:$HOME/.claude/skills:$HOME/.claude/CLAUDE.md"
  "$HOME/.codex:$HOME/.codex/skills:$HOME/.codex/AGENTS.md"
  "$HOME/.gemini::$HOME/.gemini/GEMINI.md"
  "$HOME/.config/opencode::$HOME/.config/opencode/AGENTS.md"
)

strip_block() { # remove our marked block from a file, if present
  [ -f "$1" ] || return 0
  awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1;next} $0==e{skip=0;next} !skip' "$1" > "$1.tmp" && mv "$1.tmp" "$1"
}

if [ "$MODE" = "install" ]; then fetch SKILL.md; fetch rules.md; fi

found=0
for entry in "${AGENTS[@]}"; do
  IFS=: read -r home skills rules <<<"$entry"
  [ -d "$home" ] || continue
  found=1
  name="$(basename "$home")"
  if [ "$MODE" = "uninstall" ]; then
    [ -n "$skills" ] && rm -rf "$skills/terse-mode"
    strip_block "$rules"
    echo "removed: $name"
    continue
  fi
  if [ -n "$skills" ]; then
    mkdir -p "$skills/terse-mode" && cp "$TMP/SKILL.md" "$skills/terse-mode/SKILL.md"
  fi
  if [ "$ALWAYS_ON" = 1 ]; then
    strip_block "$rules"
    { [ -s "$rules" ] && echo; echo "$BEGIN"; cat "$TMP/rules.md"; echo "$END"; } >> "$rules"
  fi
  echo "installed: $name"
done

[ "$found" = 1 ] || echo "No supported agent found (~/.claude, ~/.codex, ~/.gemini, ~/.config/opencode)."
