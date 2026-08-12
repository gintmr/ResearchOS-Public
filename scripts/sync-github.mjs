import { execFile, spawn } from "node:child_process";
import { cp, mkdtemp, mkdir, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const push = process.argv.includes("--push");
const privateOnly = process.argv.includes("--private-only");
const publicOnly = process.argv.includes("--public-only");
if (privateOnly && publicOnly) throw new Error("Choose either --private-only or --public-only.");

const config = JSON.parse(await readFile(path.join(root, "config/public-sync.json"), "utf8"));
const privatePolicy = JSON.parse(await readFile(path.join(root, "config/public-sync.private.json"), "utf8"));
const publicFallbacks = {
  BASELINE_MIGRATION: "  const baselines = project.baselines;",
  PROJECT_MIGRATION: `  const benchmarks = project.benchmarks ?? [];
  const runStages = baseRunStages;
  const experimentTables = project.experimentTables?.length
    ? project.experimentTables.map(normalizeTable)
    : [{ id: "main-results", title: "Experiment results", description: "", kind: "raw-results" as const, protocolId: "", comparable: false, ...legacyExperimentTable }];
  const experimentTable = { columns: experimentTables[0].columns, rows: experimentTables[0].rows };`,
  VALIDATION_MIGRATION: `  const validationIssues = baseValidationIssues;
  const findings = project.findings;
  const actions = project.actions.map((action, index) => {
    const { priority: _legacyPriority, ...cleanAction } = action as Project["actions"][number] & { priority?: unknown };
    const rawTitle = String(cleanAction.title ?? cleanAction.text ?? "");
    return {
      ...cleanAction,
      id: cleanAction.id ?? \`TODO-\${String(index + 1).padStart(3, "0")}\`,
      title: rawTitle || \`Todo \${index + 1}\`,
      detail: cleanAction.detail ?? "",
      createdAt: cleanAction.createdAt ?? "",
    };
  });`,
  STATS_MIGRATION: "    stats: project.stats,",
};
const videoExtensions = new Set([".avi", ".m4v", ".mkv", ".mov", ".mp4", ".webm"]);

function slash(value) {
  return value.split(path.sep).join("/");
}

function relativeTo(base, file) {
  return slash(path.relative(base, file));
}

function excluded(file) {
  const rel = relativeTo(root, file);
  const basename = path.basename(file);
  return config.excludeFiles.includes(rel)
    || config.excludeFiles.includes(basename)
    || config.excludePrefixes.some((prefix) => rel === prefix.slice(0, -1) || rel.startsWith(prefix))
    || config.excludeSuffixes.some((suffix) => rel.endsWith(suffix));
}

function isVideoPath(file) {
  const rel = slash(file).toLowerCase();
  return rel.split("/").includes("video") || videoExtensions.has(path.extname(rel));
}

async function collect(file, output = []) {
  if (excluded(file)) return output;
  const info = await stat(file);
  if (info.isDirectory()) {
    for (const name of await readdir(file)) await collect(path.join(file, name), output);
  } else if (info.isFile()) output.push(file);
  return output;
}

async function exportedFiles() {
  const files = [];
  for (const entry of config.include) {
    const source = path.join(root, entry);
    try {
      await collect(source, files);
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  return [...new Set(files)].sort();
}

function stripPrivateSections(source, file) {
  const startPattern = /^\s*\/\/ PUBLIC_SNAPSHOT_PRIVATE_START:([A-Z0-9_]+)\s*$/gm;
  let output = "";
  let cursor = 0;
  let match;
  while ((match = startPattern.exec(source))) {
    const key = match[1];
    const endToken = `// PUBLIC_SNAPSHOT_PRIVATE_END:${key}`;
    const end = source.indexOf(endToken, startPattern.lastIndex);
    if (end < 0) throw new Error(`Missing ${endToken} in ${file}.`);
    const afterEnd = source.indexOf("\n", end + endToken.length);
    const fallback = publicFallbacks[key] ?? "";
    output += source.slice(cursor, match.index) + (fallback ? `${fallback}\n` : "");
    cursor = afterEnd < 0 ? source.length : afterEnd + 1;
    startPattern.lastIndex = cursor;
  }
  output += source.slice(cursor);
  output = output.replace(/^\s*\/\/ PUBLIC_SNAPSHOT_PUBLIC_FALLBACK:[A-Z0-9_]+\s*\n?/gm, "");
  if (/^\s*\/\/ PUBLIC_SNAPSHOT_PRIVATE_(?:START|END):/m.test(output)) {
    throw new Error(`Unprocessed private snapshot marker in ${file}.`);
  }
  return output;
}

async function copyPublicSnapshot(destination) {
  const files = await exportedFiles();
  for (const file of files) {
    const rel = relativeTo(root, file);
    const target = path.join(destination, rel);
    await mkdir(path.dirname(target), { recursive: true });
    if (config.textExtensions.includes(path.extname(file).toLowerCase())) {
      await writeFile(target, stripPrivateSections(await readFile(file, "utf8"), rel));
    } else await cp(file, target);
  }
  await writeFile(path.join(destination, ".research-os-public-snapshot"), "Generated from the private Research OS repository.\n");
  return files.length;
}

async function copyPrivateSnapshot(destination) {
  const { stdout } = await git(["ls-files", "-z"]);
  const files = stdout.split("\0").filter(Boolean);
  let copied = 0;
  let skippedVideos = 0;
  for (const rel of files) {
    if (isVideoPath(rel)) {
      skippedVideos += 1;
      continue;
    }
    const source = path.join(root, rel);
    const target = path.join(destination, rel);
    try {
      const info = await stat(source);
      if (!info.isFile()) continue;
      await mkdir(path.dirname(target), { recursive: true });
      await cp(source, target);
      copied += 1;
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  const leaked = (await walk(destination)).map((file) => relativeTo(destination, file)).filter(isVideoPath);
  if (leaked.length) throw new Error(`Private snapshot contains video files:\n${leaked.map((item) => `  - ${item}`).join("\n")}`);
  process.stdout.write(`Private snapshot ready: ${copied} files; ${skippedVideos} tracked video files omitted.\n`);
}

async function walk(directory, output = []) {
  for (const name of await readdir(directory)) {
    if (name === ".git") continue;
    const file = path.join(directory, name);
    const info = await stat(file);
    if (info.isDirectory()) await walk(file, output);
    else if (info.isFile()) output.push(file);
  }
  return output;
}

async function auditSnapshot(directory) {
  const markers = privatePolicy.privateTextMarkers.filter((value) => typeof value === "string" && value.trim());
  if (!markers.length) throw new Error("config/public-sync.private.json must declare at least one privateTextMarker.");
  const failures = [];
  for (const file of await walk(directory)) {
    if (!config.textExtensions.includes(path.extname(file).toLowerCase())) continue;
    const info = await stat(file);
    if (info.size > 2_000_000) continue;
    const source = await readFile(file, "utf8");
    for (const marker of markers) {
      if (source.toLocaleLowerCase().includes(marker.toLocaleLowerCase())) failures.push(`${relativeTo(directory, file)} → ${marker}`);
    }
  }
  if (failures.length) throw new Error(`Public export contains private project markers:\n${failures.map((item) => `  - ${item}`).join("\n")}`);
}

async function verifyPublicTypes(directory) {
  const dependencyRoot = path.join(root, "node_modules");
  try {
    await stat(dependencyRoot);
  } catch {
    throw new Error("Run npm install before syncing so the generated public snapshot can be type-checked.");
  }
  const dependencyLink = path.join(directory, "node_modules");
  await symlink(dependencyRoot, dependencyLink, "dir");
  try {
    await run(process.execPath, [path.join(dependencyRoot, "typescript/bin/tsc"), "--noEmit", "--incremental", "false", "--project", path.join(directory, "tsconfig.json")], directory);
  } finally {
    await rm(dependencyLink, { recursive: true, force: true });
  }
}

async function git(args, cwd = root, options = {}) {
  return execFileAsync("git", args, { cwd, maxBuffer: 4_000_000, ...options });
}

async function gitWithProgress(args, cwd = root) {
  await run("git", ["-c", "progress.delay=0", ...args], cwd);
}

async function run(command, args, cwd = root) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code, signal) => code === 0 ? resolve() : reject(new Error(`${command} exited with ${code ?? signal}`)));
  });
}

async function requireRepository() {
  try {
    await git(["rev-parse", "--show-toplevel"]);
  } catch {
    throw new Error("ResearchOS is not a Git repository. Follow docs/github-dual-repository.md first.");
  }
  const { stdout } = await git(["status", "--porcelain"]);
  if (stdout.trim()) throw new Error("Commit or stash the current changes before syncing.");
}

async function remoteUrl(name) {
  try {
    return (await git(["remote", "get-url", name])).stdout.trim();
  } catch {
    throw new Error(`Missing Git remote '${name}'. See docs/github-dual-repository.md.`);
  }
}

async function commitBackup(profile) {
  const target = profile === "private" ? "private-data/state" : "data/public/state";
  await run("node", ["scripts/backup-private-data.mjs", "--profile", profile]);
  await git(["add", "--", target]);
  const changed = await git(["diff", "--cached", "--quiet"]).then(
    () => false,
    (error) => {
      if (error?.code === 1) return true;
      throw error;
    },
  );
  if (changed) await git(["commit", "-m", `Backup ${profile} Research OS data`]);
}

async function preparePublicDirectory(destination) {
  const count = await copyPublicSnapshot(destination);
  await auditSnapshot(destination);
  await verifyPublicTypes(destination);
  process.stdout.write(`Public snapshot audit passed: ${count} source files; private data removed automatically.\n`);
}

async function resetCloneWorktree(directory) {
  for (const entry of await readdir(directory)) {
    if (entry !== ".git") await rm(path.join(directory, entry), { recursive: true, force: true });
  }
}

async function commitAndPushSnapshot(directory, message, branch, label) {
  await git(["add", "-A"], directory);
  if (!(await git(["status", "--porcelain"], directory)).stdout.trim()) {
    process.stdout.write(`${label} snapshot is unchanged.\n`);
    return;
  }
  await git(["-c", "user.name=Research OS Sync", "-c", "user.email=research-os@local", "commit", "-m", message], directory);
  await gitWithProgress(["push", "--progress", "origin", `HEAD:${branch}`], directory);
  process.stdout.write(`Synced ${label}/${branch}.\n`);
}

if (!push) {
  const auditRoot = await mkdtemp(path.join(os.tmpdir(), privateOnly ? "research-os-private-audit-" : "research-os-public-audit-"));
  try {
    if (privateOnly) await copyPrivateSnapshot(auditRoot);
    else await preparePublicDirectory(auditRoot);
  } finally {
    await rm(auditRoot, { recursive: true, force: true });
  }
  process.stdout.write("Dry run only. Use npm run sync:private or npm run sync:public to push one repository.\n");
  process.exit(0);
}

await requireRepository();
const privateUrl = publicOnly ? undefined : await remoteUrl("private");
const publicUrl = privateOnly ? undefined : await remoteUrl("public");
if (privateUrl && publicUrl && privateUrl === publicUrl) throw new Error("The private and public remotes must use different repositories.");

process.stdout.write("Running the full test suite before syncing...\n");
await run("npm", ["test"]);

if (!publicOnly) {
  process.stdout.write("Exporting the private local profile...\n");
  await commitBackup("private");
}
if (!privateOnly) {
  process.stdout.write("Exporting the public local profile...\n");
  await commitBackup("public");
}

let publicTemp;
let privateTemp;
try {
  if (publicUrl) {
    publicTemp = await mkdtemp(path.join(os.tmpdir(), "research-os-public-"));
    await git(["clone", "--quiet", publicUrl, publicTemp]);
    await resetCloneWorktree(publicTemp);
    await preparePublicDirectory(publicTemp);
    await commitAndPushSnapshot(publicTemp, "Sync public Research OS snapshot", config.publicBranch, "public");
  }
  if (privateUrl) {
    privateTemp = await mkdtemp(path.join(os.tmpdir(), "research-os-private-"));
    await git(["clone", "--quiet", privateUrl, privateTemp]);
    await resetCloneWorktree(privateTemp);
    await copyPrivateSnapshot(privateTemp);
    await commitAndPushSnapshot(privateTemp, "Sync private Research OS snapshot", config.publicBranch, "private");
  }
} finally {
  if (publicTemp) await rm(publicTemp, { recursive: true, force: true });
  if (privateTemp) await rm(privateTemp, { recursive: true, force: true });
}
