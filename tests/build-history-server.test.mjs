import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import {
  createBuildCoordinator,
  createSerialTaskQueue,
  finishBuildRun,
  runCommand,
} from "../server.mjs";

const source = fs.readFileSync(new URL("../server.mjs", import.meta.url), "utf8");

test("server initializes the build history store at the fixed config path and recovers interrupted builds", () => {
  assert.match(source, /import\s*\{[^}]*buildHistoryKey[^}]*createBuildHistoryStore[^}]*\}\s*from\s*["']\.\/lib\/build-history\.mjs["']/s);
  assert.match(source, /path\.join\(__dirname,\s*["']config["'],\s*["']build-history\.json["']\)/);
  assert.match(source, /createBuildHistoryStore\([^)]*buildHistoryPath[^)]*\)/);
  assert.match(source, /historyQueue\.run\(\(\)\s*=>\s*historyStore\.recoverInterrupted\(\)\)\.catch\([\s\S]*?console\.warn/);
});

test("build coordinator admits one request atomically and releases failed preflight slots", () => {
  let current = null;
  const coordinator = createBuildCoordinator({
    getCurrent: () => current,
    setCurrent: (value) => { current = value; },
  });

  const first = coordinator.reserve({ id: 1 });
  assert.ok(first);
  assert.equal(coordinator.reserve({ id: 2 }), null);
  assert.equal(current, first);

  coordinator.release(first);
  const retry = coordinator.reserve({ id: 3 });
  assert.ok(retry);
  assert.equal(current, retry);
});

test("build completion cleans the matching run before pending history persistence settles", async () => {
  let current = null;
  let resolvePersistence;
  const pendingPersistence = new Promise((resolve) => { resolvePersistence = resolve; });
  const events = [];
  const coordinator = createBuildCoordinator({
    getCurrent: () => current,
    setCurrent: (value) => { current = value; },
  });
  const completed = coordinator.reserve({ id: 1 });

  finishBuildRun({
    coordinator,
    token: completed,
    cleanup: () => events.push("cleanup"),
    persist: () => pendingPersistence,
    onPersistSuccess: () => events.push(`broadcast:${current?.id}`),
    onPersistError: () => events.push("persist-error"),
  });

  assert.equal(current, null);
  assert.deepEqual(events, ["cleanup"]);
  const next = coordinator.reserve({ id: 2 });
  assert.ok(next);
  finishBuildRun({
    coordinator,
    token: completed,
    cleanup: () => events.push("stale-cleanup"),
    persist: async () => {},
    onPersistError: () => {},
  });
  assert.equal(current, next);
  resolvePersistence();
  await pendingPersistence;
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(current, next);
  assert.deepEqual(events, ["cleanup", "broadcast:2"]);
});

test("history revision notification happens only after finish persistence resolves", async () => {
  let current = null;
  let resolvePersistence;
  const pending = new Promise((resolve) => { resolvePersistence = resolve; });
  const notifications = [];
  const coordinator = createBuildCoordinator({
    getCurrent: () => current,
    setCurrent: (value) => { current = value; },
  });
  const run = coordinator.reserve({ id: 1 });

  finishBuildRun({
    coordinator,
    token: run,
    cleanup: () => {},
    persist: () => pending,
    onPersistSuccess: () => notifications.push("broadcast"),
    onPersistError: () => notifications.push("error"),
  });
  assert.deepEqual(notifications, []);
  resolvePersistence();
  await pending;
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(notifications, ["broadcast"]);
});

test("rejected finish does not notify revision and does not poison queued history work", async () => {
  let current = null;
  const queue = createSerialTaskQueue();
  const notifications = [];
  const coordinator = createBuildCoordinator({
    getCurrent: () => current,
    setCurrent: (value) => { current = value; },
  });
  const run = coordinator.reserve({ id: 1 });

  finishBuildRun({
    coordinator,
    token: run,
    cleanup: () => {},
    persist: () => queue.run(async () => { throw new Error("finish failed"); }),
    onPersistSuccess: () => notifications.push("broadcast"),
    onPersistError: () => notifications.push("error"),
  });
  assert.equal(await queue.run(async () => "next"), "next");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(notifications, ["error"]);
});

test("runCommand resolves after its finite timeout when a child never exits", async () => {
  const startedAt = Date.now();
  const result = await runCommand(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { timeoutMs: 40 });
  assert.equal(result.timedOut, true);
  assert.equal(result.code, null);
  assert.ok(Date.now() - startedAt < 1000);
});

test("serial task queue preserves history operation order and continues after rejection", async () => {
  const queue = createSerialTaskQueue();
  const events = [];
  let releaseFirst;
  const firstGate = new Promise((resolve) => { releaseFirst = resolve; });
  const first = queue.run(async () => {
    events.push("recover-start");
    await firstGate;
    events.push("recover-end");
  });
  const rejected = queue.run(async () => {
    events.push("start");
    throw new Error("write failed");
  });
  const last = queue.run(async () => {
    events.push("read");
    return "snapshot";
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(events, ["recover-start"]);
  releaseFirst();
  await first;
  await assert.rejects(rejected, /write failed/);
  assert.equal(await last, "snapshot");
  assert.deepEqual(events, ["recover-start", "recover-end", "start", "read"]);
});

test("runCommand escalates to SIGKILL and resolves only after an ignoring child closes", async () => {
  // Ignore SIGTERM in the shell before entering a builtin-only loop.
  // Registering a handler inside Node races with a short timeout when the
  // test runner is busy, and using an external sleep process can orphan it.
  const result = await runCommand("/bin/sh", [
    "-c",
    "trap '' TERM; while :; do :; done",
  ], { timeoutMs: 80, killGraceMs: 40 });

  assert.equal(result.timedOut, true);
  assert.equal(result.signal, "SIGKILL");
  assert.throws(() => process.kill(result.pid, 0), (error) => error?.code === "ESRCH");
});

test("GET /api/build-history returns records and degrades read failures to a safe response", () => {
  assert.match(source, /async function getBuildHistory\([^)]*\)[\s\S]*?historyStore\.read\(\)[\s\S]*?\{\s*ok:\s*true,\s*records:\s*document\.records\s*\}/);
  assert.match(source, /getBuildHistory[\s\S]*?catch\s*\(error\)[\s\S]*?console\.warn[\s\S]*?sendJson\(res,\s*500,\s*\{\s*ok:\s*false,\s*error:\s*["']读取构建历史失败["'],\s*records:\s*\{\}\s*\}\)/);
  assert.match(source, /req\.method\s*===\s*["']GET["'][\s\S]*?requestUrl\.pathname\s*===\s*["']\/api\/build-history["'][\s\S]*?getBuildHistory\(req,\s*res\)/);
});

test("status snapshots expose history revision and successful finish broadcasts it", () => {
  assert.match(source, /let historyRevision\s*=\s*0/);
  assert.match(source, /function snapshot[\s\S]*?historyRevision,/);
  assert.match(source, /onPersistSuccess:\s*\(\)\s*=>\s*\{[\s\S]*?historyRevision\s*\+=\s*1[\s\S]*?broadcastState\(\)/);
});

test("build history starts before the build process with Android and iOS request mappings", () => {
  assert.match(source, /const appTarget\s*=\s*platform\s*===\s*["']android["']\s*\?\s*androidApp\s*:\s*iosApp/);
  assert.match(source, /const environment\s*=\s*platform\s*===\s*["']android["']\s*\?\s*androidBuildVariant\s*:\s*iosBuildVariant/);
  assert.match(source, /historyStore\.start\(\{[\s\S]*?projectId:\s*project\.id,[\s\S]*?appTarget,[\s\S]*?platform,[\s\S]*?projectTarget:\s*projectTarget\.id,[\s\S]*?environment,[\s\S]*?gitBranch/s);
  assert.ok(source.indexOf("historyStore.start(") < source.indexOf("const child = spawn(spawnSpec.command"));
});

test("branch lookup uses the selected project git root and falls back to unknown", () => {
  assert.match(source, /runCommand\(["']git["'],\s*\[["']branch["'],\s*["']--show-current["']\],\s*\{[\s\S]*?cwd:\s*project\.gitRoot\s*\|\|\s*project\.path,[\s\S]*?timeoutMs:\s*\d+/);
  assert.match(source, /branchResult\.code\s*===\s*0[\s\S]*?branchResult\.stdout\.trim\(\)[\s\S]*?["']\(unknown\)["']/);
});

test("history start and finish failures are logged without replacing build lifecycle cleanup", () => {
  assert.match(source, /historyStore\.start\([\s\S]*?catch\s*\(error\)[\s\S]*?appendLog\(["']error["']/);
  assert.match(source, /child\.on\(["']close["'],\s*\(code,\s*signal\)[\s\S]*?finishBuildRun\(\{[\s\S]*?cleanup:[\s\S]*?stateRevision\s*\+=\s*1[\s\S]*?构建进程已结束[\s\S]*?persist:\s*\(\)\s*=>\s*historyQueue\.run\(\(\)\s*=>\s*historyStore\.finish\(historyKey,\s*\{\s*status:\s*code\s*===\s*0\s*\?\s*["']success["']\s*:\s*["']failed["']/);
  assert.match(source, /onPersistError:\s*\(error\)\s*=>\s*\{[\s\S]*?appendLog\(["']error["']/);
  assert.match(source, /const historyKey\s*=\s*buildHistoryKey\(project\.id,\s*appTarget\)/);
});
