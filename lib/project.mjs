// Project-scoped shared workspace — ~/.brief/projects/<name>/
// Pure Markdown files shared by repos on one machine. No database, no daemon.
// Every function takes an optional { home } so tests never touch the real ~/.brief.

import { existsSync, readFileSync, readdirSync, mkdirSync, rmSync } from "node:fs";
import { join, basename, resolve } from "node:path";
import { homedir } from "node:os";
import { stringify } from "yaml";
import { atomicText, splitRecord, recordMode, readRecordItems, createRecordText, createExclusive, updateRecord } from "./records.mjs";

export const ITEM_TYPES = { requirement: "requirements", decision: "decisions", memory: "memory" };
export const STALE_DAYS = 7;
const SPACE_DIRS = [...Object.values(ITEM_TYPES), "active"];
const NAME_RE = /^[a-z0-9][a-z0-9-]*$/;
const ITEM_STATUSES = ["active", "resolved"];
const ACTIVE_STATUSES = ["in_progress", "done"];
const RESOLVED_STATUSES = ["resolved", "done"];

// --- Paths ---

export function projectsDir(home = homedir()) {
  return join(home, ".brief", "projects");
}

export function ensureProjectsDir({ home = homedir() } = {}) {
  const dir = projectsDir(home);
  const existed = existsSync(dir);
  mkdirSync(dir, { recursive: true });
  return !existed;
}

function assertName(name) {
  if (typeof name !== "string" || !NAME_RE.test(name)) {
    throw new Error(`Invalid project name "${name}" — use lowercase letters, digits and dashes`);
  }
}

function projectPath(name, home) {
  assertName(name);
  return join(projectsDir(home), name);
}

export function requireProject(name, { home = homedir() } = {}) {
  const dir = projectPath(name, home);
  if (!existsSync(dir)) throw new Error(`Project "${name}" does not exist — run: brief project join ${name}`);
  return dir;
}

function assertStatus(status, allowed) {
  if (!allowed.includes(status)) throw new Error(`Unknown status "${status}" — use ${allowed.join(", ")}`);
}

export function slugify(text) {
  const slug = String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  if (!slug) throw new Error(`Cannot make a name from "${text}"`);
  return slug.slice(0, 60).replace(/-$/, "");
}

const today = () => new Date().toISOString().slice(0, 10);
const frontmatter = (data) => `---\n${stringify(data)}---\n`;

function readDoc(path) {
  return splitRecord(readFileSync(path, "utf8"), path);
}

function markdownFiles(dir) {
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")).sort() : [];
}

// --- Repo registration (.brief/project.json) ---

export function getRepoProjects(repoRoot) {
  const path = join(repoRoot, ".brief", "project.json");
  if (!existsSync(path)) return [];
  let data;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`Invalid .brief/project.json: ${error.message}`);
  }
  return Array.isArray(data?.projects) ? data.projects : [];
}

function writeRepoProjects(repoRoot, projects, joinedAt) {
  const path = join(repoRoot, ".brief", "project.json");
  atomicText(path, JSON.stringify({ projects, joined_at: joinedAt }, null, 2) + "\n");
}

function readJoinedAt(repoRoot) {
  const path = join(repoRoot, ".brief", "project.json");
  if (!existsSync(path)) return {};
  return JSON.parse(readFileSync(path, "utf8")).joined_at ?? {};
}

function readManifest(dir) {
  const path = join(dir, "manifest.md");
  if (!existsSync(path)) return null;
  const { data, body } = readDoc(path);
  const repos = data.repos ?? [];
  // People edit this file by hand, so "depends_on: web" must work like a one-item list.
  for (const repo of repos) if (repo.depends_on) repo.depends_on = [repo.depends_on].flat();
  return { data: { ...data, repos }, body };
}

function writeManifest(dir, manifest) {
  atomicText(join(dir, "manifest.md"), frontmatter(manifest.data) + manifest.body);
}

// role and dependsOn (repo names) are optional: leaving one out keeps the saved value, an empty
// value clears it. Unknown dependencies are allowed because that repo may join later.
export function joinProject(repoRoot, name, { home = homedir(), role, dependsOn } = {}) {
  const dir = projectPath(name, home);
  const absRoot = resolve(repoRoot);
  const repoName = basename(absRoot);
  if (dependsOn?.includes(repoName)) throw new Error(`Repo "${repoName}" cannot depend on itself`);
  const created = !existsSync(dir);
  for (const sub of SPACE_DIRS) mkdirSync(join(dir, sub), { recursive: true });
  const manifest = readManifest(dir) ?? {
    data: { name, created: today(), repos: [] },
    body: `\n# ${name}\n\nShared workspace for repos in this project.\n`,
  };
  let repo = manifest.data.repos.find((r) => r.path === absRoot);
  if (!repo) {
    repo = { path: absRoot, name: repoName, joined: today() };
    manifest.data.repos.push(repo);
  }
  if (role !== undefined) repo.role = role || undefined;
  if (dependsOn !== undefined) repo.depends_on = dependsOn.length ? [...new Set(dependsOn)] : undefined;
  writeManifest(dir, manifest);
  const projects = getRepoProjects(repoRoot);
  if (!projects.includes(name)) projects.push(name);
  const joinedAt = readJoinedAt(repoRoot);
  joinedAt[name] ??= new Date().toISOString();
  writeRepoProjects(repoRoot, projects, joinedAt);
  return { created, repoName };
}

export function leaveProject(repoRoot, name, { home = homedir() } = {}) {
  assertName(name);
  const projects = getRepoProjects(repoRoot);
  if (!projects.includes(name)) throw new Error(`This repo is not in project "${name}"`);
  const dir = projectPath(name, home);
  const manifest = readManifest(dir);
  if (manifest) {
    const absRoot = resolve(repoRoot);
    manifest.data.repos = manifest.data.repos.filter((r) => r.path !== absRoot);
    writeManifest(dir, manifest);
  }
  const joinedAt = readJoinedAt(repoRoot);
  delete joinedAt[name];
  writeRepoProjects(repoRoot, projects.filter((p) => p !== name), joinedAt);
}

// --- Shared space write ---

function writeItem(path, front, body) {
  atomicText(path, frontmatter(front) + `\n${body.trim()}\n`);
}

export function shareItem(name, type, title, content, sourceRepo, { home = homedir(), status = "active" } = {}) {
  const sub = ITEM_TYPES[type];
  if (!sub) throw new Error(`Unknown type "${type}" — use ${Object.keys(ITEM_TYPES).join(", ")}`);
  if (!title) throw new Error("A title is required");
  assertStatus(status, ITEM_STATUSES);
  const dir = requireProject(name, { home });
  const path = join(dir, sub, `${slugify(title)}.md`);
  const previousDoc = existsSync(path) ? readDoc(path) : null;
  const previous = previousDoc?.data;
  if (previous && previous.title !== title) throw new Error(`"${title}" has the same file name as "${previous.title}" — use a different title`);
  const front = {
    title,
    type,
    created: previous?.created ?? today(),
    updated: today(),
    source_repo: sourceRepo,
    status,
  };
  // No new content (for example, only marking it resolved) keeps the existing text.
  writeItem(path, front, `# ${title}\n\n${content || (previousDoc ? stripTitle(previousDoc.body.trim()) : "")}`);
  return path;
}

export function updateActiveWork(name, repoName, storyId, title, summary, { home = homedir(), status = "in_progress" } = {}) {
  const dir = requireProject(name, { home });
  assertStatus(status, ACTIVE_STATUSES);
  const story = storyId || "general";
  const path = join(dir, "active", `${slugify(repoName)}_${slugify(story)}.md`);
  const front = { repo: repoName, story, title, status, updated: today() };
  const previous = existsSync(path) ? stripTitle(readDoc(path).body.trim()) : "";
  writeItem(path, front, `# ${repoName} — ${story}: ${title}\n\n${summary || previous}`);
  return path;
}

// --- Shared space read ---

function readItems(name, sub, home) {
  const dir = join(projectPath(name, home), sub);
  // One damaged file must not hide every other shared item.
  return markdownFiles(dir).flatMap((file) => {
    const path = join(dir, file);
    try {
      const { data, body } = readDoc(path);
      return [{ file, path, data, body: body.trim() }];
    } catch (error) {
      console.error(`Warning: skipped unreadable shared item ${path}: ${error.message}`);
      return [];
    }
  });
}

export function readActiveWork(name, { home = homedir() } = {}) {
  return readItems(name, "active", home);
}

export function readSharedContext(name, { home = homedir() } = {}) {
  assertName(name);
  if (!existsSync(projectPath(name, home))) return "";
  const parts = [];
  for (const [type, sub] of Object.entries(ITEM_TYPES)) {
    for (const item of readItems(name, sub, home)) {
      if (RESOLVED_STATUSES.includes(item.data.status)) continue;
      parts.push(`### ${type}: ${item.data.title ?? item.file} (from ${item.data.source_repo ?? "?"}, ${item.data.updated ?? "?"})\n\n${stripTitle(item.body)}`);
    }
  }
  for (const item of readItems(name, "active", home)) {
    if (RESOLVED_STATUSES.includes(item.data.status)) continue;
    parts.push(`### active: ${item.data.repo} ${item.data.story} — ${item.data.title} [${item.data.status}]\n\n${stripTitle(item.body)}`);
  }
  return parts.length ? `## Shared context: ${name}\n\n${parts.join("\n\n")}\n` : "";
}

function stripTitle(body) {
  return body.replace(/^# .*(\n+|$)/, "").trim();
}

// Phase entry: everything the repo's joined projects share, as one Markdown block.
// Shared context is additive — a broken project never blocks the phase.
export function readSharedContextForPhase(repoRoot, { home = homedir() } = {}) {
  let projects;
  try {
    projects = getRepoProjects(repoRoot);
  } catch {
    return "";
  }
  const blocks = [];
  for (const name of projects) {
    try {
      const block = readSharedContext(name, { home });
      if (block) blocks.push(block);
    } catch (error) {
      blocks.push(`Warning: could not read shared context for ${name}: ${error.message}\n`);
    }
  }
  return blocks.join("\n");
}

export function searchSharedSpace(name, query, { home = homedir() } = {}) {
  assertName(name);
  // Same syntax as brief search: "a|b" matches either term, "a b" needs both.
  const any = query.includes("|");
  const terms = query.toLowerCase().split(any ? "|" : /\s+/).map((t) => t.trim()).filter(Boolean);
  const results = [];
  for (const sub of SPACE_DIRS) {
    for (const item of readItems(name, sub, home)) {
      const text = readFileSync(item.path, "utf8").toLowerCase();
      if (any ? terms.some((t) => text.includes(t)) : terms.every((t) => text.includes(t))) {
        results.push({ type: "shared", file: item.path, brief: item.data.title ?? item.file, status: item.data.status });
      }
    }
  }
  return results;
}

// --- Queries ---

export function listProjects({ home = homedir() } = {}) {
  const dir = projectsDir(home);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && NAME_RE.test(e.name))
    .map((e) => ({ name: e.name, repos: (readManifest(join(dir, e.name))?.data.repos ?? []).length }));
}

export function projectStatus(name, { home = homedir(), now = Date.now() } = {}) {
  const dir = requireProject(name, { home });
  let manifest = null;
  const warnings = [];
  try {
    manifest = readManifest(dir);
  } catch {
    warnings.push(`Could not read project manifest for ${name}`);
  }
  const repos = (manifest?.data.repos ?? []).map((r) => ({ ...r, reachable: existsSync(r.path) }));
  for (const repo of repos) if (!repo.reachable) warnings.push(`Repo path missing: ${repo.path}`);
  for (const repo of repos) {
    for (const dep of repo.depends_on ?? []) {
      if (!repos.some((r) => r.name === dep)) warnings.push(`${repo.name} depends on ${dep}, which has not joined this project`);
    }
  }
  const items = [];
  for (const sub of SPACE_DIRS) {
    for (const item of readItems(name, sub, home)) {
      const updated = Date.parse(item.data.updated);
      const stale = !RESOLVED_STATUSES.includes(item.data.status) && Number.isFinite(updated) && (now - updated) / 86400000 > STALE_DAYS;
      items.push({ dir: sub, file: item.file, title: item.data.title, status: item.data.status, updated: item.data.updated, stale });
      if (stale) warnings.push(`Stale (>${STALE_DAYS} days): ${sub}/${item.file}`);
    }
  }
  return { name, repos, items, warnings };
}

// --- Retro: sync back to repo memory, then clean up ---

// Copies shared requirements/decisions/memory into the repo's documentation/memory/.
// Re-running overwrites the same files, so sync is safe to repeat.
export function syncSharedToRepo(name, repoRoot, { home = homedir() } = {}) {
  requireProject(name, { home });
  const memoryDir = join(repoRoot, "documentation", "memory");
  const managed = recordMode(repoRoot);
  const existing = managed ? readRecordItems(repoRoot) : [];
  const synced = [];
  for (const [type, sub] of Object.entries(ITEM_TYPES)) {
    for (const item of readItems(name, sub, home)) {
      const slug = `shared-${name}-${type}-${basename(item.file, ".md")}`;
      const title = `Shared from project ${name}: ${item.data.title ?? slug}`;
      const text = `${item.body}\n\n_Synced from shared ${type} (${name}, source repo: ${item.data.source_repo ?? "?"})._`;
      const front = {
        name: slug,
        description: title,
        type: "project",
        created: item.data.created ?? today(),
        updated: today(),
        valid_until: "permanent",
        importance: 2,
      };
      const file = `documentation/memory/${slug}.md`;
      const path = join(memoryDir, `${slug}.md`);
      if (!managed) {
        atomicText(path, frontmatter(front) + `\n${text}\n`);
      } else if (existing.some((i) => i.id === slug)) {
        updateRecord(repoRoot, existing.find((i) => i.id === slug), {}, { body: text, frontmatter: { updated: today() } });
      } else {
        const record = { id: slug, type: "memory", title, status: "active", link: null, pr: null };
        createExclusive(path, createRecordText(frontmatter(front) + `\n${text}\n`, record));
      }
      markSynced(item, repoRoot);
      synced.push(file);
    }
  }
  return synced;
}

// Remember which repos already copied this version. shareItem rewrites the frontmatter, so
// changed content must be synced again by every repo.
function markSynced(item, repoRoot) {
  const syncedBy = item.data.synced_by ?? [];
  const root = resolve(repoRoot);
  if (syncedBy.includes(root)) return;
  writeItem(item.path, { ...item.data, synced_by: [...syncedBy, root] }, item.body);
}

// Removes finished active summaries, and resolved items once every member repo has synced
// them — otherwise the first repo to sync would delete knowledge the others still need. A member
// whose path is missing still counts: it may be on an unmounted disk or moved for a moment.
export function cleanupResolved(name, { home = homedir() } = {}) {
  assertName(name);
  const removed = [];
  const members = (readManifest(projectPath(name, home))?.data.repos ?? []).map((r) => r.path);
  for (const sub of SPACE_DIRS) {
    for (const item of readItems(name, sub, home)) {
      const syncedBy = item.data.synced_by ?? [];
      const ready = sub === "active" || (members.length > 0 && members.every((path) => syncedBy.includes(path)));
      if (RESOLVED_STATUSES.includes(item.data.status) && ready) {
        rmSync(item.path);
        removed.push(`${sub}/${item.file}`);
      }
    }
  }
  return removed;
}
