# terse-mode

Makes AI coding agents reply minimally: key facts only, no preamble or recap, details only when asked. Saves context window and tokens.

## Install (terminal)

```bash
curl -fsSL https://raw.githubusercontent.com/TheEmber7/terse-mode/main/install.sh | bash
```

For each agent it finds (Claude Code, Codex, Gemini CLI, OpenCode) it:
- installs the skill (`~/.claude/skills/terse-mode`, `~/.codex/skills/terse-mode`)
- adds the always-on rules to the agent's global instructions (`~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md`, `~/.config/opencode/AGENTS.md`), so it applies in every session without needing to trigger

Re-running is safe (the rules block is replaced, not duplicated).

Options:

```bash
... | bash -s -- --skill-only   # skill only, no always-on rules
... | bash -s -- --uninstall    # remove everything
```

Alternative via the skills CLI: `npx skills add TheEmber7/terse-mode`

## Per project

Copy `rules.md` into the project's `CLAUDE.md` / `AGENTS.md`.

## Usage

Say "why" / "explain" / "more" for detail on one answer; "normal mode" to turn it off for the session.

## Files

- `SKILL.md`: the skill (full rules + examples)
- `rules.md`: compact always-on version for global instruction files
- `install.sh`: installer
