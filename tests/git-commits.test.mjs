import assert from "node:assert/strict";
import test from "node:test";

const gitCommits = await import("../lib/git-commits.mjs").catch(() => ({}));

test("解析三条最近提交", () => {
  assert.equal(typeof gitCommits.parseRecentCommits, "function", "缺少 parseRecentCommits");
  const output = [
    "a1b2c3d\x1ffix: handle a | b <case>\x1f张三\x1f2026-08-10T10:00:00+08:00",
    "d4e5f6a\x1ffeat: add build page\x1f李四\x1f2026-08-09T09:00:00+08:00",
    "f7g8h9i\x1fchore: update config\x1f王五\x1f2026-08-08T08:00:00+08:00",
  ].join("\x1e\n") + "\x1e\n";

  assert.deepEqual(gitCommits.parseRecentCommits(output), [
    { hash: "a1b2c3d", subject: "fix: handle a | b <case>", author: "张三", date: "2026-08-10T10:00:00+08:00" },
    { hash: "d4e5f6a", subject: "feat: add build page", author: "李四", date: "2026-08-09T09:00:00+08:00" },
    { hash: "f7g8h9i", subject: "chore: update config", author: "王五", date: "2026-08-08T08:00:00+08:00" },
  ]);
});

test("空日志返回空数组", () => {
  assert.equal(typeof gitCommits.parseRecentCommits, "function", "缺少 parseRecentCommits");
  assert.deepEqual(gitCommits.parseRecentCommits("\n"), []);
});
