import fs from "node:fs";
import path from "node:path";

const STANDARD_BUILD_ENV_KEYS = [
  "BUILD_PLATFORM",
  "BUILD_ENV",
  "BUILD_PROJECT_ID",
  "BUILD_PROJECT_NAME",
  "BUILD_PROJECT_DIR",
  "BUILD_GIT_ROOT",
  "BUILD_TARGET",
  "BUILD_APP_TARGET",
  "BUILD_OUTPUT_DIR",
  "BUILD_MARKETING_VERSION",
  "BUILD_NUMBER",
  "PGYER_API_KEY",
];

const COMPATIBILITY_BUILD_ENV_KEYS = [
  "ANDROID_PROJECT_DIR_OVERRIDE",
  "ANDROID_MODULE",
  "ANDROID_APP",
  "ANDROID_BUILD_VARIANT",
  "IOS_PROJECT_DIR_OVERRIDE",
  "IOS_SCHEME_OVERRIDE",
  "IOS_APP",
  "IOS_BUILD_VARIANT",
  "IOS_RUN_POD_INSTALL",
  "IOS_MARKETING_VERSION",
  "IOS_BUILD_NUMBER",
];

const RESERVED_BUILD_ENV_KEY_SET = new Set([
  ...STANDARD_BUILD_ENV_KEYS,
  ...COMPATIBILITY_BUILD_ENV_KEYS,
  "PATH",
  "HOME",
  "SHELL",
  "PWD",
  "NODE_OPTIONS",
]);

let reservedBuildEnvKeysView;
reservedBuildEnvKeysView = {
  get size() {
    return RESERVED_BUILD_ENV_KEY_SET.size;
  },
  has(value) {
    return RESERVED_BUILD_ENV_KEY_SET.has(value);
  },
  values() {
    return RESERVED_BUILD_ENV_KEY_SET.values();
  },
  keys() {
    return RESERVED_BUILD_ENV_KEY_SET.keys();
  },
  entries() {
    return RESERVED_BUILD_ENV_KEY_SET.entries();
  },
  forEach(callback, thisArg) {
    RESERVED_BUILD_ENV_KEY_SET.forEach((value, key) => {
      callback.call(thisArg, value, key, reservedBuildEnvKeysView);
    });
  },
  [Symbol.iterator]() {
    return RESERVED_BUILD_ENV_KEY_SET[Symbol.iterator]();
  },
};

export const RESERVED_BUILD_ENV_KEYS = Object.freeze(reservedBuildEnvKeysView);

const BUILD_ENV_KEY_PATTERN = /^[A-Z][A-Z0-9_]*$/;
const DANGEROUS_KEYS = new Set(["__proto__", "prototype", "constructor"]);

function assertValidBuildEnvKey(key) {
  if (DANGEROUS_KEYS.has(key)) {
    throw new Error(`危险的自定义变量名：${key}`);
  }
  if (!BUILD_ENV_KEY_PATTERN.test(key)) {
    throw new Error(`自定义变量名格式无效：${key}`);
  }
  if (RESERVED_BUILD_ENV_KEY_SET.has(key)) {
    throw new Error(`自定义变量名是保留参数：${key}`);
  }
}

export function normalizeBuildScripts(input = {}) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("打包脚本配置必须是对象");
  }
  const result = {};
  for (const key of ["default", "test", "production"]) {
    const value = input[key] ?? "";
    if (typeof value !== "string") {
      throw new TypeError(`${key} 打包脚本路径必须是字符串`);
    }
    result[key] = value.trim();
  }
  return result;
}

export function parseBuildEnvText(text) {
  if (typeof text !== "string") {
    throw new TypeError("自定义参数文本必须是字符串");
  }
  const result = {};
  const seen = new Set();
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (line.trim() === "") continue;
    const equalsIndex = line.indexOf("=");
    if (equalsIndex < 0) {
      throw new Error(`第 ${index + 1} 行格式无效，必须使用 KEY=VALUE`);
    }
    const key = line.slice(0, equalsIndex);
    assertValidBuildEnvKey(key);
    if (seen.has(key)) {
      throw new Error(`自定义变量 ${key} 在第 ${index + 1} 行重复`);
    }
    seen.add(key);
    result[key] = line.slice(equalsIndex + 1);
  }
  return result;
}

export function validateBuildEnv(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("自定义参数必须是对象");
  }
  const prototype = Object.getPrototypeOf(input);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError("自定义参数必须是 plain object，不能带自定义 prototype");
  }
  const result = {};
  for (const key of Object.keys(input)) {
    assertValidBuildEnvKey(key);
    if (typeof input[key] !== "string") {
      throw new TypeError(`自定义变量 ${key} 的值必须是字符串`);
    }
    result[key] = input[key];
  }
  return result;
}

export function validateBuildScriptPath(filePath, browseRoots) {
  if (typeof filePath !== "string" || !path.isAbsolute(filePath)) {
    throw new Error("打包脚本必须使用绝对路径");
  }
  if (!filePath.endsWith(".sh")) {
    throw new Error("打包脚本文件名必须以 .sh 结尾");
  }
  let resolvedFile;
  try {
    resolvedFile = fs.realpathSync(filePath);
  } catch {
    throw new Error(`打包脚本不存在：${filePath}`);
  }
  if (!fs.statSync(resolvedFile).isFile()) {
    throw new Error(`打包脚本必须是普通文件：${filePath}`);
  }
  const roots = Array.isArray(browseRoots) ? browseRoots : [];
  const insideAllowedRoot = roots.some((root) => {
    if (typeof root !== "string" || !path.isAbsolute(root)) return false;
    let resolvedRoot;
    try {
      resolvedRoot = fs.realpathSync(root);
    } catch {
      return false;
    }
    return resolvedFile === resolvedRoot || resolvedFile.startsWith(`${resolvedRoot}${path.sep}`);
  });
  if (!insideAllowedRoot) {
    throw new Error(`打包脚本超出允许的浏览根目录：${filePath}`);
  }
  return resolvedFile;
}

export function selectBuildScript({ scripts, environment, fallbackScript }) {
  if (environment !== "test" && environment !== "production") {
    throw new Error("构建环境必须是 test 或 production");
  }
  const normalized = normalizeBuildScripts(scripts);
  const customPath = normalized[environment] || normalized.default;
  return customPath
    ? { scriptPath: customPath, custom: true }
    : { scriptPath: fallbackScript, custom: false };
}

function stringValue(value) {
  return value == null ? "" : String(value);
}

export function createBuildEnvironment(context) {
  const {
    customEnv = {}, platform, environment, project, projectTarget, appTarget,
    outputDir, marketingVersion, buildNumber, pgyerApiKey,
  } = context;
  if (platform !== "android" && platform !== "ios") {
    throw new Error("构建平台必须是 android 或 ios");
  }
  if (environment !== "test" && environment !== "production") {
    throw new Error("构建环境必须是 test 或 production");
  }
  const ios = platform === "ios";
  const android = platform === "android";
  const validatedCustomEnv = validateBuildEnv(customEnv);
  const projectPath = stringValue(project.path);
  const iosMarketingVersion = ios ? stringValue(marketingVersion) : "";
  const iosBuildNumber = ios ? stringValue(buildNumber) : "";
  return {
    ...validatedCustomEnv,
    BUILD_PLATFORM: platform,
    BUILD_ENV: environment,
    BUILD_PROJECT_ID: stringValue(project.id),
    BUILD_PROJECT_NAME: stringValue(project.name),
    BUILD_PROJECT_DIR: projectPath,
    BUILD_GIT_ROOT: stringValue(project.gitRoot) || projectPath,
    BUILD_TARGET: stringValue(projectTarget),
    BUILD_APP_TARGET: stringValue(appTarget),
    BUILD_OUTPUT_DIR: stringValue(outputDir),
    BUILD_MARKETING_VERSION: iosMarketingVersion,
    BUILD_NUMBER: iosBuildNumber,
    PGYER_API_KEY: stringValue(pgyerApiKey),
    ANDROID_PROJECT_DIR_OVERRIDE: android ? projectPath : "",
    ANDROID_MODULE: android ? stringValue(projectTarget) : "",
    ANDROID_APP: android ? stringValue(appTarget) : "",
    ANDROID_BUILD_VARIANT: android ? environment : "",
    IOS_PROJECT_DIR_OVERRIDE: ios ? projectPath : "",
    IOS_SCHEME_OVERRIDE: ios ? stringValue(projectTarget) : "",
    IOS_APP: ios ? stringValue(appTarget) : "",
    IOS_BUILD_VARIANT: ios ? environment : "",
    IOS_RUN_POD_INSTALL: ios ? (project.runPodInstall ? "true" : "false") : "",
    IOS_MARKETING_VERSION: iosMarketingVersion,
    IOS_BUILD_NUMBER: iosBuildNumber,
  };
}

export function publicBuildConfigSummary(project) {
  const scripts = normalizeBuildScripts(project?.buildScripts);
  const overrides = ["default", "test", "production"].filter((key) => scripts[key]).sort();
  const buildEnv = project?.buildEnv;
  const customEnvKeys = buildEnv && typeof buildEnv === "object" && !Array.isArray(buildEnv)
    ? Object.keys(buildEnv).sort()
    : [];
  return {
    configured: overrides.length > 0,
    overrides,
    customEnvKeys,
  };
}
