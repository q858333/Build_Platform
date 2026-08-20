import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseRecentCommits } from "./lib/git-commits.mjs";
import { validateGitPullState } from "./lib/git-pull.mjs";
import { mapIosSchemeVariants } from "./lib/ios-scheme-mapping.mjs";
import { buildHistoryKey, createBuildHistoryStore } from "./lib/build-history.mjs";
import {
  createBuildEnvironment,
  normalizeBuildScripts,
  parseBuildEnvText,
  publicBuildConfigSummary,
  selectBuildScript,
  validateBuildScriptPath,
} from "./lib/custom-build-config.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const examplesDir = path.join(__dirname, "examples");
const configPath = path.join(__dirname, "config", "build.env");
const secretsPath = path.join(__dirname, "config", "secrets.env");
const projectsPath = path.join(__dirname, "config", "projects.json");
const buildHistoryPath = path.join(__dirname, "config", "build-history.json");
const historyStore = createBuildHistoryStore(buildHistoryPath);
const historyQueue = createSerialTaskQueue();

function readBuildConfig(file) {
  const config = {};
  const content = fs.readFileSync(file, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    config[match[1]] = value;
  }
  return config;
}

const buildConfig = {
  ...readBuildConfig(configPath),
  ...readBuildConfig(secretsPath),
};
const requiredConfigKeys = [
  "ANDROID_PROJECT_DIR",
  "IOS_STUDENT_PROJECT_DIR",
  "IOS_TEACHER_PROJECT_DIR",
  "IOS_EXPORT_METHOD",
];
for (const key of requiredConfigKeys) {
  if (!buildConfig[key]) {
    throw new Error(`Missing required build config: ${key} (${configPath})`);
  }
}

const browseRoots = String(buildConfig.PROJECT_BROWSE_ROOTS || path.dirname(buildConfig.ANDROID_PROJECT_DIR))
  .split(path.delimiter)
  .map((item) => item.trim())
  .filter(Boolean)
  .map((item) => fs.realpathSync(item));

function isPathInside(candidate, root) {
  const relative = path.relative(root, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function resolveBrowsableDirectory(value) {
  const resolved = fs.realpathSync(String(value));
  const stat = fs.statSync(resolved);
  if (!stat.isDirectory() || !browseRoots.some((root) => isPathInside(resolved, root))) {
    throw new Error("目录不在允许浏览的范围内");
  }
  return resolved;
}

function readSavedProjects() {
  if (!fs.existsSync(projectsPath)) return [];
  try {
    const value = JSON.parse(fs.readFileSync(projectsPath, "utf8"));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeSavedProjects(projects) {
  const temporaryPath = `${projectsPath}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(projects, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporaryPath, projectsPath);
}

function defaultProjects() {
  return [
    {
      id: "default-android",
      name: "WhiteBoardOnline Android",
      platform: "android",
      path: buildConfig.ANDROID_PROJECT_DIR,
      gitRoot: buildConfig.ANDROID_PROJECT_DIR,
      targets: [
        { id: "student", label: "学生端" },
        { id: "teacher", label: "老师端" },
      ],
      builtIn: true,
    },
    {
      id: "default-ios-student",
      name: "ArtVideoWB iOS 学生端",
      platform: "ios",
      path: buildConfig.IOS_STUDENT_PROJECT_DIR,
      gitRoot: buildConfig.IOS_STUDENT_PROJECT_DIR,
      targets: [
        { id: buildConfig.IOS_STUDENT_TEST_SCHEME, label: `${buildConfig.IOS_STUDENT_TEST_SCHEME}（测试）`, variant: "test" },
        { id: buildConfig.IOS_STUDENT_PRODUCTION_SCHEME, label: `${buildConfig.IOS_STUDENT_PRODUCTION_SCHEME}（正式）`, variant: "production" },
      ],
      runPodInstall: true,
      builtIn: true,
    },
    {
      id: "default-ios-teacher",
      name: "ArtVideoWB iOS 老师端",
      platform: "ios",
      path: buildConfig.IOS_TEACHER_PROJECT_DIR,
      gitRoot: buildConfig.IOS_TEACHER_PROJECT_DIR,
      targets: [
        { id: buildConfig.IOS_TEACHER_TEST_SCHEME, label: `${buildConfig.IOS_TEACHER_TEST_SCHEME}（测试）`, variant: "test" },
        { id: buildConfig.IOS_TEACHER_PRODUCTION_SCHEME, label: `${buildConfig.IOS_TEACHER_PRODUCTION_SCHEME}（正式）`, variant: "production" },
      ],
      runPodInstall: true,
      builtIn: true,
    },
  ];
}

function allProjects() {
  return [...defaultProjects(), ...readSavedProjects()];
}

export function serializeProjectForClient(project) {
  const { buildScripts: _buildScripts, buildEnv: _buildEnv, ...clientProject } = project;
  return { ...clientProject, buildConfigSummary: publicBuildConfigSummary(project) };
}

export function getBuildScriptExamples() {
  return {
    android: fs.readFileSync(path.join(examplesDir, "custom-build-android.sh"), "utf8"),
    ios: fs.readFileSync(path.join(examplesDir, "custom-build-ios.sh"), "utf8"),
  };
}

export function prepareSavedBuildConfig(body, allowedBrowseRoots) {
  const buildScripts = normalizeBuildScripts(body?.buildScripts);
  if (!buildScripts.default) throw new Error("默认打包脚本不能为空");
  for (const key of ["default", "test", "production"]) {
    if (buildScripts[key]) buildScripts[key] = validateBuildScriptPath(buildScripts[key], allowedBrowseRoots);
  }
  return {
    buildScripts,
    buildEnv: parseBuildEnvText(body?.buildEnvText ?? ""),
  };
}

export function listScriptFiles({ requestedPath, extension, browseRoots: allowedBrowseRoots }) {
  if (extension !== ".sh") throw new Error("仅支持浏览 .sh 文件");
  const current = fs.realpathSync(String(requestedPath));
  const root = allowedBrowseRoots
    .map((item) => fs.realpathSync(item))
    .find((item) => isPathInside(current, item));
  if (!root || !fs.statSync(current).isDirectory()) throw new Error("目录不在允许浏览的范围内");
  const entries = fs.readdirSync(current, { withFileTypes: true });
  const byName = (left, right) => left.name.localeCompare(right.name);
  return {
    ok: true,
    path: current,
    parent: current === root ? null : path.dirname(current),
    directories: entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .map((entry) => ({ name: entry.name, path: path.join(current, entry.name) })).sort(byName),
    files: entries.filter((entry) => entry.isFile() && entry.name.endsWith(extension))
      .map((entry) => ({ name: entry.name, path: path.join(current, entry.name) })).sort(byName),
  };
}

export function resolveBuildExecution({ project, environment, fallbackScript }) {
  return selectBuildScript({ scripts: project.buildScripts, environment, fallbackScript });
}

export function createBuildSpawnSpec({
  execution, browseRoots: allowedBrowseRoots, project, platform, environment, projectTarget, appTarget,
  outputDir, marketingVersion, buildNumber, pgyerApiKey, customEnv = {}, processEnv = process.env,
  stdio = ["ignore", "pipe", "pipe"], systemCwd,
}) {
  const scriptPath = execution.custom
    ? validateBuildScriptPath(execution.scriptPath, allowedBrowseRoots)
    : execution.scriptPath;
  const env = {
    ...processEnv,
    ...createBuildEnvironment({
      customEnv, platform, environment, project, projectTarget, appTarget, outputDir,
      marketingVersion, buildNumber, pgyerApiKey,
    }),
  };
  return execution.custom
    ? { command: "/bin/bash", args: [scriptPath], options: { cwd: project.path, env, stdio } }
    : { command: scriptPath, args: [], options: { cwd: systemCwd, env, stdio } };
}

function findProject(projectId, platform) {
  const projects = allProjects().filter((project) => project.platform === platform);
  if (projectId) return projects.find((project) => project.id === projectId) || null;
  return projects[0] || null;
}

function walkDirectories(root, maxDepth = 3, maxEntries = 600) {
  const result = [];
  const queue = [{ directory: root, depth: 0 }];
  while (queue.length && result.length < maxEntries) {
    const { directory, depth } = queue.shift();
    result.push(directory);
    if (depth >= maxDepth) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".") || ["node_modules", "Pods", "build", "DerivedData"].includes(entry.name)) continue;
      queue.push({ directory: path.join(directory, entry.name), depth: depth + 1 });
    }
  }
  return result;
}

function detectAndroidModules(projectDir) {
  const modules = [];
  for (const entry of fs.readdirSync(projectDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const moduleDir = path.join(projectDir, entry.name);
    const gradleFile = ["build.gradle", "build.gradle.kts"]
      .map((name) => path.join(moduleDir, name))
      .find((file) => fs.existsSync(file));
    if (!gradleFile) continue;
    const content = fs.readFileSync(gradleFile, "utf8");
    if (/com\.android\.application/.test(content)) {
      modules.push({ id: entry.name, label: entry.name });
    }
  }
  return modules;
}

function detectIosSchemes(projectDir) {
  const schemes = new Set();
  for (const directory of walkDirectories(projectDir, 5, 1000)) {
    if (path.basename(path.dirname(directory)) !== "xcshareddata" || path.basename(directory) !== "xcschemes") continue;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".xcscheme")) schemes.add(entry.name.slice(0, -9));
    }
  }
  return [...schemes].sort().map((scheme) => ({ id: scheme, label: scheme }));
}

async function detectProjects(selectedPath) {
  const selected = resolveBrowsableDirectory(selectedPath);
  const candidates = [];
  const seen = new Set();
  for (const directory of walkDirectories(selected, 3)) {
    const hasGradle = fs.existsSync(path.join(directory, "gradlew")) &&
      ["settings.gradle", "settings.gradle.kts"].some((name) => fs.existsSync(path.join(directory, name)));
    if (hasGradle) {
      const targets = detectAndroidModules(directory);
      if (targets.length) {
        const key = `android:${directory}`;
        seen.add(key);
        candidates.push({ platform: "android", path: directory, name: `${path.basename(directory)} Android`, targets });
      }
    }

    const isXcodeBundle = directory.endsWith(".xcodeproj") || directory.endsWith(".xcworkspace");
    const hasXcodeProject = !isXcodeBundle && fs.readdirSync(directory, { withFileTypes: true })
      .some((entry) => entry.isDirectory() && (entry.name.endsWith(".xcworkspace") || entry.name.endsWith(".xcodeproj")));
    if (hasXcodeProject) {
      const targets = detectIosSchemes(directory);
      const key = `ios:${directory}`;
      if (!seen.has(key) && targets.length) {
        seen.add(key);
        candidates.push({
          platform: "ios",
          path: directory,
          name: `${path.basename(directory)} iOS`,
          targets,
          runPodInstall: fs.existsSync(path.join(directory, "Podfile")),
        });
      }
    }
  }

  for (const candidate of candidates) {
    const git = await runCommand("git", ["rev-parse", "--show-toplevel"], { cwd: candidate.path });
    candidate.gitRoot = git.code === 0 ? git.stdout.trim() : candidate.path;
    if (candidate.platform === "ios" && ["src", "ios"].includes(path.basename(candidate.path).toLowerCase())) {
      candidate.name = `${path.basename(candidate.gitRoot)} iOS`;
    }
  }
  return { selectedPath: selected, candidates };
}
const buildTargets = {
  android: {
    label: "Android Debug",
    scriptPath: path.join(__dirname, "outputs", "build_student_debug.sh"),
  },
  ios: {
    label: "iOS 打包",
    scriptPath: process.env.IOS_BUILD_SCRIPT || path.join(__dirname, "outputs", "build_ios.sh"),
  },
};
const androidProjectDir = buildConfig.ANDROID_PROJECT_DIR;
const iosStudentProjectDir = buildConfig.IOS_STUDENT_PROJECT_DIR;
const iosTeacherProjectDir = buildConfig.IOS_TEACHER_PROJECT_DIR;
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "0.0.0.0";

let currentRun = null;
let runSeq = 0;
let stateRevision = 0;
let historyRevision = 0;
let snapshotSequence = 0;
let logs = [];
let pgyerResult = null;
let buildOutputTail = "";
const sensitiveOutputBoundary = createSensitiveOutputBoundary();
const buildCoordinator = createBuildCoordinator({
  getCurrent: () => currentRun,
  setCurrent: (value) => { currentRun = value; },
});
const clients = new Set();
const maxLogEntries = 1200;
const maxLogTextLength = 32 * 1024;

function appendLog(type, text) {
  const rawText = sensitiveOutputBoundary.redact(text);
  const event = {
    id: Date.now() + Math.random(),
    type,
    text: rawText.length > maxLogTextLength
      ? `${rawText.slice(0, maxLogTextLength)}\n[单条日志过长，后续内容已截断]`
      : rawText,
    time: new Date().toISOString(),
  };
  logs.push(event);
  if (logs.length > maxLogEntries) logs = logs.slice(-maxLogEntries);

  // 构建命令可能产生大量输出。这里只推送增量，避免每次都复制并
  // 序列化完整日志历史，从而导致 Node 堆内存持续膨胀。
  const payload = `data: ${JSON.stringify({
    ...snapshot({ includeLogs: false }),
    logs: [event],
    appendLogs: true,
  })}\n\n`;
  for (const res of clients) {
    if (!res.destroyed) res.write(payload);
  }
}

function redactCompleteText(text, secrets) {
  let result = "";
  for (let index = 0; index < text.length;) {
    if (text.startsWith("[REDACTED]", index)) {
      result += "[REDACTED]";
      index += "[REDACTED]".length;
      continue;
    }
    const match = secrets.find((secret) => text.startsWith(secret, index));
    if (match) {
      result += "[REDACTED]";
      index += match.length;
    } else {
      result += text[index];
      index += 1;
    }
  }
  return result;
}

export function createSensitiveOutputBoundary() {
  let secrets = [];
  let generation = 0;
  const identityKeys = new Set(["projectId", "projectTarget", "appTarget"]);
  const sanitize = (value, key = "") => {
    if (typeof value === "string") return identityKeys.has(key) ? value : redactCompleteText(value, secrets);
    if (Array.isArray(value)) return value.map((item) => sanitize(item));
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([childKey, childValue]) => [childKey, sanitize(childValue, childKey)]));
    }
    return value;
  };
  return {
    replace(values) {
      secrets = [...new Set((values || []).filter((value) => typeof value === "string" && value.length > 0))]
        .sort((left, right) => right.length - left.length);
      generation += 1;
      return generation;
    },
    clear(token) {
      if (token !== undefined && token !== generation) return false;
      secrets = [];
      return true;
    },
    redact(value) {
      return redactCompleteText(String(value), secrets);
    },
    sanitize,
  };
}

export function createStreamingRedactor(secretValues, publish) {
  const secrets = [...new Set((secretValues || []).filter((value) => typeof value === "string" && value.length > 0))]
    .sort((left, right) => right.length - left.length);
  const maximumLength = secrets.reduce((maximum, secret) => Math.max(maximum, secret.length), 0);
  let pending = "";

  function safeCutoff() {
    let cutoff = Math.max(0, pending.length - Math.max(0, maximumLength - 1));
    let changed = true;
    while (changed) {
      changed = false;
      for (const secret of secrets) {
        const searchStart = Math.max(0, cutoff - secret.length + 1);
        const occurrence = pending.indexOf(secret, searchStart);
        if (occurrence >= 0 && occurrence < cutoff && occurrence + secret.length > cutoff) {
          cutoff = occurrence;
          changed = true;
        }
      }
    }
    return cutoff;
  }

  return {
    write(chunk) {
      pending += String(chunk);
      const cutoff = safeCutoff();
      if (cutoff > 0) {
        publish(redactCompleteText(pending.slice(0, cutoff), secrets));
        pending = pending.slice(cutoff);
      }
    },
    flush() {
      if (!pending) return;
      publish(redactCompleteText(pending, secrets));
      pending = "";
    },
  };
}

export function wireBuildChild({ child, secretValues, onStdout, onStderr, onError, onClose }) {
  const stdout = createStreamingRedactor(secretValues, onStdout);
  const stderr = createStreamingRedactor(secretValues, onStderr);
  let flushed = false;
  const flush = () => {
    if (flushed) return;
    flushed = true;
    stdout.flush();
    stderr.flush();
  };
  child.stdout.on("data", (chunk) => stdout.write(chunk.toString()));
  child.stderr.on("data", (chunk) => stderr.write(chunk.toString()));
  child.on("error", (error) => {
    stderr.write(error?.message ?? String(error));
    flush();
    onError?.(new Error("Build child process failed"));
  });
  child.on("close", (code, signal) => {
    flush();
    onClose?.(code, signal);
  });
}

function snapshot({ includeLogs = true } = {}) {
  const state = {
    sequence: ++snapshotSequence,
    running: Boolean(currentRun),
    runId: currentRun?.id ?? null,
    startedAt: currentRun?.startedAt ?? null,
    platform: currentRun?.platform ?? null,
    stateRevision,
    historyRevision,
    projectId: currentRun?.projectId ?? null,
    projectTarget: currentRun?.projectTarget ?? null,
    appTarget: currentRun?.appTarget ?? null,
    command: currentRun?.command ?? buildTargets.android.scriptPath,
    targets: Object.fromEntries(
      Object.entries(buildTargets).map(([key, target]) => [
        key,
        { label: target.label, command: target.scriptPath },
      ]),
    ),
    pgyer: pgyerResult,
  };
  if (includeLogs) state.logs = logs;
  return sensitiveOutputBoundary.sanitize(state);
}

function broadcastState() {
  const payload = `data: ${JSON.stringify(snapshot({ includeLogs: false }))}\n\n`;
  for (const res of clients) {
    if (!res.destroyed) res.write(payload);
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 4096) {
        reject(new Error("Request body is too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

export function runCommand(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    let killTimer = null;
    const finish = (code, signal) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      resolve({ code, signal, stdout, stderr, timedOut, pid: child.pid });
    };
    const timer = options.timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          child.kill("SIGTERM");
          killTimer = setTimeout(() => child.kill("SIGKILL"), options.killGraceMs ?? 250);
        }, options.timeoutMs)
      : null;
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
      if (options.stream) appendLog("stdout", chunk.toString());
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      if (options.stream) appendLog("stderr", chunk.toString());
    });
    child.on("error", (error) => {
      stderr += error.message;
      if (options.stream) appendLog("stderr", error.message);
    });
    child.on("close", (code, signal) => finish(code, signal));
  });
}

export function createSerialTaskQueue() {
  let tail = Promise.resolve();
  return {
    run(task) {
      const result = tail.then(task);
      tail = result.catch(() => {});
      return result;
    },
  };
}

export function createBuildCoordinator({ getCurrent, setCurrent }) {
  return {
    reserve(run) {
      if (getCurrent()) return null;
      setCurrent(run);
      return run;
    },
    release(run) {
      if (getCurrent() === run) setCurrent(null);
    },
    complete(run, cleanup) {
      if (getCurrent() !== run) return false;
      setCurrent(null);
      cleanup();
      return true;
    },
  };
}

export function finishBuildRun({ coordinator, token, cleanup, persist, onPersistSuccess, onPersistError }) {
  coordinator.complete(token, cleanup);
  void Promise.resolve()
    .then(persist)
    .then(() => onPersistSuccess?.())
    .catch((error) => onPersistError?.(error));
}

function isSafeBranchName(value) {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= 160 &&
    !value.startsWith("-") &&
    !value.includes("..") &&
    !/[\s~^:?*[\]\\]/.test(value);
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const file = path.normalize(path.join(publicDir, pathname));

  if (!file.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const ext = path.extname(file);
    const type =
      ext === ".html" ? "text/html; charset=utf-8" :
      ext === ".css" ? "text/css; charset=utf-8" :
      ext === ".js" ? "application/javascript; charset=utf-8" :
      "application/octet-stream";
    res.writeHead(200, { "content-type": type });
    res.end(data);
  });
}

function listDirectories(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const requestedPath = url.searchParams.get("path");
    if (!requestedPath) {
      sendJson(res, 200, {
        ok: true,
        roots: browseRoots.map((directory) => ({ name: directory, path: directory })),
        current: null,
        parent: null,
        directories: [],
      });
      return;
    }

    const current = resolveBrowsableDirectory(requestedPath);
    const root = browseRoots.find((item) => isPathInside(current, item));
    const directories = fs.readdirSync(current, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .slice(0, 500)
      .map((entry) => ({ name: entry.name, path: path.join(current, entry.name) }));
    sendJson(res, 200, {
      ok: true,
      roots: browseRoots.map((directory) => ({ name: directory, path: directory })),
      current,
      parent: current === root ? null : path.dirname(current),
      directories,
    });
  } catch (error) {
    sendJson(res, 400, { ok: false, error: error.message });
  }
}

function listFiles(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    sendJson(res, 200, listScriptFiles({
      requestedPath: url.searchParams.get("path"),
      extension: url.searchParams.get("extension"),
      browseRoots,
    }));
  } catch (error) {
    sendJson(res, 400, { ok: false, error: error.message });
  }
}

async function getBuildHistory(req, res) {
  try {
    const document = await historyQueue.run(() => historyStore.read());
    sendJson(res, 200, { ok: true, records: document.records });
  } catch (error) {
    console.warn(`Build history read failed: ${error?.message ?? error}`);
    sendJson(res, 500, { ok: false, error: "读取构建历史失败", records: {} });
  }
}

async function detectProjectRequest(req, res) {
  try {
    const body = await readJson(req);
    const result = await detectProjects(body.path);
    sendJson(res, 200, { ok: true, ...result });
  } catch (error) {
    sendJson(res, 400, { ok: false, error: error.message });
  }
}

async function saveProjectRequest(req, res) {
  try {
    const body = await readJson(req);
    const platform = String(body.platform || "");
    const candidatePath = resolveBrowsableDirectory(body.path);
    if (!["android", "ios"].includes(platform)) throw new Error("不支持的工程类型");
    const detection = await detectProjects(candidatePath);
    const candidate = detection.candidates.find((item) => item.platform === platform && item.path === candidatePath);
    if (!candidate) throw new Error("所选目录未检测到对应工程");

    const projects = readSavedProjects();
    const existing = projects.find((item) => item.platform === platform && item.path === candidate.path);
    let targets = candidate.targets;
    if (platform === "ios") {
      const testScheme = String(body.testScheme || "");
      const productionScheme = String(body.productionScheme || "");
      targets = mapIosSchemeVariants(candidate.targets, testScheme, productionScheme);
    }
    const project = {
      id: existing?.id || crypto.randomUUID(),
      name: String(body.name || candidate.name).trim().slice(0, 80) || candidate.name,
      platform,
      path: candidate.path,
      gitRoot: candidate.gitRoot,
      targets,
      runPodInstall: Boolean(candidate.runPodInstall),
      builtIn: false,
      ...prepareSavedBuildConfig(body, browseRoots),
    };
    const nextProjects = existing
      ? projects.map((item) => item.id === existing.id ? project : item)
      : [...projects, project];
    writeSavedProjects(nextProjects);
    sendJson(res, 200, { ok: true, project: serializeProjectForClient(project) });
  } catch (error) {
    sendJson(res, 400, { ok: false, error: error.message });
  }
}

async function startBuild(req, res) {
  const id = ++runSeq;
  const run = buildCoordinator.reserve({ id, pending: true });
  if (!run) {
    sendJson(res, 409, { ok: false, error: "Build is already running" });
    return;
  }

  let spawned = false;
  let sensitiveToken;
  try {
  let body = {};
  if (req.method === "POST") {
    try {
      body = await readJson(req);
    } catch (error) {
      sendJson(res, 400, { ok: false, error: error.message });
      return;
    }
  }

  const platform = String(body.platform || "android");
  const project = findProject(String(body.projectId || ""), platform);
  const target = buildTargets[platform];
  if (!target) {
    sendJson(res, 400, { ok: false, error: `Unknown build platform: ${platform}` });
    return;
  }
  if (!project) {
    sendJson(res, 400, { ok: false, error: "Unknown build project" });
    return;
  }
  sensitiveToken = sensitiveOutputBoundary.replace([
    ...Object.values(project.buildEnv || {}),
    buildConfig.PGYER_API_KEY || "",
  ]);
  const requestedProjectTarget = String(body.projectTarget || "");
  const projectTarget = project.targets.find((item) => item.id === requestedProjectTarget)
    || (platform === "android" ? project.targets[0] : null);
  if (!projectTarget) {
    sendJson(res, 400, { ok: false, error: "工程没有可用的打包目标" });
    return;
  }
  if (platform === "ios" && projectTarget.variant !== String(body.iosBuildVariant || "test")) {
    sendJson(res, 400, { ok: false, error: "iOS Scheme 与所选环境不匹配" });
    return;
  }

  logs = [];
  pgyerResult = null;
  buildOutputTail = "";
  const iosApp = String(body.iosApp || "student");
  const androidApp = String(body.androidApp || "student");
  const androidBuildVariant = String(body.androidBuildVariant || "test");
  const iosBuildVariant = String(body.iosBuildVariant || "test");
  const iosMarketingVersion = String(body.iosMarketingVersion || "").trim();
  const iosBuildNumber = String(body.iosBuildNumber || "").trim();
  if (platform === "android" && !["test", "production"].includes(androidBuildVariant)) {
    sendJson(res, 400, { ok: false, error: `Unknown Android build variant: ${androidBuildVariant}` });
    return;
  }
  if (platform === "ios" && !["test", "production"].includes(iosBuildVariant)) {
    sendJson(res, 400, { ok: false, error: `Unknown iOS build variant: ${iosBuildVariant}` });
    return;
  }
  if (platform === "ios" && iosMarketingVersion && !/^\d+(?:\.\d+){1,2}$/.test(iosMarketingVersion)) {
    sendJson(res, 400, { ok: false, error: "iOS App 版本号格式不正确，例如：3.8.39" });
    return;
  }
  if (platform === "ios" && iosBuildNumber && !/^\d+$/.test(iosBuildNumber)) {
    sendJson(res, 400, { ok: false, error: "iOS 构建号只能包含数字，例如：3083900" });
    return;
  }

  const appTarget = platform === "android" ? androidApp : iosApp;
  const environment = platform === "android" ? androidBuildVariant : iosBuildVariant;
  const execution = resolveBuildExecution({ project, environment, fallbackScript: target.scriptPath });
  let spawnSpec;
  try {
    spawnSpec = createBuildSpawnSpec({
      execution,
      browseRoots,
      project,
      platform,
      environment,
      projectTarget: projectTarget.id,
      appTarget,
      outputDir: path.join(__dirname, "outputs"),
      marketingVersion: iosMarketingVersion,
      buildNumber: iosBuildNumber,
      pgyerApiKey: buildConfig.PGYER_API_KEY || "",
      customEnv: project.buildEnv || {},
      systemCwd: __dirname,
    });
  } catch (error) {
    sendJson(res, 500, { ok: false, error: sensitiveOutputBoundary.redact(error.message) });
    return;
  }
  const scriptPath = execution.scriptPath;
  const branchResult = await runCommand("git", ["branch", "--show-current"], {
    cwd: project.gitRoot || project.path,
    timeoutMs: 3000,
  });
  const gitBranch = branchResult.code === 0 && branchResult.stdout.trim()
    ? branchResult.stdout.trim()
    : "(unknown)";
  const historyKey = buildHistoryKey(project.id, appTarget);

  try {
    await historyQueue.run(() => historyStore.start({
      projectId: project.id,
      appTarget,
      platform,
      projectTarget: projectTarget.id,
      environment,
      gitBranch,
    }));
  } catch (error) {
    appendLog("error", `构建历史开始记录失败：${error?.message ?? error}`);
  }

  Object.assign(run, {
    id, platform, projectId: project.id, projectTarget: projectTarget.id,
    appTarget,
    command: scriptPath, startedAt: new Date().toISOString(),
    pending: false,
  });
  stateRevision += 1;
  appendLog("meta", `开始执行 ${target.label}：${scriptPath}`);
  appendLog("meta", `工程：${project.name}（${project.path}），目标：${projectTarget.label}`);
  if (platform === "ios") {
    appendLog("meta", `iOS Scheme：${projectTarget.id}，包类型：${iosBuildVariant === "production" ? "正式包" : "测试包"}，导出方式：${buildConfig.IOS_EXPORT_METHOD}`);
    appendLog("meta", `版本号：${iosMarketingVersion || "使用项目原值"}，构建号：${iosBuildNumber || "使用项目原值"}`);
  }
  if (platform === "android") {
    appendLog("meta", `Android 模块：${projectTarget.id}，环境：${androidBuildVariant === "production" ? "正式环境（Release）" : "测试环境（Debug）"}`);
  }

  const child = spawn(spawnSpec.command, spawnSpec.args, spawnSpec.options);
  spawned = true;

  const secretValues = [
    ...Object.values(project.buildEnv || {}),
    buildConfig.PGYER_API_KEY || "",
  ];
  wireBuildChild({
    child,
    secretValues,
    onStdout: (text) => {
    buildOutputTail = `${buildOutputTail}${text}`.slice(-16384);
    const downloadMatch = buildOutputTail.match(/PGYER_DOWNLOAD_URL=(https?:\/\/[^\s]+)/);
    const qrMatch = buildOutputTail.match(/PGYER_QR_CODE_URL=(https?:\/\/[^\s]+)/);
    if (downloadMatch || qrMatch) {
      pgyerResult = {
        downloadUrl: downloadMatch?.[1] || pgyerResult?.downloadUrl || "",
        qrCodeUrl: qrMatch?.[1] || pgyerResult?.qrCodeUrl || "",
      };
    }
    appendLog("stdout", text);
    },
    onStderr: (text) => appendLog("stderr", text),
    onError: () => {},
    onClose: (code, signal) => {
    if (code === 0) {
      appendLog("success", `${target.label}打包成功，产物路径请查看上方日志。`);
    } else {
      appendLog("error", `打包失败：exit=${code ?? "null"} signal=${signal ?? "none"}`);
    }
    finishBuildRun({
      coordinator: buildCoordinator,
      token: run,
      cleanup: () => {
        stateRevision += 1;
        appendLog("meta", "构建进程已结束");
      },
      persist: () => historyQueue.run(() => historyStore.finish(historyKey, { status: code === 0 ? "success" : "failed" })),
      onPersistSuccess: () => {
        historyRevision += 1;
        broadcastState();
        sensitiveOutputBoundary.clear(sensitiveToken);
      },
      onPersistError: (error) => {
        appendLog("error", `构建历史完成记录失败：${error?.message ?? error}`);
        sensitiveOutputBoundary.clear(sensitiveToken);
      },
    });
    },
  });

  sendJson(res, 202, { ok: true, runId: id });
  } finally {
    if (!spawned) {
      buildCoordinator.release(run);
      sensitiveOutputBoundary.clear(sensitiveToken);
    }
  }
}

function gitProjectDir(projectId, platform, iosApp) {
  const project = findProject(projectId, platform);
  if (project) return project.gitRoot || project.path;
  if (platform === "ios" && iosApp === "student") return iosStudentProjectDir;
  if (platform === "ios" && iosApp === "teacher") return iosTeacherProjectDir;
  return androidProjectDir;
}

async function getGitStatus(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const projectDir = gitProjectDir(url.searchParams.get("projectId"), url.searchParams.get("platform"), url.searchParams.get("iosApp"));
  if (!fs.existsSync(projectDir)) {
    sendJson(res, 500, { ok: false, error: `Git project not found: ${projectDir}` });
    return;
  }

  const current = await runCommand("git", ["branch", "--show-current"], { cwd: projectDir });
  const localBranches = await runCommand("git", ["branch", "--format=%(refname:short)"], { cwd: projectDir });
  const remoteBranches = await runCommand("git", ["branch", "-r", "--format=%(refname:short)"], { cwd: projectDir });
  const status = await runCommand("git", ["status", "--porcelain"], { cwd: projectDir });
  const recentCommits = await runCommand("git", ["log", "-3", "--format=%h%x1f%s%x1f%an%x1f%aI%x1e"], { cwd: projectDir });

  if (current.code !== 0 || localBranches.code !== 0 || status.code !== 0) {
    sendJson(res, 500, {
      ok: false,
      error: current.stderr || localBranches.stderr || status.stderr || "Unable to read git status",
    });
    return;
  }

  sendJson(res, 200, {
    ok: true,
    projectDir,
    currentBranch: current.stdout.trim() || "(detached)",
    dirty: status.stdout.trim().length > 0,
    localBranches: localBranches.stdout.split("\n").map((line) => line.trim()).filter(Boolean),
    remoteBranches: remoteBranches.stdout.split("\n").map((line) => line.trim()).filter((line) => line && !line.endsWith("/HEAD")),
    recentCommits: recentCommits.code === 0 ? parseRecentCommits(recentCommits.stdout) : [],
  });
}

async function switchGitBranch(req, res) {
  if (currentRun) {
    sendJson(res, 409, { ok: false, error: "Build is running. Wait for it to finish before switching branches." });
    return;
  }

  let body;
  try {
    body = await readJson(req);
  } catch (error) {
    sendJson(res, 400, { ok: false, error: error.message });
    return;
  }

  const branch = String(body.branch || "").trim();
  const projectDir = gitProjectDir(String(body.projectId || ""), String(body.platform || "android"), String(body.iosApp || "student"));
  if (!isSafeBranchName(branch)) {
    sendJson(res, 400, { ok: false, error: "Invalid branch name" });
    return;
  }

  const status = await runCommand("git", ["status", "--porcelain"], { cwd: projectDir });
  if (status.code !== 0) {
    sendJson(res, 500, { ok: false, error: status.stderr || "Unable to read git status" });
    return;
  }

  if (status.stdout.trim()) {
    appendLog("error", "Git 工作区有未提交改动，已取消切换分支。请先 stash 或 commit。");
    sendJson(res, 409, { ok: false, error: "Working tree is dirty. Stash or commit changes before switching branches." });
    return;
  }

  const localBranches = await runCommand("git", ["branch", "--format=%(refname:short)"], { cwd: projectDir });
  const remoteBranches = await runCommand("git", ["branch", "-r", "--format=%(refname:short)"], { cwd: projectDir });
  if (localBranches.code !== 0 || remoteBranches.code !== 0) {
    sendJson(res, 500, { ok: false, error: localBranches.stderr || remoteBranches.stderr || "Unable to read branches" });
    return;
  }
  const localBranchNames = new Set(localBranches.stdout.split("\n").map((line) => line.trim()).filter(Boolean));
  const remoteBranchNames = new Set(remoteBranches.stdout.split("\n").map((line) => line.trim()).filter(Boolean));
  let switchArgs = ["switch", branch];
  let displayBranch = branch;

  if (!localBranchNames.has(branch) && remoteBranchNames.has(branch)) {
    const localName = branch.split("/").slice(1).join("/");
    if (localBranchNames.has(localName)) {
      switchArgs = ["switch", localName];
    } else {
      switchArgs = ["switch", "--track", branch];
    }
    displayBranch = localName;
  }

  appendLog("meta", `开始切换 Git 分支：${branch}`);
  const result = await runCommand("git", switchArgs, { cwd: projectDir, stream: true });
  if (result.code !== 0) {
    appendLog("error", `切换分支失败：exit=${result.code ?? "null"} signal=${result.signal ?? "none"}`);
    sendJson(res, 500, { ok: false, error: result.stderr || "git switch failed" });
    return;
  }

  appendLog("success", `已切换到分支：${displayBranch}`);
  sendJson(res, 200, { ok: true, branch: displayBranch });
}

async function pullGitBranch(req, res) {
  if (currentRun) {
    sendJson(res, 409, { ok: false, error: "Build is running. Wait for it to finish before pulling." });
    return;
  }

  let body = {};
  try {
    body = await readJson(req);
  } catch (error) {
    sendJson(res, 400, { ok: false, error: error.message });
    return;
  }

  const projectDir = gitProjectDir(String(body.projectId || ""), String(body.platform || "android"), String(body.iosApp || "student"));
  if (!fs.existsSync(projectDir)) {
    sendJson(res, 500, { ok: false, error: `Git project not found: ${projectDir}` });
    return;
  }

  const [status, branch, upstream] = await Promise.all([
    runCommand("git", ["status", "--porcelain"], { cwd: projectDir }),
    runCommand("git", ["branch", "--show-current"], { cwd: projectDir }),
    runCommand("git", ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"], { cwd: projectDir }),
  ]);
  if (status.code !== 0 || branch.code !== 0) {
    sendJson(res, 500, { ok: false, error: status.stderr || branch.stderr || "读取 Git 状态失败" });
    return;
  }

  try {
    validateGitPullState({
      dirty: Boolean(status.stdout.trim()),
      branch: branch.stdout.trim(),
      upstream: upstream.code === 0 ? upstream.stdout.trim() : "",
    });
  } catch (error) {
    sendJson(res, 409, { ok: false, error: error.message });
    return;
  }

  appendLog("meta", `正在更新 Git：${branch.stdout.trim()} ← ${upstream.stdout.trim()}`);
  const result = await runCommand("git", ["pull", "--rebase"], { cwd: projectDir, stream: true });
  if (result.code !== 0) {
    await runCommand("git", ["rebase", "--abort"], { cwd: projectDir });
    const message = result.stderr.trim() || result.stdout.trim() || "git pull --rebase failed";
    appendLog("error", `Git Pull 失败：${message}`);
    sendJson(res, 500, { ok: false, error: message });
    return;
  }

  appendLog("success", `Git Pull 完成：${branch.stdout.trim()}`);
  sendJson(res, 200, { ok: true, branch: branch.stdout.trim(), output: result.stdout.trim() });
}

const server = http.createServer((req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "POST" && requestUrl.pathname === "/api/build") {
    startBuild(req, res);
    return;
  }

  if (req.method === "GET" && requestUrl.pathname === "/api/status") {
    sendJson(res, 200, snapshot());
    return;
  }

  if (req.method === "GET" && requestUrl.pathname === "/api/projects") {
    sendJson(res, 200, { ok: true, projects: allProjects().map(serializeProjectForClient) });
    return;
  }

  if (req.method === "GET" && requestUrl.pathname === "/api/build-history") {
    getBuildHistory(req, res);
    return;
  }

  if (req.method === "GET" && requestUrl.pathname === "/api/build-script-examples") {
    try {
      sendJson(res, 200, { ok: true, ...getBuildScriptExamples() });
    } catch {
      sendJson(res, 500, { ok: false, error: "示例加载失败" });
    }
    return;
  }

  if (req.method === "GET" && requestUrl.pathname === "/api/fs/directories") {
    listDirectories(req, res);
    return;
  }

  if (req.method === "GET" && requestUrl.pathname === "/api/fs/files") {
    listFiles(req, res);
    return;
  }

  if (req.method === "POST" && requestUrl.pathname === "/api/projects/detect") {
    detectProjectRequest(req, res);
    return;
  }

  if (req.method === "POST" && requestUrl.pathname === "/api/projects/save") {
    saveProjectRequest(req, res);
    return;
  }

  if (req.method === "GET" && requestUrl.pathname === "/api/git/status") {
    getGitStatus(req, res);
    return;
  }

  if (req.method === "POST" && requestUrl.pathname === "/api/git/switch") {
    switchGitBranch(req, res);
    return;
  }

  if (req.method === "POST" && requestUrl.pathname === "/api/git/pull") {
    pullGitBranch(req, res);
    return;
  }

  if (req.method === "GET" && requestUrl.pathname === "/api/events") {
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    });
    clients.add(res);
    res.write(`data: ${JSON.stringify(snapshot())}\n\n`);
    req.on("close", () => clients.delete(res));
    return;
  }

  if (req.method === "GET") {
    serveStatic(req, res);
    return;
  }

  res.writeHead(405);
  res.end("Method not allowed");
});

server.on("error", (error) => {
  console.error(`Failed to start build dashboard on http://${host}:${port}`);
  console.error(error.message);
  process.exitCode = 1;
});

const selfTestPathIndex = process.argv.indexOf("--detect-path");
const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule) {
  void historyQueue.run(() => historyStore.recoverInterrupted()).catch((error) => {
    console.warn(`Build history recovery failed: ${error?.message ?? error}`);
  });

  if (selfTestPathIndex >= 0) {
    const result = await detectProjects(process.argv[selfTestPathIndex + 1]);
    console.log(JSON.stringify(result, null, 2));
  } else {
    server.listen(port, host, () => {
      console.log(`本机访问：http://127.0.0.1:${port}`);
      const addresses = Object.values(os.networkInterfaces())
        .flat()
        .filter((address) => address?.family === "IPv4" && !address.internal)
        .map((address) => address.address);
      for (const address of [...new Set(addresses)]) {
        console.log(`局域网访问：http://${address}:${port}`);
      }
    });
  }
}
