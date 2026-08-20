import assert from "node:assert/strict";
import { access, mkdtemp, mkdir, open, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { buildHistoryKey, createBuildHistoryStore } from "../lib/build-history.mjs";

const input = {
  projectId: "default-android",
  appTarget: "student",
  platform: "android",
  projectTarget: ":student",
  environment: "test",
  gitBranch: "main",
};

async function fixture(options = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), "build-history-"));
  const filePath = path.join(directory, "history.json");
  return { directory, filePath, store: createBuildHistoryStore(filePath, options) };
}

test("buildHistoryKey isolates application targets", () => {
  assert.equal(buildHistoryKey("default-android", "student"), "default-android:student");
  assert.equal(buildHistoryKey("default-android", "teacher"), "default-android:teacher");
});

test("missing history file reads as an empty versioned document", async () => {
  const { store } = await fixture();
  assert.deepEqual(await store.read(), { version: 1, records: {} });
});

test("start persists and returns a running record with deterministic time", async () => {
  const { store, filePath } = await fixture({ now: () => new Date("2026-08-20T10:00:00.000Z") });
  const record = await store.start(input);
  assert.deepEqual(record, { ...input, status: "running", startedAt: "2026-08-20T10:00:00.000Z" });
  assert.deepEqual(JSON.parse(await readFile(filePath, "utf8")), {
    version: 1,
    records: { "default-android:student": record },
  });
});

test("start rejects environments outside test and production", async () => {
  const { store } = await fixture();
  await assert.rejects(store.start({ ...input, environment: "prodution" }), /record/i);
  await assert.rejects(store.start({ ...input, environment: "" }), /record/i);
});

test("finish records success, preserves start, and computes elapsed duration", async () => {
  const times = [new Date("2026-08-20T10:00:00.000Z"), new Date("2026-08-20T10:08:30.000Z")];
  const { store } = await fixture({ now: () => times.shift() });
  await store.start(input);
  const record = await store.finish("default-android:student", { status: "success" });
  assert.equal(record.status, "success");
  assert.equal(record.startedAt, "2026-08-20T10:00:00.000Z");
  assert.equal(record.finishedAt, "2026-08-20T10:08:30.000Z");
  assert.equal(record.durationMs, 510000);
});

test("finish records failure and clamps a backwards clock to zero duration", async () => {
  const times = [new Date("2026-08-20T10:00:01.000Z"), new Date("2026-08-20T10:00:00.000Z")];
  const { store } = await fixture({ now: () => times.shift() });
  await store.start(input);
  const record = await store.finish("default-android:student", { status: "failed" });
  assert.equal(record.status, "failed");
  assert.equal(record.durationMs, 0);
});

test("finish accepts only terminal statuses and requires an existing record", async () => {
  const { store } = await fixture();
  await assert.rejects(store.finish("missing:student", { status: "success" }), /record/i);
  await store.start(input);
  await assert.rejects(store.finish("default-android:student", { status: "running" }), /status/i);
});

test("separate application targets survive writes and a store restart", async () => {
  const { filePath, store } = await fixture({ now: () => new Date("2026-08-20T10:00:00.000Z") });
  await store.start(input);
  await store.start({ ...input, appTarget: "teacher", projectTarget: ":teacher" });
  const restarted = createBuildHistoryStore(filePath);
  assert.deepEqual(Object.keys((await restarted.read()).records).sort(), [
    "default-android:student",
    "default-android:teacher",
  ]);
});

test("corrupt JSON and invalid document shape warn and safely become empty", async () => {
  for (const contents of ["{broken", JSON.stringify({ version: 2, records: {} }), JSON.stringify({ version: 1, records: [] })]) {
    const warnings = [];
    const { filePath, store } = await fixture({ warn: (message) => warnings.push(message) });
    await writeFile(filePath, contents);
    assert.deepEqual(await store.read(), { version: 1, records: {} });
    assert.equal(warnings.length, 1);
  }
});

test("invalid records are filtered while valid records remain", async () => {
  const warnings = [];
  const { filePath, store } = await fixture({ warn: (message) => warnings.push(message) });
  const valid = { ...input, status: "success", startedAt: "2026-08-20T10:00:00.000Z", finishedAt: "2026-08-20T10:00:01.000Z", durationMs: 1000 };
  const invalidStatus = { ...valid, appTarget: "teacher", status: "cancelled" };
  const invalidTime = { ...valid, appTarget: "admin", startedAt: "not-a-date" };
  const invalidEnvironment = { ...valid, appTarget: "ops", environment: "prodution" };
  await writeFile(filePath, JSON.stringify({ version: 1, records: { good: valid, status: invalidStatus, time: invalidTime, environment: invalidEnvironment, primitive: 4 } }));
  assert.deepEqual(await store.read(), { version: 1, records: { good: valid } });
  assert.equal(warnings.length, 4);
});

test("atomic writes replace the destination while an open observer retains the complete old file", async () => {
  const { directory, filePath, store } = await fixture();
  const oldContents = `${JSON.stringify({ version: 1, records: {} })}\n`;
  await writeFile(filePath, oldContents);
  const observer = await open(filePath, "r");
  try {
    await store.start(input);
    assert.equal(await observer.readFile("utf8"), oldContents);
    assert.equal(JSON.parse(await readFile(filePath, "utf8")).records["default-android:student"].status, "running");
    assert.equal((await stat(filePath)).mode & 0o777, 0o600);
    assert.deepEqual(await readdir(directory), ["history.json"]);
  } finally {
    await observer.close();
  }
});

test("a failed atomic rename cleans up only its own temporary file", async () => {
  const { directory } = await fixture();
  const destination = path.join(directory, "destination");
  await mkdir(destination);
  await writeFile(path.join(directory, "keep.tmp"), "keep");
  const store = createBuildHistoryStore(destination, { warn: () => {} });
  await assert.rejects(store.start(input));
  assert.deepEqual((await readdir(directory)).sort(), ["destination", "keep.tmp"]);
  await access(path.join(directory, "keep.tmp"));
});

test("recoverInterrupted fails all running records at one injected instant", async () => {
  const { filePath } = await fixture();
  await writeFile(filePath, JSON.stringify({ version: 1, records: {
    first: { ...input, status: "running", startedAt: "2026-08-20T10:00:00.000Z" },
    second: { ...input, appTarget: "teacher", status: "running", startedAt: "2026-08-20T10:00:01.000Z" },
    done: { ...input, appTarget: "admin", status: "success", startedAt: "2026-08-20T09:00:00.000Z", finishedAt: "2026-08-20T09:01:00.000Z", durationMs: 60000 },
  } }));
  const store = createBuildHistoryStore(filePath, { now: () => new Date("2026-08-20T10:00:05.000Z") });
  const document = await store.recoverInterrupted();
  assert.deepEqual(document.records.first, { ...input, status: "failed", startedAt: "2026-08-20T10:00:00.000Z", finishedAt: "2026-08-20T10:00:05.000Z", durationMs: 5000 });
  assert.equal(document.records.second.durationMs, 4000);
  assert.equal(document.records.done.status, "success");
  assert.deepEqual(await createBuildHistoryStore(filePath).read(), document);
});
