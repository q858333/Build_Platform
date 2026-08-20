import assert from "node:assert/strict";
import { chmod, mkdtemp, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  createBuildSpawnSpec,
  createBuildCoordinator,
  createSensitiveOutputBoundary,
  createStreamingRedactor,
  finishBuildRun,
  getBuildScriptExamples,
  listScriptFiles,
  prepareSavedBuildConfig,
  resolveBuildExecution,
  serializeProjectForClient,
  wireBuildChild,
} from "../server.mjs";

test("build script examples are served from the canonical repository files", () => {
  const examples = getBuildScriptExamples();
  assert.match(examples.android, /^#!\/usr\/bin\/env bash/m);
  assert.match(examples.android, /BUILD_TARGET/);
  assert.match(examples.ios, /^#!\/usr\/bin\/env bash/m);
  assert.match(examples.ios, /xcodebuild/);
  assert.equal(Object.keys(examples).sort().join(","), "android,ios");
});

test("saved build config requires a default and validates every non-empty override", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "custom-build-save-"));
  const defaultScript = path.join(root, "default.sh");
  const testScript = path.join(root, "test.sh");
  await Promise.all([writeFile(defaultScript, "exit 0\n"), writeFile(testScript, "exit 0\n")]);
  try {
    const canonicalDefault = await realpath(defaultScript);
    const canonicalTest = await realpath(testScript);
    assert.throws(() => prepareSavedBuildConfig({ buildScripts: {}, buildEnvText: "" }, [root]), /默认|default/i);
    assert.throws(() => prepareSavedBuildConfig({
      buildScripts: { default: defaultScript, production: path.join(root, "missing.sh") },
      buildEnvText: "",
    }, [root]), /不存在|missing/);
    assert.deepEqual(prepareSavedBuildConfig({
      buildScripts: { default: ` ${defaultScript} `, test: testScript },
      buildEnvText: "API_HOST=https://example.test/a=b\nFLAG=enabled",
    }, [root]), {
      buildScripts: { default: canonicalDefault, test: canonicalTest, production: "" },
      buildEnv: { API_HOST: "https://example.test/a=b", FLAG: "enabled" },
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("project client serialization exposes a summary without secrets or raw script paths", () => {
  const client = serializeProjectForClient({
    id: "p1", name: "Demo", path: "/projects/demo", platform: "android",
    buildScripts: { default: "/secret/default.sh", test: "", production: "/secret/release.sh" },
    buildEnv: { API_TOKEN: "top-secret", API_HOST: "https://internal" },
  });
  assert.deepEqual(client.buildConfigSummary, {
    configured: true,
    overrides: ["default", "production"],
    customEnvKeys: ["API_HOST", "API_TOKEN"],
  });
  const json = JSON.stringify(client);
  assert.doesNotMatch(json, /top-secret|https:\/\/internal|\/secret\/|buildScripts|buildEnv"/);
});

test("script file listing navigates directories, returns only ordinary .sh files, and sorts names", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "custom-build-files-"));
  const current = path.join(root, "current");
  await mkdir(path.join(current, "z-dir"), { recursive: true });
  await mkdir(path.join(current, "a-dir"));
  await writeFile(path.join(current, "z.sh"), "");
  await writeFile(path.join(current, "a.sh"), "");
  await writeFile(path.join(current, "ignore.txt"), "");
  await mkdir(path.join(current, "fake.sh"));
  try {
    const canonicalRoot = await realpath(root);
    const canonicalCurrent = await realpath(current);
    assert.deepEqual(listScriptFiles({ requestedPath: current, extension: ".sh", browseRoots: [root] }), {
      ok: true,
      path: canonicalCurrent,
      parent: canonicalRoot,
      directories: [
        { name: "a-dir", path: path.join(canonicalCurrent, "a-dir") },
        { name: "fake.sh", path: path.join(canonicalCurrent, "fake.sh") },
        { name: "z-dir", path: path.join(canonicalCurrent, "z-dir") },
      ],
      files: [
        { name: "a.sh", path: path.join(canonicalCurrent, "a.sh") },
        { name: "z.sh", path: path.join(canonicalCurrent, "z.sh") },
      ],
    });
    assert.throws(() => listScriptFiles({ requestedPath: current, extension: ".js", browseRoots: [root] }), /\.sh/);
    assert.throws(() => listScriptFiles({ requestedPath: os.tmpdir(), extension: ".sh", browseRoots: [root] }), /允许|范围/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("build execution selects environment override, default, then legacy platform fallback", () => {
  assert.deepEqual(resolveBuildExecution({
    project: { buildScripts: { default: "/custom/default.sh", test: "/custom/test.sh" } },
    environment: "test", fallbackScript: "/system/build.sh",
  }), { scriptPath: "/custom/test.sh", custom: true });
  assert.deepEqual(resolveBuildExecution({
    project: { buildScripts: { default: "/custom/default.sh" } },
    environment: "production", fallbackScript: "/system/build.sh",
  }), { scriptPath: "/custom/default.sh", custom: true });
  assert.deepEqual(resolveBuildExecution({
    project: {}, environment: "test", fallbackScript: "/system/build.sh",
  }), { scriptPath: "/system/build.sh", custom: false });
});

test("custom spawn uses bash argument array, project cwd, and system environment values win", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "custom-build-spawn-"));
  const scriptPath = path.join(root, "build.sh");
  await writeFile(scriptPath, "exit 0\n");
  try {
    const spec = createBuildSpawnSpec({
      execution: { scriptPath, custom: true }, browseRoots: [root],
      project: { id: "p1", name: "Demo", path: root, gitRoot: root },
      platform: "android", environment: "test", projectTarget: "app", appTarget: "student",
      outputDir: "/outputs", marketingVersion: "", buildNumber: "", pgyerApiKey: "private-key",
      customEnv: { API_HOST: "custom", FLAG: "yes" },
      processEnv: { API_HOST: "process", BUILD_ENV: "wrong", PATH: "/bin" },
      stdio: ["ignore", "pipe", "pipe"], systemCwd: "/server",
    });
    const canonicalScript = await realpath(scriptPath);
    assert.equal(spec.command, "/bin/bash");
    assert.deepEqual(spec.args, [canonicalScript]);
    assert.equal(spec.options.cwd, root);
    assert.equal(spec.options.env.API_HOST, "custom");
    assert.equal(spec.options.env.BUILD_ENV, "test");
    assert.equal(spec.options.env.BUILD_PROJECT_ID, "p1");
    assert.equal(spec.options.env.PGYER_API_KEY, "private-key");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("system spawn preserves the existing direct invocation and server cwd", () => {
  const spec = createBuildSpawnSpec({
    execution: { scriptPath: "/system/build.sh", custom: false }, browseRoots: [],
    project: { id: "legacy", name: "Legacy", path: "/project", gitRoot: "/project" },
    platform: "ios", environment: "production", projectTarget: "Release", appTarget: "teacher",
    outputDir: "/outputs", customEnv: {}, processEnv: {}, stdio: ["ignore", "pipe", "pipe"], systemCwd: "/server",
  });
  assert.equal(spec.command, "/system/build.sh");
  assert.deepEqual(spec.args, []);
  assert.equal(spec.options.cwd, "/server");
});

test("a custom path deleted after selection is rejected before spawning", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "custom-build-runtime-"));
  const scriptPath = path.join(root, "build.sh");
  await writeFile(scriptPath, "exit 0\n");
  const execution = resolveBuildExecution({
    project: { buildScripts: { default: scriptPath } }, environment: "test", fallbackScript: "/system/build.sh",
  });
  await rm(scriptPath);
  try {
    assert.throws(() => createBuildSpawnSpec({
      execution, browseRoots: [root], project: { path: root }, platform: "android", environment: "test",
      projectTarget: "app", appTarget: "student", outputDir: root, customEnv: {}, processEnv: {}, systemCwd: root,
    }), /不存在/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("streaming redactor withholds unsafe tails and redacts split, overlapping, regex, and Unicode secrets", () => {
  const values = ["top-secret", "secret", "a+b*[x]", "密钥🔐", ""];
  const published = [];
  const redactor = createStreamingRedactor(values, (text) => {
    for (const secret of values.filter(Boolean)) assert.equal(text.includes(secret), false);
    published.push(text);
  });
  for (const chunk of ["before top-", "secret / a+b*", "[x] / 密", "钥🔐 after"]) redactor.write(chunk);
  redactor.flush();
  assert.equal(published.join(""), "before [REDACTED] / [REDACTED] / [REDACTED] after");
});

test("real child split stdout and stderr never publish custom or Pgyer secret values", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "custom-build-redact-"));
  const script = path.join(root, "split.sh");
  const customSecret = "custom-a+b*[x]";
  const pgyerSecret = "蒲公英🔐key";
  await writeFile(script, [
    "printf 'custom-a+'", "sleep 0.02", "printf 'b*[x] PGYER_DOWNLOAD_URL=https://example.invalid/custom-a+b*[x]\\n'",
    "printf '蒲公' >&2", "sleep 0.02", "printf '英🔐key\\n' >&2", "exit 0",
  ].join("\n"));
  const published = [];
  try {
    const child = spawn("/bin/bash", [script], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    await new Promise((resolve, reject) => wireBuildChild({
      child,
      secretValues: [customSecret, pgyerSecret],
      onStdout: (text) => published.push({ type: "stdout", text }),
      onStderr: (text) => published.push({ type: "stderr", text }),
      onError: reject,
      onClose: resolve,
    }));
    assert.ok(published.length > 0);
    for (const item of published) {
      assert.equal(item.text.includes(customSecret), false);
      assert.equal(item.text.includes(pgyerSecret), false);
    }
    const combined = published.map((item) => item.text).join("");
    assert.match(combined, /\[REDACTED\]/);
    assert.doesNotMatch(combined, /example\.invalid\/custom-a\+b\*\[x\]/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("runtime-deleted custom script releases the real reserved slot for another build", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "custom-build-release-"));
  const scriptPath = path.join(root, "build.sh");
  await writeFile(scriptPath, "exit 0\n");
  let current = null;
  const coordinator = createBuildCoordinator({ getCurrent: () => current, setCurrent: (value) => { current = value; } });
  const run = coordinator.reserve({ id: 1 });
  const execution = resolveBuildExecution({
    project: { buildScripts: { default: scriptPath } }, environment: "test", fallbackScript: "/system/build.sh",
  });
  await rm(scriptPath);
  try {
    try {
      assert.throws(() => createBuildSpawnSpec({
        execution, browseRoots: [root], project: { path: root }, platform: "android", environment: "test",
        projectTarget: "app", appTarget: "student", outputDir: root, customEnv: {}, processEnv: {}, systemCwd: root,
      }), /不存在/);
    } finally {
      coordinator.release(run);
    }
    assert.deepEqual(coordinator.reserve({ id: 2 }), { id: 2 });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("real custom child nonzero completes through production coordinator/history path as failed", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "custom-build-failed-"));
  const scriptPath = path.join(root, "fail.sh");
  await writeFile(scriptPath, "printf failure-output\\n\nexit 7\n");
  let current = null;
  const completed = [];
  const coordinator = createBuildCoordinator({ getCurrent: () => current, setCurrent: (value) => { current = value; } });
  const run = coordinator.reserve({ id: 1 });
  try {
    const spec = createBuildSpawnSpec({
      execution: { scriptPath, custom: true }, browseRoots: [root], project: { id: "p", name: "P", path: root },
      platform: "android", environment: "test", projectTarget: "app", appTarget: "student", outputDir: root,
      customEnv: {}, processEnv: {}, systemCwd: root,
    });
    const child = spawn(spec.command, spec.args, spec.options);
    await new Promise((resolve, reject) => wireBuildChild({
      child, secretValues: [], onStdout: () => {}, onStderr: () => {}, onError: reject,
      onClose: (code) => {
        finishBuildRun({
          coordinator, token: run, cleanup: () => {},
          persist: async () => completed.push(code === 0 ? "success" : "failed"),
          onPersistSuccess: resolve, onPersistError: reject,
        });
      },
    }));
    assert.equal(current, null);
    assert.deepEqual(completed, ["failed"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("real legacy system spawn keeps direct command, empty args, and server cwd", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "custom-build-system-"));
  const scriptPath = path.join(root, "system.sh");
  await writeFile(scriptPath, "#!/bin/bash\npwd\n");
  await chmod(scriptPath, 0o700);
  try {
    const spec = createBuildSpawnSpec({
      execution: { scriptPath, custom: false }, browseRoots: [], project: { id: "p", name: "P", path: "/project" },
      platform: "android", environment: "test", projectTarget: "app", appTarget: "student", outputDir: root,
      customEnv: {}, processEnv: {}, systemCwd: root,
    });
    assert.equal(spec.command, scriptPath);
    assert.deepEqual(spec.args, []);
    assert.equal(spec.options.cwd, root);
    const child = spawn(spec.command, spec.args, spec.options);
    let output = "";
    await new Promise((resolve, reject) => wireBuildChild({
      child, secretValues: [], onStdout: (text) => { output += text; }, onStderr: () => {}, onError: reject, onClose: resolve,
    }));
    assert.equal(output.trim(), await realpath(root));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("unified output boundary redacts logs, SSE/status display strings, and replaces active secret sets", () => {
  const boundary = createSensitiveOutputBoundary();
  const scriptSecret = "/secret/build.sh";
  const projectSecret = "/workspace/private";
  const nameSecret = "Private Demo";
  const oldToken = boundary.replace([scriptSecret, projectSecret, nameSecret, "TOKEN-42", ""]);

  const savedLog = boundary.redact(`工程 ${nameSecret} (${projectSecret}); command=${scriptSecret}; error TOKEN-42 failed`);
  assert.equal(savedLog.includes(scriptSecret), false);
  assert.equal(savedLog.includes(projectSecret), false);
  assert.equal(savedLog.includes(nameSecret), false);
  assert.equal(savedLog.includes("TOKEN-42"), false);

  const payload = boundary.sanitize({
    running: true,
    projectId: "TOKEN-42",
    projectTarget: "TOKEN-42",
    appTarget: "TOKEN-42",
    command: scriptSecret,
    pgyer: { downloadUrl: `https://download.invalid/?token=TOKEN-42`, qrCodeUrl: projectSecret },
    logs: [{ type: "error", text: `spawn ${scriptSecret}: TOKEN-42` }],
    targets: { android: { label: nameSecret, command: scriptSecret } },
  });
  const json = JSON.stringify(payload);
  assert.doesNotMatch(json, /\/secret\/build\.sh|\/workspace\/private|Private Demo/);
  assert.match(json, /"projectId":"TOKEN-42"/);
  assert.match(json, /"projectTarget":"TOKEN-42"/);
  assert.match(json, /"appTarget":"TOKEN-42"/);
  assert.equal((json.match(/TOKEN-42/g) || []).length, 3);

  boundary.replace(["NEW-SECRET", "RED"]);
  boundary.clear(oldToken);
  assert.equal(savedLog.includes("TOKEN-42"), false, "already-redacted logs cannot reveal old values");
  assert.equal(boundary.redact("TOKEN-42 NEW-SECRET"), "TOKEN-42 [REDACTED]");
  assert.equal(boundary.redact("[REDACTED] RED"), "[REDACTED] [REDACTED]");
});
