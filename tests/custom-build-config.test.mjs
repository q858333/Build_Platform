import assert from "node:assert/strict";
import { mkdtemp, mkdir, realpath, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  RESERVED_BUILD_ENV_KEYS,
  createBuildEnvironment,
  normalizeBuildScripts,
  parseBuildEnvText,
  publicBuildConfigSummary,
  selectBuildScript,
  validateBuildEnv,
  validateBuildScriptPath,
} from "../lib/custom-build-config.mjs";

test("parseBuildEnvText preserves everything after the first equals and ignores blank lines", () => {
  assert.deepEqual(parseBuildEnvText("\nAPI_HOST=https://a=b\n  \nFLAG=yes"), {
    API_HOST: "https://a=b",
    FLAG: "yes",
  });
});

test("parseBuildEnvText rejects duplicate, invalid, prototype, and reserved keys", () => {
  assert.throws(() => parseBuildEnvText("FLAG"), /KEY=VALUE|等号|格式/);
  assert.throws(() => parseBuildEnvText("FLAG=one\nFLAG=two"), /FLAG.*2|2.*FLAG/);
  assert.throws(() => parseBuildEnvText("lower=value"), /lower|变量名|格式/);
  assert.throws(() => parseBuildEnvText("__proto__=value"), /__proto__|变量名|格式/);
  assert.throws(() => parseBuildEnvText("BUILD_ENV=bad"), /保留|reserved/i);
  assert.throws(() => parseBuildEnvText("ANDROID_MODULE=bad"), /保留|reserved/i);
});

test("the reserved set covers standard, compatibility, and server process keys", () => {
  for (const key of [
    "BUILD_PLATFORM", "BUILD_ENV", "BUILD_PROJECT_ID", "BUILD_PROJECT_NAME",
    "BUILD_PROJECT_DIR", "BUILD_GIT_ROOT", "BUILD_TARGET", "BUILD_APP_TARGET",
    "BUILD_OUTPUT_DIR", "BUILD_MARKETING_VERSION", "BUILD_NUMBER", "PGYER_API_KEY",
    "ANDROID_PROJECT_DIR_OVERRIDE", "ANDROID_MODULE", "ANDROID_APP", "ANDROID_BUILD_VARIANT",
    "IOS_PROJECT_DIR_OVERRIDE", "IOS_SCHEME_OVERRIDE", "IOS_APP", "IOS_BUILD_VARIANT",
    "IOS_RUN_POD_INSTALL", "IOS_MARKETING_VERSION", "IOS_BUILD_NUMBER",
    "PATH", "HOME", "SHELL", "PWD", "NODE_OPTIONS",
  ]) assert.equal(RESERVED_BUILD_ENV_KEYS.has(key), true, key);
});

test("the reserved set is an immutable complete ReadonlySet-like view", () => {
  assert.equal(Object.isFrozen(RESERVED_BUILD_ENV_KEYS), true);
  assert.equal(typeof RESERVED_BUILD_ENV_KEYS.add, "undefined");
  assert.equal(typeof RESERVED_BUILD_ENV_KEYS.delete, "undefined");
  assert.equal(typeof RESERVED_BUILD_ENV_KEYS.clear, "undefined");
  assert.throws(() => RESERVED_BUILD_ENV_KEYS.add("CUSTOM"), /function|add/i);
  assert.equal([...RESERVED_BUILD_ENV_KEYS].length, RESERVED_BUILD_ENV_KEYS.size);
  assert.deepEqual([...RESERVED_BUILD_ENV_KEYS.keys()], [...RESERVED_BUILD_ENV_KEYS.values()]);
  assert.deepEqual(
    [...RESERVED_BUILD_ENV_KEYS.entries()].map(([key, value]) => key === value),
    Array(RESERVED_BUILD_ENV_KEYS.size).fill(true),
  );
  const visited = [];
  RESERVED_BUILD_ENV_KEYS.forEach((value, key, view) => visited.push([value, key, view]));
  assert.equal(visited.length, RESERVED_BUILD_ENV_KEYS.size);
  assert.equal(visited.every(([value, key, view]) => value === key && view === RESERVED_BUILD_ENV_KEYS), true);
  assert.throws(() => parseBuildEnvText("PATH=/attacker/bin"), /保留|reserved/i);
  assert.throws(() => validateBuildEnv({ PATH: "/attacker/bin" }), /保留|reserved/i);
});

test("validateBuildEnv accepts only plain string maps and returns an independent safe copy", () => {
  const source = { API_HOST: "https://example.test", EMPTY: "" };
  const result = validateBuildEnv(source);
  assert.deepEqual(result, source);
  assert.notEqual(result, source);
  source.API_HOST = "changed";
  assert.equal(result.API_HOST, "https://example.test");
  assert.throws(() => validateBuildEnv([]), /对象|object/i);
  assert.throws(() => validateBuildEnv({ FLAG: 1 }), /字符串|string/i);
  assert.throws(() => validateBuildEnv({ BUILD_ENV: "test" }), /保留|reserved/i);
  assert.throws(() => validateBuildEnv(Object.create({ INHERITED: "bad" })), /对象|prototype/i);
  const dangerous = Object.create(null);
  dangerous.constructor = "bad";
  assert.throws(() => validateBuildEnv(dangerous), /constructor|危险|变量名/);
});

test("normalizeBuildScripts supplies all keys and rejects non-string fields", () => {
  assert.deepEqual(normalizeBuildScripts({ default: " /a/build.sh ", production: "/a/release.sh" }), {
    default: "/a/build.sh", test: "", production: "/a/release.sh",
  });
  assert.deepEqual(normalizeBuildScripts(), { default: "", test: "", production: "" });
  assert.throws(() => normalizeBuildScripts({ default: 12 }), /字符串|string/i);
});

test("selectBuildScript uses environment override, default, then fallback", () => {
  const scripts = { default: "/a/default.sh", test: "/a/test.sh", production: "" };
  assert.deepEqual(selectBuildScript({ scripts, environment: "test", fallbackScript: "/system.sh" }), {
    scriptPath: "/a/test.sh", custom: true,
  });
  assert.deepEqual(selectBuildScript({ scripts, environment: "production", fallbackScript: "/system.sh" }), {
    scriptPath: "/a/default.sh", custom: true,
  });
  assert.deepEqual(selectBuildScript({ scripts: {}, environment: "production", fallbackScript: "/system.sh" }), {
    scriptPath: "/system.sh", custom: false,
  });
  assert.throws(() => selectBuildScript({ scripts, environment: "staging", fallbackScript: "/system.sh" }), /test|production/);
});

test("validateBuildScriptPath enforces absolute in-root regular .sh files after realpath", async (t) => {
  const base = await mkdtemp(path.join(os.tmpdir(), "custom-build-config-"));
  t.after(() => import("node:fs/promises").then(({ rm }) => rm(base, { recursive: true, force: true })));
  const root = path.join(base, "allowed");
  const prefixRoot = path.join(base, "allowed-other");
  await mkdir(root);
  await mkdir(prefixRoot);
  const valid = path.join(root, "build.sh");
  const wrongExtension = path.join(root, "build.txt");
  const outside = path.join(prefixRoot, "outside.sh");
  const directory = path.join(root, "folder.sh");
  await writeFile(valid, "#!/bin/bash\n");
  await writeFile(wrongExtension, "text");
  await writeFile(outside, "#!/bin/bash\n");
  await mkdir(directory);
  const escape = path.join(root, "escape.sh");
  await symlink(outside, escape);

  assert.equal(validateBuildScriptPath(valid, [root]), await realpath(valid));
  assert.throws(() => validateBuildScriptPath("build.sh", [root]), /绝对|absolute/i);
  assert.throws(() => validateBuildScriptPath(outside, [root]), /范围|root|目录/i);
  assert.throws(() => validateBuildScriptPath(escape, [root]), /范围|root|目录/i);
  assert.throws(() => validateBuildScriptPath(wrongExtension, [root]), /\.sh/);
  assert.throws(() => validateBuildScriptPath(directory, [root]), /普通文件|regular|文件/i);
  assert.throws(() => validateBuildScriptPath(path.join(root, "missing.sh"), [root]), /不存在|exist/i);
});

test("createBuildEnvironment maps Android values and system values override custom ones", () => {
  const env = createBuildEnvironment({
    customEnv: { API_HOST: "https://example.test" },
    platform: "android", environment: "test",
    project: { id: "p1", name: "Demo", path: "/repo/android", gitRoot: "/repo", runPodInstall: true },
    projectTarget: "app", appTarget: "student", outputDir: "/out",
    marketingVersion: "9.9", buildNumber: "42", pgyerApiKey: "private",
  });
  assert.equal(env.API_HOST, "https://example.test");
  assert.equal(env.BUILD_ENV, "test");
  assert.equal(env.BUILD_PROJECT_ID, "p1");
  assert.equal(env.BUILD_GIT_ROOT, "/repo");
  assert.equal(env.ANDROID_PROJECT_DIR_OVERRIDE, "/repo/android");
  assert.equal(env.ANDROID_MODULE, "app");
  assert.equal(env.ANDROID_APP, "student");
  assert.equal(env.ANDROID_BUILD_VARIANT, "test");
  assert.equal(env.IOS_PROJECT_DIR_OVERRIDE, "");
  assert.equal(env.IOS_SCHEME_OVERRIDE, "");
  assert.equal(env.IOS_RUN_POD_INSTALL, "");
  assert.equal(env.BUILD_MARKETING_VERSION, "");
  assert.equal(env.BUILD_NUMBER, "");
  assert.equal(env.PGYER_API_KEY, "private");
});

test("createBuildEnvironment validates customEnv as a plain string map", () => {
  const context = {
    customEnv: {}, platform: "android", environment: "test",
    project: { id: "p1", name: "Demo", path: "/repo/android", gitRoot: "/repo", runPodInstall: false },
    projectTarget: "app", appTarget: "student", outputDir: "/out",
    marketingVersion: "", buildNumber: "", pgyerApiKey: "",
  };
  for (const value of [7, false, null]) {
    assert.throws(() => createBuildEnvironment({ ...context, customEnv: { CUSTOM: value } }), /字符串|string/i);
  }
  assert.throws(
    () => createBuildEnvironment({ ...context, customEnv: Object.create({ INHERITED: "bad" }) }),
    /对象|prototype/i,
  );
  assert.throws(
    () => createBuildEnvironment({ ...context, customEnv: { BUILD_ENV: "evil" } }),
    /保留|reserved/i,
  );
  assert.deepEqual(createBuildEnvironment({ ...context, customEnv: { COUNT: "7", FLAG: "false" } }).COUNT, "7");
});

test("createBuildEnvironment maps iOS standard and compatibility values", () => {
  const env = createBuildEnvironment({
    customEnv: {}, platform: "ios", environment: "production",
    project: { id: "p2", name: "iOS", path: "/repo/ios", gitRoot: "", runPodInstall: true },
    projectTarget: "AppStore", appTarget: "teacher", outputDir: "/out/ios",
    marketingVersion: "2.1", buildNumber: "101", pgyerApiKey: "",
  });
  assert.equal(env.BUILD_GIT_ROOT, "/repo/ios");
  assert.equal(env.BUILD_TARGET, "AppStore");
  assert.equal(env.BUILD_MARKETING_VERSION, "2.1");
  assert.equal(env.BUILD_NUMBER, "101");
  assert.equal(env.IOS_PROJECT_DIR_OVERRIDE, "/repo/ios");
  assert.equal(env.IOS_SCHEME_OVERRIDE, "AppStore");
  assert.equal(env.IOS_APP, "teacher");
  assert.equal(env.IOS_BUILD_VARIANT, "production");
  assert.equal(env.IOS_RUN_POD_INSTALL, "true");
  assert.equal(env.IOS_MARKETING_VERSION, "2.1");
  assert.equal(env.IOS_BUILD_NUMBER, "101");
  assert.equal(env.ANDROID_MODULE, "");
});

test("publicBuildConfigSummary exposes sorted names and never secret values", () => {
  const summary = publicBuildConfigSummary({
    buildScripts: { default: "/a/default.sh", test: "", production: "/a/release.sh" },
    buildEnv: { Z_FLAG: "visible-but-private", API_TOKEN: "secret" },
  });
  assert.deepEqual(summary, {
    configured: true,
    overrides: ["default", "production"],
    customEnvKeys: ["API_TOKEN", "Z_FLAG"],
  });
  assert.doesNotMatch(JSON.stringify(summary), /secret|visible-but-private/);
  assert.deepEqual(publicBuildConfigSummary({}), { configured: false, overrides: [], customEnvKeys: [] });
});
