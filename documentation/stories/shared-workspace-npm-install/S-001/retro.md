# shared-workspace-npm-install/S-001: Retrospective

Story and covered revision: shared-workspace-npm-install/S-001 at `bf2f55e`
Timing/status: complete

Planned vs delivered: all 7 tasks delivered. R11 (must-have) is partly met: the manifest has no repo
roles or dependencies. R10 (nice-to-have) waits for an npm publish.

What worked:
- Testing in a temporary home folder checked the real installer and two-repo flow
  without touching the user's `~/.brief`.
- Review probes ran real commands against suspected faults, so only reproduced defects were reported.

What did not:
- 367 passing tests missed three defects. Tests covered broken JSON, but not valid JSON with bad values.
- The cleanup rule was wrong twice: `a0bbcaf` stopped the first sync from deleting items, but its filter
  for missing repos still allowed early deletion.
- The PRD lists roles and dependencies as must-have, but the TRD dropped them without a recorded decision.
- `story.md` and `summary.md` stayed as templates until this retro. Task files still have no details.

User choices captured: on 2026-12-30 the user chose to fix all three defects, complete the retro, then
publish the PR. The user merges. Scope: this story.

Learnings:

| Evidence | Action | Destination | Status |
|----------|--------|-------------|--------|
| F2: `every()` is true for an empty list, so filtering members allowed a delete | Record the check | memory `a-delete-guard-must-hold-when-its-list-is-empty-or-filtered` | completed |
| F1: code read a user-edited file and trusted its values | Regression test with bad values | `test/project.test.mjs` | completed |
| R11 lost between PRD and TRD | Ask the user | `summary.md` follow-up | pending |

Rules/skills/agents updated: `skills/brief/references/shared-context.md` explains missing members.
No shared rule changed; none was authorized.
Memory curation: one memory added and indexed; none superseded or retired.
Pending observations/follow-up: installer on Linux and cloud machines, owner: user, trigger: first
install there. R11 decision, owner: user, trigger: next work on projects.

## Incremental: roles and dependencies (`3d2f6be`)

- The user chose on 2026-12-30 to build R11 in this PR. It is now met, so the R11 follow-up above is closed.
- Planned vs delivered: 8 tasks, all delivered.
- The F1 learning (do not trust values in a file people edit) was applied during the build. It caught a
  crash on a hand-edited `depends_on` before the commit.
- No new memory or rule: the existing learnings cover this.
