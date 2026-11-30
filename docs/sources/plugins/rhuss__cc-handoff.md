<!-- Saved copy of the README of https://github.com/rhuss/cc-handoff, fetched 2026-11-30. Copyright its authors; see that repository's licence. -->

# cc-handoff

A [Claude Code](https://docs.anthropic.com/en/docs/claude-code) plugin for session handoffs. Creates structured narrative documents at session end that capture decisions, unfinished work, and subtle context for seamless pickup in future sessions.

The handoff concept is inspired by Steve Yegge's ["Anti-Clonking Device"](https://yegge.ai/essays/model-welfare) idea: instead of abruptly ending a session and losing context, agents write their own handoff notes that the next session can pick up. As Yegge puts it, "the next day, they're just reading their diary, and with it comes much-needed clarity and continuity."

## How it works

1. At the end of a session, run `/handoff`
2. The agent reflects on the session and writes a handoff document to `~/.claude/handoffs/<project>/`
3. A `SessionStart` hook (registered by the plugin) scans for pending handoffs
4. Next session, you can load any pending handoff when you're ready

Handoff documents are organized by project (derived from git remote or directory name) and include YAML frontmatter with project, timestamp, branch, and summary fields.

## Installation

Clone the repository and install via Make:

```bash
git clone https://github.com/rhuss/cc-handoff.git
cd cc-handoff
make install
```

This registers the local marketplace and installs the handoff plugin into Claude Code.

To verify the plugin is installed:

```bash
claude plugin list
```

### Updating

To update after pulling new changes:

```bash
make reinstall
```

### Uninstalling

```bash
make uninstall
```

### Migrating from previous version

If you installed an earlier version of cc-handoff that used a manual `SessionStart` hook, remove the old hook entry from `~/.claude/settings.json`. Look for and delete the block that references `~/.claude/handoffs/scan-pending.sh`:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/handoffs/scan-pending.sh"
          }
        ]
      }
    ]
  }
}
```

The plugin now registers its own `SessionStart` hook automatically, so the manual entry is no longer needed.

## Usage

### Creating a handoff

```
/handoff
```

The agent writes a markdown document with five sections: Session Summary, Key Decisions, Unfinished Work, Context & Gotchas, and Next Steps.

### Picking up a handoff

When you start a new session, a compact notification tells you how many handoffs are available:

```
3 handoffs available (latest: Aug 5). Say "load handoff" to pick one up, or "load latest handoff" to skip selection.
```

You can load handoffs in several ways:

- **"load handoff"** (or `/handoff --load`): presents an interactive selection UI where you can pick one or more handoffs to load
- **"load latest handoff"** (or `/handoff --load-latest`): loads the most recent handoff immediately without any selection prompt
- **"skip handoffs"**: dismisses the notification

Loaded handoffs are archived to a `consumed/` subdirectory and won't appear again.

### Configuration

Create `~/.claude/handoffs/config.yml` to customize behavior:

```yaml
max_handoffs: 5
notification: proactive
auto_handoff: false
```

| Key | Default | Description |
|-----|---------|-------------|
| `max_handoffs` | `5` | Maximum pending handoffs kept per project (minimum 1) |
| `max_consumed` | `10` | Maximum consumed (archived) handoffs per project. `0` = keep none, `-1` = keep all. |
| `notification` | `proactive` | How the SessionStart hook notifies about pending handoffs |
| `auto_handoff` | `false` | When true, the agent proactively writes draft handoffs during sessions with significant context |

#### Notification modes

| Mode | Behavior |
|------|----------|
| `proactive` | Agent proactively mentions pending handoffs at session start (default) |
| `passive` | Handoff info is available to the agent but it won't interrupt you. You can still say "load handoff" anytime. |
| `quiet` | Hook produces no output. Fully manual: use "load handoff" or `/handoff --load` when you want to check. |

Consumed handoffs are capped at `max_consumed` per project (default 10). Set to `0` to never keep consumed handoffs, or `-1` to keep all. Old handoffs beyond these limits are automatically deleted when you create a new handoff with `/handoff`.

## Directory layout

### Plugin structure (this repository)

```
cc-handoff/
  .claude-plugin/
    marketplace.json          # Local marketplace manifest
  handoff/
    .claude-plugin/
      plugin.json             # Plugin manifest
    hooks.json                # SessionStart hook registration
    scripts/
      get-project-slug.sh    # Shared project slug derivation
      retention-cleanup.sh   # Prunes old handoffs beyond configured limit
      scan-pending.sh        # SessionStart hook that scans for pending handoffs
    skills/
      handoff/
        SKILL.md              # /handoff slash command definition
  Makefile                    # Install/uninstall/validate targets
```

### Handoff storage (created at runtime)

```
~/.claude/handoffs/
  config.yml                          # Optional configuration
  my-project/
    2026-08-04-auth-refactor.md       # Pending handoff
    consumed/
      2026-08-03-initial-setup.md     # Archived (already loaded)
    drafts/                           # Auto-handoff drafts (when auto_handoff: true)
      2026-08-04-debug-session.md     # Draft snapshot
  other-project/
    2026-08-01-ci-pipeline-fix.md
```

## License

Apache License 2.0

---

<!-- The licence of https://github.com/rhuss/cc-handoff, as published there on 2026-11-30: -->

```
Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to the Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by the Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding any notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   Copyright 2026 Roland Huss

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
```
