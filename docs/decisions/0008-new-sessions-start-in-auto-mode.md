---
status: accepted
date: 2026-12-01
decision-makers: the maintainer
consulted: Claude (Opus 5.5)
---

# Sessions opened by /restart and /side start in auto mode, or the mode the person sets

## Context and Problem Statement

A session `/restart` or `/side` opens starts in Claude Code's default mode and asks permission for each step. Which
mode should it start in?

## Decision Drivers

* The maintainer: "By default, turn it on auto mode. And if the user configures you, you can open it in bypass
  permission mode also. It depends on the user configuration."
* `claude --permission-mode` takes `auto`, `bypassPermissions`, `acceptEdits`, `manual`, `plan` and `dontAsk`
  (Claude Code 2.1.333); both `auto` and `bypassPermissions` start with no screen to confirm.

## Considered Options

* Start in Claude Code's default mode
* A setting, `permissionMode`, auto by default

## Decision Outcome

Chosen option: "A setting, auto by default", because the person picks once and every new session follows. The setting
is a picker over the six modes; a value outside them counts as unset.

### Consequences

* Good, because restarted and side sessions run without a prompt for each step.
* Bad, because bypassPermissions, when chosen, lets the new session run any command without asking: the person's choice.

### Confirmation

Tests check the default (auto), a set mode (bypassPermissions) and that each test fails without the flag. A real run on
2026-12-01: a session restarted in Orca showed "auto mode on".
