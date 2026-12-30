# shared-workspace-npm-install/S-001: Shared agent workspace and portable install — Summary

## What Changed

- `lib/project.mjs`, `lib/commands/project.mjs`: `brief project` join, leave, list, context, status,
  share, active, sync and search
- `brief project join --role --depends-on`: repo roles and dependencies, shown in status
- `lib/search.mjs`: `brief search` includes shared items of joined projects
- `lib/init.mjs`: creates `~/.brief/projects/`
- `skills/brief/`: discover, plan, implement and retro point to `references/shared-context.md`
- `scripts/install.sh`, `package.json`: curl installer, publish fields, Node 24 minimum

## Decisions Made

- Resolved items wait for every listed member, even one whose folder is missing. Losing shared text
  is worse than keeping a file too long. A repo deleted for good is removed from `manifest.md` by hand.
- Statuses are a fixed list: `active|resolved` for items, `in_progress|done` for active work.

## Review

Scope: base `a43bc5c`, candidate `bf2f55e`, clean tree. Reviewed directly by the session agent, not
by a separate reviewer agent.
Constraints checked: coding style, verification discipline, records contract, PRD and TRD.

| ID | Severity | Origin | Finding | Resolution and verification |
|----|----------|--------|---------|-----------------------------|
| F1 | important | introduced | An invalid name in `.brief/project.json` crashed `brief search` | Fixed in `bf2f55e`; warns and searches the rest; test failed before, passes after |
| F2 | important | introduced | Resolved items were deleted when the unsynced member was missing, or no members existed | Fixed in `bf2f55e`; two tests failed before, pass after |
| F3 | minor | introduced | Unknown statuses and project names were silently accepted | Fixed in `bf2f55e`; five tests failed before, pass after |

Incremental review of `3d2f6be` (roles and dependencies): F4, important, introduced. A hand-edited
`depends_on: web` would have crashed `brief project status`. Fixed before the commit, with a test.

Existing debt: none raised.
Verdict: ready for next local phase.

## Testing

On `3d2f6be`, macOS 27.3.1 arm64:

- `node --test`: 383 passed, 0 failed (Node 26.15.1)
- `npm run check:skills`: 0 problems
- `install.sh` from the local repo, then the two-repo flow in a temporary home: passed (Node 24.22.2)

Not tested: Linux and cloud machines, `npx getbrief`.

## Follow-up

- `npx getbrief` (R10) needs an npm publish.
