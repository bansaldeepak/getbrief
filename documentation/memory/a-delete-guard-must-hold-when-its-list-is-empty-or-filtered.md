---
name: a-delete-guard-must-hold-when-its-list-is-empty-or-filtered
description: A delete guard must hold when its list is empty or filtered
metadata:
  type: project
created: 2026-12-30
updated: 2026-12-30
valid_until: permanent
importance: 3
_brief:
  version: 1
  record_id: 6ff076e4-c7c6-4f49-9103-a935c2379559
  item:
    id: a-delete-guard-must-hold-when-its-list-is-empty-or-filtered
    type: memory
    title: A delete guard must hold when its list is empty or filtered
    status: active
    link: null
    pr: null
---

## Rule

Before code deletes something because "all members are done", check what happens when the member list
is empty or was filtered. `[].every(...)` is `true`, so an empty list means "delete".

**Why:** In shared-workspace-npm-install/S-001, `cleanupResolved` ignored repos whose folder was missing.
With the only member missing, the list was empty and an unsynced shared item was deleted.

**How to apply:**
1. Require a non-empty list before the delete.
2. Do not filter out members that cannot be checked. Unknown means "not done".
3. Add one test with an empty list and one with an unreachable member.
