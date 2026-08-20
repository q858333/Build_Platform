import { open, readFile, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const VERSION = 1;
const STATUSES = new Set(["running", "success", "failed"]);
const ENVIRONMENTS = new Set(["test", "production"]);
const emptyDocument = () => ({ version: VERSION, records: {} });

export function buildHistoryKey(projectId, appTarget) {
  return `${projectId}:${appTarget}`;
}

function validDate(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function validRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return false;
  if (!STATUSES.has(record.status) || !validDate(record.startedAt)) return false;
  for (const field of ["projectId", "appTarget", "platform", "projectTarget", "environment", "gitBranch"]) {
    if (typeof record[field] !== "string") return false;
  }
  if (!ENVIRONMENTS.has(record.environment)) return false;
  if (record.status === "running") {
    return record.finishedAt === undefined && record.durationMs === undefined;
  }
  return validDate(record.finishedAt)
    && typeof record.durationMs === "number"
    && Number.isFinite(record.durationMs)
    && record.durationMs >= 0;
}

export function createBuildHistoryStore(filePath, options = {}) {
  const now = options.now ?? (() => new Date());
  const warn = options.warn ?? ((message) => console.warn(message));

  async function read() {
    let parsed;
    try {
      parsed = JSON.parse(await readFile(filePath, "utf8"));
    } catch (error) {
      if (error?.code === "ENOENT") return emptyDocument();
      warn(`Build history could not be read: ${error?.message ?? error}`);
      return emptyDocument();
    }

    if (!parsed || parsed.version !== VERSION || !parsed.records || typeof parsed.records !== "object" || Array.isArray(parsed.records)) {
      warn("Build history has an invalid document shape; ignoring it");
      return emptyDocument();
    }

    const records = {};
    for (const [key, record] of Object.entries(parsed.records)) {
      if (validRecord(record)) records[key] = record;
      else warn(`Build history record ${key} is invalid; ignoring it`);
    }
    return { version: VERSION, records };
  }

  async function write(document) {
    const directory = path.dirname(filePath);
    const temporaryPath = path.join(directory, `.${path.basename(filePath)}.${process.pid}.${randomUUID()}.tmp`);
    let handle;
    try {
      handle = await open(temporaryPath, "wx", 0o600);
      await handle.writeFile(`${JSON.stringify(document, null, 2)}\n`, "utf8");
      await handle.close();
      handle = undefined;
      await rename(temporaryPath, filePath);
    } catch (error) {
      if (handle) await handle.close().catch(() => {});
      await unlink(temporaryPath).catch(() => {});
      throw error;
    }
  }

  async function start(input) {
    const document = await read();
    const record = { ...input, status: "running", startedAt: now().toISOString() };
    if (!validRecord(record)) throw new TypeError("Invalid build history record");
    document.records[buildHistoryKey(record.projectId, record.appTarget)] = record;
    await write(document);
    return record;
  }

  async function finish(key, { status } = {}) {
    if (status !== "success" && status !== "failed") throw new TypeError("Invalid finish status");
    const document = await read();
    const current = document.records[key];
    if (!current) throw new Error(`Build history record not found: ${key}`);
    const finishedAt = now().toISOString();
    const record = {
      ...current,
      status,
      finishedAt,
      durationMs: Math.max(0, Date.parse(finishedAt) - Date.parse(current.startedAt)),
    };
    document.records[key] = record;
    await write(document);
    return record;
  }

  async function recoverInterrupted() {
    const document = await read();
    const running = Object.entries(document.records).filter(([, record]) => record.status === "running");
    if (running.length === 0) return document;
    const finishedAt = now().toISOString();
    for (const [key, current] of running) {
      document.records[key] = {
        ...current,
        status: "failed",
        finishedAt,
        durationMs: Math.max(0, Date.parse(finishedAt) - Date.parse(current.startedAt)),
      };
    }
    await write(document);
    return document;
  }

  return { read, start, finish, recoverInterrupted };
}
