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

if (!push) {
  if (privateOnly) process.stdout.write("Private-only dry run: no public snapshot is needed.\n");
  else {
    const auditRoot = await mkdtemp(path.join(os.tmpdir(), "research-os-public-audit-"));
    try { await preparePublicDirectory(auditRoot); }
    finally { await rm(auditRoot, { recursive: true, force: true }); }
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
try {
  if (publicUrl) {
    publicTemp = await mkdtemp(path.join(os.tmpdir(), "research-os-public-"));
    await git(["clone", "--quiet", publicUrl, publicTemp]);
    for (const entry of await readdir(publicTemp)) {
      if (entry !== ".git") await rm(path.join(publicTemp, entry), { recursive: true, force: true });
    }
    await preparePublicDirectory(publicTemp);
    await git(["add", "-A"], publicTemp);
    if ((await git(["status", "--porcelain"], publicTemp)).stdout.trim()) {
      await git(["-c", "user.name=Research OS Sync", "-c", "user.email=research-os@local", "commit", "-m", "Sync public Research OS snapshot"], publicTemp);
      await git(["push", "origin", `HEAD:${config.publicBranch}`], publicTemp);
      process.stdout.write(`Synced public/${config.publicBranch}.\n`);
    } else process.stdout.write("Public snapshot is unchanged.\n");
  }
  if (privateUrl) {
    await git(["push", privateUrl, `HEAD:${config.publicBranch}`]);
    process.stdout.write(`Synced private/${config.publicBranch}.\n`);
  }
} finally {
  if (publicTemp) await rm(publicTemp, { recursive: true, force: true });
}
