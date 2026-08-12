import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");

test("private synchronization publishes a video-free current snapshot", async () => {
  const [sync, ignore] = await Promise.all([read("scripts/sync-github.mjs"), read(".gitignore")]);
  assert.match(sync, /copyPrivateSnapshot/);
  assert.match(sync, /isVideoPath/);
  assert.match(sync, /resetCloneWorktree/);
  assert.match(ignore, /\*\.mp4/);
  assert.match(ignore, /\*\*\/video\//);
});

test("GitHub Pages exports the public demo in read-only mode", async () => {
  const [page, builder, workflow] = await Promise.all([
    read("app/page.tsx"),
    read("scripts/build-pages.mjs"),
    read(".github/workflows/pages.yml"),
  ]);
  assert.match(page, /NEXT_PUBLIC_RESEARCH_OS_READ_ONLY/);
  assert.match(page, /data\/public\/state\/backup\.json/);
  assert.match(builder, /RESEARCH_OS_GITHUB_PAGES/);
  assert.match(builder, /NEXT_PUBLIC_RESEARCH_OS_READ_ONLY/);
  assert.match(workflow, /gintmr\/ResearchOS-Public/);
  assert.match(workflow, /actions\/deploy-pages@v4/);
});

test("the npm lockfile contains Linux Pages build optional dependencies", async () => {
  const lock = JSON.parse(await read("package-lock.json"));
  assert.ok(lock.packages["node_modules/@emnapi/core"]);
  assert.ok(lock.packages["node_modules/@emnapi/runtime"]);
});
