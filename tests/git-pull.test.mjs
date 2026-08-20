import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const gitPull = await import("../lib/git-pull.mjs").catch(() => ({}));
const server = await readFile(new URL("../server.mjs", import.meta.url), "utf8");
const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");

test("拒绝在有未提交改动时执行 pull rebase", () => {
  assert.equal(typeof gitPull.validateGitPullState, "function", "缺少 validateGitPullState");
  assert.throws(
    () => gitPull.validateGitPullState({ dirty: true, branch: "main", upstream: "origin/main" }),
    /未提交改动/,
  );
});

test("拒绝 detached HEAD 和无上游分支", () => {
  assert.equal(typeof gitPull.validateGitPullState, "function", "缺少 validateGitPullState");
  assert.throws(() => gitPull.validateGitPullState({ dirty: false, branch: "", upstream: "origin/main" }), /当前分支/);
  assert.throws(() => gitPull.validateGitPullState({ dirty: false, branch: "main", upstream: "" }), /上游分支/);
});

test("干净且有关联上游时允许 pull rebase", () => {
  assert.equal(typeof gitPull.validateGitPullState, "function", "缺少 validateGitPullState");
  assert.doesNotThrow(() => gitPull.validateGitPullState({ dirty: false, branch: "main", upstream: "origin/main" }));
});

test("服务端提供 pull rebase 接口", () => {
  assert.match(server, /POST[\s\S]*\/api\/git\/pull/);
  assert.match(server, /\["pull", "--rebase"\]/);
  assert.match(server, /\["rebase", "--abort"\]/, "pull 冲突时应恢复工作区");
});

test("刷新按钮先 pull 成功后再刷新快照", () => {
  assert.match(app, /async function pullGitAndRefresh/);
  assert.match(app, /fetch\("\/api\/git\/pull"[\s\S]*await loadGitStatus\(\)/);
  assert.match(app, /refreshGitButton\.addEventListener\("click", pullGitAndRefresh\)/);
});
