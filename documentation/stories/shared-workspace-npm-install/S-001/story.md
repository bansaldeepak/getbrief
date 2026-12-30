---
{
  _brief:
    {
      version: 1,
      record_id: 13c06003-c29a-4ea2-a319-92f624f500f9,
      item:
        {
          id: shared-workspace-npm-install/S-001,
          type: story,
          title: Shared agent workspace and portable install,
          status: done,
          branch: feature/shared-workspace-npm-install,
          story: documentation/stories/shared-workspace-npm-install/S-001/story.md,
          link: null,
          pr: https://github.com/bansaldeepak/getbrief/pull/33
        }
    }
}
---
# shared-workspace-npm-install/S-001: Shared agent workspace and portable install

**Status**: done
**Branch**: feature/shared-workspace-npm-install
**Created**: 2026-11-03

## Context

Project-scoped shared workspace at ~/.brief/projects for cross-repo agent context, plus portable installer. See PRD/TRD.

## Goal

Agents in different repos on one machine can share requirements, decisions and active work through
a project, and Brief can be installed with one command.

## Acceptance Criteria

- [x] A repo can join, leave and list projects; the first join creates the project (R2, R12)
- [x] Init and the installer create `~/.brief/projects/` (R1)
- [x] Items shared in one repo are readable and searchable from another (R3, R4, R5)
- [x] Sync copies shared items into repo memory; resolved items go only after every member synced (R6, R7)
- [x] Status shows members, items, stale items and missing repos (R8)
- [x] `scripts/install.sh` puts `brief` on PATH, or fails clearly without Node 24 (R9)
- [x] The manifest records repo roles and dependencies, and status shows them (R11)

## Scope

**In scope:** project-level sharing on one machine, lifecycle skill pointers, curl installer,
`package.json` publish fields.
**Out of scope:** org/global levels, cross-machine sync, messaging, publishing to npm (R10).
