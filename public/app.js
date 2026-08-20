import { expandBuildApps, buildProjectHash, parseProjectHash, resolveBuildApp, resolveRunningBuildIdentity, selectIosTarget, shouldApplySnapshot } from "./project-routing.js";

const buildButton = document.querySelector("#buildButton");
const clearButton = document.querySelector("#clearButton");
const statusText = document.querySelector("#statusText");
const startedAt = document.querySelector("#startedAt");
const scriptPath = document.querySelector("#scriptPath");
const logOutput = document.querySelector("#logOutput");
const refreshGitButton = document.querySelector("#refreshGitButton");
const switchBranchForm = document.querySelector("#switchBranchForm");
const switchBranchButton = document.querySelector("#switchBranchButton");
const branchInput = document.querySelector("#branchInput");
const branchOptions = document.querySelector("#branchOptions");
const currentBranch = document.querySelector("#currentBranch");
const worktreeState = document.querySelector("#worktreeState");
const gitProject = document.querySelector("#gitProject");
const recentCommits = document.querySelector("#recentCommits");
const gitCommitPopover = document.querySelector("#gitCommitPopover");
const tabs = document.querySelectorAll(".tab");
const androidPanel = document.querySelector("#androidPanel");
const iosPanel = document.querySelector("#iosPanel");
const iosVariantSelect = document.querySelector("#iosVariantSelect");
const iosMarketingVersion = document.querySelector("#iosMarketingVersion");
const iosBuildNumber = document.querySelector("#iosBuildNumber");
const androidVariantSelect = document.querySelector("#androidVariantSelect");
const androidGradleTask = document.querySelector("#androidGradleTask");
const projectSelect = document.querySelector("#projectSelect");
const projectTargetSelect = document.querySelector("#projectTargetSelect");
const selectedProjectPath = document.querySelector("#selectedProjectPath");
const addProjectButton = document.querySelector("#addProjectButton");
const projectDialog = document.querySelector("#projectDialog");
const browserParentButton = document.querySelector("#browserParentButton");
const browserCurrentPath = document.querySelector("#browserCurrentPath");
const browserGoButton = document.querySelector("#browserGoButton");
const browserBackToProjectButton = document.querySelector("#browserBackToProjectButton");
const detectProjectButton = document.querySelector("#detectProjectButton");
const directoryList = document.querySelector("#directoryList");
const detectionResult = document.querySelector("#detectionResult");
const projectCandidates = document.querySelector("#projectCandidates");
const newProjectName = document.querySelector("#newProjectName");
const saveProjectButton = document.querySelector("#saveProjectButton");
const pgyerResult = document.querySelector("#pgyerResult");
const pgyerDownloadLink = document.querySelector("#pgyerDownloadLink");
const pgyerQrCode = document.querySelector("#pgyerQrCode");
const buildPipeline = document.querySelector("#buildPipeline");
const pipelineState = document.querySelector("#pipelineState");
const pipelineSteps = [...document.querySelectorAll(".pipeline-step")];
const statusBadge = document.querySelector(".status-badge");
const autoScrollToggle = document.querySelector("#autoScrollToggle");
const errorFilterButton = document.querySelector("#errorFilterButton");
const projectHomeView = document.querySelector("#projectHomeView");
const projectCards = document.querySelector("#projectCards");
const projectHomeMessage = document.querySelector("#projectHomeMessage");
const retryProjectsButton = document.querySelector("#retryProjectsButton");
const buildDetailView = document.querySelector("#buildDetailView");
const backToProjectsButton = document.querySelector("#backToProjectsButton");
const detailProjectName = document.querySelector("#detailProjectName");
const detailPlatformBadge = document.querySelector("#detailPlatformBadge");
const iosSchemeMapping = document.querySelector("#iosSchemeMapping");
const iosTestSchemeSelect = document.querySelector("#iosTestSchemeSelect");
const iosProductionSchemeSelect = document.querySelector("#iosProductionSchemeSelect");
const projectDialogError = document.querySelector("#projectDialogError");
const defaultBuildScriptPath = document.querySelector("#defaultBuildScriptPath");
const testBuildScriptPath = document.querySelector("#testBuildScriptPath");
const productionBuildScriptPath = document.querySelector("#productionBuildScriptPath");
const selectDefaultBuildScriptButton = document.querySelector("#selectDefaultBuildScriptButton");
const selectTestBuildScriptButton = document.querySelector("#selectTestBuildScriptButton");
const selectProductionBuildScriptButton = document.querySelector("#selectProductionBuildScriptButton");
const clearDefaultBuildScriptButton = document.querySelector("#clearDefaultBuildScriptButton");
const clearTestBuildScriptButton = document.querySelector("#clearTestBuildScriptButton");
const clearProductionBuildScriptButton = document.querySelector("#clearProductionBuildScriptButton");
const customBuildEnv = document.querySelector("#customBuildEnv");
const customBuildEnvPreview = document.querySelector("#customBuildEnvPreview");
const buildEnvEditor = customBuildEnv.closest(".build-env-editor");
const buildScriptGuide = document.querySelector("#buildScriptGuide");
const buildScriptGuideStatus = document.querySelector("#buildScriptGuideStatus");
const androidBuildScriptExample = document.querySelector("#androidBuildScriptExample");
const iosBuildScriptExample = document.querySelector("#iosBuildScriptExample");
const copyAndroidBuildScriptButton = document.querySelector("#copyAndroidBuildScriptButton");
const copyIosBuildScriptButton = document.querySelector("#copyIosBuildScriptButton");

let visibleLogs = [];
let gitDirty = false;
let activePlatform = "android";
let activeAndroidApp = "student";
let activeAndroidBuildVariant = "test";
let activeIosApp = "student";
let activeIosBuildVariant = "test";
let projects = [];
let buildApps = [];
let activeProject = null;
let activeProjectTarget = "";
let currentProjectHash = "";
let buildRunning = false;
let projectRouteMessage = "";
let browserParentPath = null;
let detectedCandidates = [];
let targets = {};
let pendingLogEvents = [];
let pendingSnapshot = null;
let logFlushTimer = null;
let autoScrollEnabled = true;
let errorFilterEnabled = false;
let commitPopoverOpen = false;
let latestSnapshotSequence = -1;
let latestServerSnapshot = null;
let buildSubmissionPending = false;
let projectsLoaded = false;
let gitOperationRunning = false;
let projectCardsGeneration = 0;
let latestHistoryRevision = -1;
let browserMode = "project";
let activeScriptField = null;
let browserRequestGeneration = 0;
let buildScriptExamplesLoaded = false;
let buildScriptExamplesLoading = false;

const phaseOrder = ["prepare", "dependencies", "compile", "export", "upload"];

function isNewHistoryRevision(latestRevision, snapshot) {
  return Number.isInteger(snapshot?.historyRevision) && snapshot.historyRevision > latestRevision;
}

function deriveBuildPhase(entries, running) {
  const text = entries.map((entry) => entry.text || "").join("\n");
  if (/打包失败|BUILD FAILED|FATAL ERROR|脚本结束：exit=(?!0\b)/i.test(text)) return "failed";
  if (/打包成功|构建并发布成功/i.test(text)) return "success";
  if (!running) return "idle";
  if (/蒲公英|pgyer|上传.*(?:apk|ipa)|upload/i.test(text)) return "upload";
  if (/导出|exportArchive|export.*(?:apk|ipa)|产物路径/i.test(text)) return "export";
  if (/xcodebuild|archive|assemble|gradle.*build|编译/i.test(text)) return "compile";
  if (/pod install|install.*depend|安装依赖|resolve.*depend/i.test(text)) return "dependencies";
  return "prepare";
}

function renderPipeline(phase) {
  const labels = {
    idle: "等待开始",
    prepare: "正在准备",
    dependencies: "正在安装依赖",
    compile: "正在编译归档",
    export: "正在导出产物",
    upload: "正在发布",
    success: "构建成功",
    failed: "构建失败",
  };
  const previousActiveIndex = pipelineSteps.findIndex((step) => step.classList.contains("active"));
  buildPipeline.dataset.phase = phase;
  pipelineState.textContent = labels[phase] || labels.idle;

  const activeIndex = phaseOrder.indexOf(phase);
  pipelineSteps.forEach((step, index) => {
    const complete = phase === "success" || activeIndex > index;
    const active = activeIndex === index;
    const failed = phase === "failed" && index === Math.max(0, previousActiveIndex);
    step.classList.toggle("complete", complete);
    step.classList.toggle("active", active);
    step.classList.toggle("failed", failed);
    step.querySelector("i").textContent = complete ? "✓" : (failed ? "!" : String(index + 1));
  });
}

function formatTime(value) {
  if (!value) return "--";
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

function classFor(type) {
  if (type === "stderr" || type === "error") return "line-error";
  if (type === "success") return "line-success";
  if (type === "meta") return "line-meta";
  return "";
}

function logEntryHtml(entry) {
  const text = `[${formatTime(entry.time)}] ${entry.text}`.replace(/[&<>]/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
  })[char]);
  return `<span class="${classFor(entry.type)}">${text}</span>`;
}

function renderLogs(entries, append = false) {
  const previousScrollTop = logOutput.scrollTop;
  const filteredEntries = errorFilterEnabled
    ? entries.filter((entry) => entry.type === "stderr" || entry.type === "error")
    : entries;
  const html = filteredEntries.length
    ? filteredEntries.map(logEntryHtml).join("")
    : '<span class="empty-log">暂无符合条件的日志…</span>';
  if (append) {
    logOutput.insertAdjacentHTML("beforeend", html);
    while (logOutput.children.length > 1200) {
      logOutput.firstElementChild.remove();
    }
  } else {
    logOutput.innerHTML = html;
  }
  logOutput.scrollTop = autoScrollEnabled ? logOutput.scrollHeight : previousScrollTop;
}

function render(snapshot) {
  if (isNewHistoryRevision(latestHistoryRevision, snapshot)) {
    latestHistoryRevision = snapshot.historyRevision;
    loadBuildHistory(projectCardsGeneration);
  }
  if (Number.isFinite(snapshot.sequence)) {
    if (!shouldApplySnapshot(latestSnapshotSequence, snapshot)) return;
    latestSnapshotSequence = snapshot.sequence;
    latestServerSnapshot = { ...snapshot };
    if (buildSubmissionPending && !snapshot.running) return;
    if (buildSubmissionPending && snapshot.running) buildSubmissionPending = false;
    if (snapshot.running && projectsLoaded) {
      const snapshotHash = buildProjectHash(snapshot.projectId, snapshot.appTarget);
      const runningApp = resolveBuildApp(buildApps, parseProjectHash(snapshotHash));
      if (runningApp) {
        currentProjectHash = snapshotHash;
        if (location.hash !== snapshotHash) location.hash = snapshotHash;
        else if (activeProject?.id !== snapshot.projectId || activeProjectTarget !== snapshot.projectTarget) activateBuildApp(runningApp, snapshot);
      } else {
        buildRunning = true;
        projectRouteMessage = "正在运行的构建项目已不存在，请等待构建结束";
        setProjectHomeMessage(projectRouteMessage, "error");
        return;
      }
    }
  }
  buildRunning = Boolean(snapshot.running);
  backToProjectsButton.disabled = buildRunning || gitOperationRunning;
  targets = snapshot.targets || targets;
  buildButton.disabled = snapshot.running || (activePlatform === "ios" && activeProject && !activeProjectTarget);
  iosVariantSelect.disabled = snapshot.running;
  iosMarketingVersion.disabled = snapshot.running;
  iosBuildNumber.disabled = snapshot.running;
  androidVariantSelect.disabled = snapshot.running;
  projectSelect.disabled = snapshot.running;
  projectTargetSelect.disabled = snapshot.running;
  addProjectButton.disabled = snapshot.running;
  switchBranchButton.disabled = snapshot.running || gitDirty;
  const phase = deriveBuildPhase(snapshot.appendLogs
    ? [...visibleLogs, ...(snapshot.logs || [])]
    : (snapshot.logs || visibleLogs), snapshot.running);
  const statusState = phase === "success" ? "success" : phase === "failed" ? "failed" : snapshot.running ? "running" : "idle";
  statusText.textContent = phase === "success" ? "成功" : phase === "failed" ? "失败" : snapshot.running ? "运行中" : "空闲";
  statusBadge.dataset.state = statusState;
  renderPipeline(phase);
  startedAt.textContent = formatTime(snapshot.startedAt);
  scriptPath.textContent = snapshot.running
    ? (snapshot.command || "--")
    : (targets[activePlatform]?.command || snapshot.command || "--");
  buildButton.textContent = snapshot.running
    ? "正在运行"
    : `运行${activeProject?.name || (activePlatform === "ios" ? "iOS" : "Android")} ${activePlatform === "ios"
      ? (activeIosBuildVariant === "production" ? "正式包" : "测试包")
      : (activeAndroidBuildVariant === "production" ? "正式包" : "测试包")}打包脚本`;
  if (snapshot.pgyer?.downloadUrl) {
    pgyerDownloadLink.href = snapshot.pgyer.downloadUrl;
    pgyerQrCode.src = snapshot.pgyer.qrCodeUrl || snapshot.pgyer.downloadUrl;
    pgyerResult.hidden = false;
  } else {
    pgyerResult.hidden = true;
    pgyerDownloadLink.removeAttribute("href");
    pgyerQrCode.removeAttribute("src");
  }
  if (snapshot.appendLogs) {
    visibleLogs = [...visibleLogs, ...(snapshot.logs || [])].slice(-1200);
  } else {
    visibleLogs = snapshot.logs || visibleLogs;
  }

  if (errorFilterEnabled) {
    renderLogs(visibleLogs);
  } else {
    renderLogs(snapshot.logs || [], Boolean(snapshot.appendLogs));
  }
}

function queueSnapshot(snapshot) {
  if (!snapshot.appendLogs) {
    render(snapshot);
    return;
  }

  pendingSnapshot = snapshot;
  pendingLogEvents.push(...(snapshot.logs || []));
  if (logFlushTimer) return;

  logFlushTimer = setTimeout(() => {
    const nextSnapshot = {
      ...pendingSnapshot,
      logs: pendingLogEvents,
      appendLogs: true,
    };
    pendingSnapshot = null;
    pendingLogEvents = [];
    logFlushTimer = null;
    render(nextSnapshot);
  }, 100);
}

function addLocalLog(type, text) {
  visibleLogs = [
    ...visibleLogs,
    {
      type,
      time: new Date().toISOString(),
      text,
    },
  ];
  render({
    running: buildButton.disabled,
    startedAt: startedAt.textContent === "--" ? null : new Date().toISOString(),
    command: scriptPath.textContent,
    logs: visibleLogs,
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>\"]/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
  })[char]);
}

function formatCommitDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || "--";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function renderRecentCommits(commits = []) {
  recentCommits.innerHTML = commits.length
    ? commits.slice(0, 3).map((commit) => `
      <li>
        <code class="commit-hash">${escapeHtml(commit.hash)}</code>
        <div class="commit-content">
          <strong class="commit-subject" title="${escapeHtml(commit.subject)}">${escapeHtml(commit.subject)}</strong>
          <span class="commit-meta"><span>${escapeHtml(commit.author)}</span><time datetime="${escapeHtml(commit.date)}">${escapeHtml(formatCommitDate(commit.date))}</time></span>
        </div>
      </li>`).join("")
    : '<li class="commit-empty">暂无提交记录</li>';
}

function setProjectHomeMessage(message = "", state = "") {
  projectHomeMessage.textContent = message;
  projectHomeMessage.className = `project-home-message${state ? ` ${state}` : ""}`;
}

async function loadProjectCardBranch(project, generation) {
  const iosApp = buildApps.find((app) => app.projectId === project.id)?.appTarget || "app";
  try {
    const params = new URLSearchParams({ platform: project.platform, iosApp, projectId: project.id });
    const response = await fetch(`/api/git/status?${params}`);
    const body = await response.json();
    if (generation !== projectCardsGeneration) return;
    if (!response.ok || !body.ok) throw new Error(body.error || `HTTP ${response.status}`);
    projectCards.querySelectorAll("[data-project-id]").forEach((row) => {
      if (row.dataset.projectId === project.id) row.querySelector("[data-card-branch]").textContent = body.currentBranch || "--";
    });
  } catch {
    if (generation !== projectCardsGeneration) return;
    projectCards.querySelectorAll("[data-project-id]").forEach((row) => {
      if (row.dataset.projectId === project.id) row.querySelector("[data-card-branch]").textContent = "分支读取失败";
    });
  }
}

function formatBuildHistory(record) {
  if (record === undefined) return { status: "never", time: "--", environment: "--", label: "从未打包" };
  if (!record || !["running", "success", "failed"].includes(record.status)) return { status: "error", time: "--", environment: "--", label: "读取失败" };
  const timestamp = record.status === "running" ? record.startedAt : record.finishedAt;
  const date = new Date(timestamp);
  if (!timestamp || Number.isNaN(date.getTime()) || !["test", "production"].includes(record.environment)) return { status: "error", time: "--", environment: "--", label: "读取失败" };
  const environment = record.environment === "test" ? "测试" : "正式";
  const label = record.status === "running" ? "构建中" : record.status === "success" ? "成功" : "失败";
  const datetime = escapeHtml(date.toISOString());
  const display = escapeHtml(new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date));
  return { status: record.status, time: `<time datetime="${datetime}">${display}</time>`, environment, label };
}

function renderBuildHistory(records = {}, fallbackStatus = "") {
  projectCards.querySelectorAll(".project-row").forEach((row) => {
    const formatted = fallbackStatus === "error" ? formatBuildHistory(null) : formatBuildHistory(records[row.dataset.appKey]);
    row.querySelector("[data-build-time]").innerHTML = formatted.time;
    row.querySelector("[data-build-environment]").textContent = formatted.environment;
    row.querySelector("[data-build-status]").innerHTML = `<span class="build-status ${formatted.status}">${escapeHtml(formatted.label)}</span>`;
  });
}

function readBuildHistoryResponse(responseOk, body) {
  if (!responseOk || !body?.ok || !body.records || typeof body.records !== "object" || Array.isArray(body.records)) return null;
  return body.records;
}

async function loadBuildHistory(generation) {
  try {
    const response = await fetch("/api/build-history");
    const body = await response.json();
    if (generation !== projectCardsGeneration) return;
    const records = readBuildHistoryResponse(response.ok, body);
    if (records === null) {
      renderBuildHistory({}, "error");
      return;
    }
    renderBuildHistory(records);
  } catch {
    if (generation !== projectCardsGeneration) return;
    renderBuildHistory({}, "error");
  }
}

function renderProjectHome() {
  const generation = ++projectCardsGeneration;
  projectHomeView.hidden = false;
  buildDetailView.hidden = true;
  activeProject = null;
  if (!buildApps.length) {
    projectCards.innerHTML = "";
    setProjectHomeMessage(projectRouteMessage || "暂无可打包项目", projectRouteMessage ? "error" : "empty");
    projectRouteMessage = "";
    return;
  }

  const header = `<div class="project-list-header" aria-hidden="true"><span>平台</span><span>项目 / 应用</span><span>Git 分支</span><span>上次打包时间</span><span>环境</span><span>状态</span><span>操作</span></div>`;
  const groups = ["android", "ios"].map((platform) => {
    const apps = buildApps.filter((app) => app.platform === platform);
    if (!apps.length) return "";
    const rows = apps.map((app) => `
      <button class="project-row" data-project-id="${escapeHtml(app.projectId)}" data-app-target="${escapeHtml(app.appTarget)}" data-app-key="${escapeHtml(app.key)}" type="button">
        <span class="project-list-cell" data-label="平台"><span class="project-platform">${escapeHtml(app.platform.toUpperCase())}</span></span>
        <span class="project-list-cell" data-label="项目 / 应用"><strong>${escapeHtml(app.name)}</strong><small>${escapeHtml(app.targetSummary)}</small></span>
        <span class="project-list-cell" data-label="Git 分支"><b data-card-branch>读取中…</b></span>
        <span class="project-list-cell" data-label="上次打包时间" data-build-time>读取中…</span>
        <span class="project-list-cell" data-label="环境" data-build-environment>--</span>
        <span class="project-list-cell" data-label="状态" data-build-status><span class="build-status never">读取中</span></span>
        <span class="project-list-cell project-action" data-label="操作">进入打包 →</span>
      </button>`).join("");
    return `<section class="project-group" aria-labelledby="project-group-${platform}"><h2 id="project-group-${platform}" class="project-group-heading">${platform.toUpperCase()}</h2>${rows}</section>`;
  }).join("");
  projectCards.innerHTML = header + groups;
  setProjectHomeMessage(projectRouteMessage, projectRouteMessage ? "error" : "");
  projectRouteMessage = "";
  [...new Map(projects.map((project) => [project.id, project])).values()]
    .forEach((project) => loadProjectCardBranch(project, generation));
  loadBuildHistory(generation);
}

function activateBuildApp(buildApp, runningSnapshot = null) {
  const sourceProject = projects.find((project) => project.id === buildApp.projectId && project.platform === buildApp.platform);
  if (!sourceProject) return false;

  activePlatform = buildApp.platform;
  activeProject = sourceProject;
  detailProjectName.textContent = buildApp.name;
  detailPlatformBadge.textContent = buildApp.platform.toUpperCase();
  detailPlatformBadge.dataset.platform = buildApp.platform;
  selectedProjectPath.textContent = sourceProject.path;
  projectSelect.innerHTML = `<option value="${escapeHtml(sourceProject.id)}">${escapeHtml(sourceProject.name)}</option>`;
  projectSelect.value = sourceProject.id;
  projectTargetSelect.innerHTML = sourceProject.targets
    .map((target) => `<option value="${escapeHtml(target.id)}">${escapeHtml(target.label)}</option>`)
    .join("");

  tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.platform === activePlatform));
  androidPanel.classList.toggle("active", activePlatform === "android");
  iosPanel.classList.toggle("active", activePlatform === "ios");
  if (activePlatform === "android") {
    const identity = runningSnapshot ? resolveRunningBuildIdentity(sourceProject, runningSnapshot) : null;
    activeAndroidApp = identity?.appTarget || buildApp.appTarget;
    activeProjectTarget = identity?.projectTarget || buildApp.appTarget;
    projectTargetSelect.value = activeProjectTarget;
    androidGradleTask.textContent = `:${activeProjectTarget}:assemble${activeAndroidBuildVariant === "production" ? "Release" : "Debug"}`;
  } else {
    const identity = runningSnapshot ? resolveRunningBuildIdentity(sourceProject, runningSnapshot) : null;
    activeIosApp = identity?.appTarget || buildApp.appTarget;
    if (identity?.variant) activeIosBuildVariant = identity.variant;
    const matchingTarget = identity
      ? sourceProject.targets.find((target) => target.id === identity.projectTarget)
      : selectIosTarget(sourceProject.targets, activeIosBuildVariant);
    activeProjectTarget = matchingTarget?.id || "";
    projectTargetSelect.value = activeProjectTarget;
    iosVariantSelect.value = activeIosBuildVariant;
  }

  projectHomeView.hidden = true;
  buildDetailView.hidden = false;
  buildButton.disabled = activePlatform === "ios" && !activeProjectTarget;
  if (!activeProjectTarget && activePlatform === "ios") addLocalLog("error", "该 iOS 工程缺少测试/正式 Scheme 映射，无法构建");
  render(latestServerSnapshot || { running: buildRunning, command: targets[activePlatform]?.command || scriptPath.textContent, targets, logs: visibleLogs });
  loadGitStatus();
  return true;
}

function guardProjectNavigation(targetHash) {
  if ((!buildRunning && !gitOperationRunning) || targetHash === currentProjectHash) return true;
  if (currentProjectHash) location.hash = currentProjectHash;
  addLocalLog("error", gitOperationRunning ? "Git 操作进行中，无法切换项目" : "构建进行中，无法切换项目");
  return false;
}

function navigateToProjects() {
  if (!guardProjectNavigation("#/projects")) return;
  if (location.hash === "#/projects") renderRoute();
  else location.hash = "#/projects";
}

function renderRoute() {
  if (!guardProjectNavigation(location.hash)) return;
  if (!location.hash || location.hash === "#") {
    location.hash = "#/projects";
    return;
  }
  const route = parseProjectHash(location.hash);
  if (route.view === "projects") {
    renderProjectHome();
    return;
  }
  const buildApp = resolveBuildApp(buildApps, route);
  const runningSnapshot = latestServerSnapshot?.running
    && latestServerSnapshot.projectId === buildApp?.projectId
    && latestServerSnapshot.appTarget === buildApp?.appTarget
    ? latestServerSnapshot
    : null;
  if (buildApp && activateBuildApp(buildApp, runningSnapshot)) {
    currentProjectHash = buildProjectHash(buildApp.projectId, buildApp.appTarget);
    return;
  }
  projectRouteMessage = "项目不存在或已被移除";
  navigateToProjects();
}

function selectProject(projectId) {
  activeProject = projects.find((project) => project.id === projectId && project.platform === activePlatform)
    || projects.find((project) => project.platform === activePlatform)
    || null;
  if (!activeProject) {
    projectSelect.innerHTML = '<option value="">没有可用工程</option>';
    projectTargetSelect.innerHTML = '<option value="">没有可用目标</option>';
    selectedProjectPath.textContent = "--";
    activeProjectTarget = "";
    return;
  }

  projectSelect.value = activeProject.id;
  selectedProjectPath.textContent = activeProject.path;
  projectTargetSelect.innerHTML = activeProject.targets
    .map((target) => `<option value="${escapeHtml(target.id)}">${escapeHtml(target.label)}</option>`)
    .join("");
  activeProjectTarget = activeProject.targets[0]?.id || "";
  projectTargetSelect.value = activeProjectTarget;
  syncTargetSelection();
  loadGitStatus();
}

function renderProjectOptions(preferredProjectId = "") {
  const platformProjects = projects.filter((project) => project.platform === activePlatform);
  projectSelect.innerHTML = platformProjects
    .map((project) => `<option value="${escapeHtml(project.id)}">${escapeHtml(project.name)}</option>`)
    .join("");
  const preferred = platformProjects.find((project) => project.id === preferredProjectId)?.id
    || activeProject?.platform === activePlatform && platformProjects.some((project) => project.id === activeProject.id) && activeProject.id
    || platformProjects[0]?.id
    || "";
  selectProject(preferred);
}

function syncTargetSelection() {
  if (!activeProjectTarget) return;
  if (activePlatform === "android") {
    activeAndroidApp = activeProjectTarget;
    androidGradleTask.textContent = `:${activeProjectTarget}:assemble${activeAndroidBuildVariant === "production" ? "Release" : "Debug"}`;
  } else {
    activeIosApp = /teacher/i.test(`${activeProject?.name} ${activeProject?.path}`) ? "teacher" : "student";
    activeIosBuildVariant = /test/i.test(activeProjectTarget) ? "test" : "production";
    iosVariantSelect.value = activeIosBuildVariant;
  }
}

async function loadProjects() {
  setProjectHomeMessage("正在加载项目…", "loading");
  retryProjectsButton.hidden = true;
  try {
    const response = await fetch("/api/projects");
    const body = await response.json();
    if (!response.ok || !body.ok) throw new Error(body.error || "读取工程列表失败");
    projects = body.projects || [];
    buildApps = expandBuildApps(projects);
    projectsLoaded = true;
    if (latestServerSnapshot?.running) {
      const snapshotHash = buildProjectHash(latestServerSnapshot.projectId, latestServerSnapshot.appTarget);
      const runningApp = resolveBuildApp(buildApps, parseProjectHash(snapshotHash));
      if (runningApp) {
        currentProjectHash = snapshotHash;
        if (location.hash !== snapshotHash) location.hash = snapshotHash;
      } else {
        buildRunning = true;
        projectRouteMessage = "正在运行的构建项目已不存在，请等待构建结束";
        setProjectHomeMessage(projectRouteMessage, "error");
        return;
      }
    }
    renderRoute();
  } catch (error) {
    projects = [];
    buildApps = [];
    projectCards.innerHTML = "";
    projectHomeView.hidden = false;
    buildDetailView.hidden = true;
    setProjectHomeMessage(`读取工程列表失败：${error.message}`, "error");
    retryProjectsButton.hidden = false;
    throw error;
  }
}

function isActiveBrowserRequest(request, current) {
  return request.generation === current.generation
    && request.mode === current.mode
    && request.field === current.field;
}

function currentBrowserRequest() {
  return { generation: browserRequestGeneration, mode: browserMode, field: activeScriptField };
}

async function loadDirectory(directory = "") {
  const request = {
    generation: ++browserRequestGeneration,
    mode: browserMode,
    field: activeScriptField,
  };
  setProjectDialogError();
  const query = directory ? `?${new URLSearchParams(request.mode === "script" ? { path: directory, extension: ".sh" } : { path: directory })}` : "";
  const endpoint = request.mode === "script" ? "/api/fs/files" : "/api/fs/directories";
  let response;
  let body;
  try {
    response = await fetch(`${endpoint}${query}`);
    if (!isActiveBrowserRequest(request, currentBrowserRequest())) return;
    body = await response.json();
    if (!isActiveBrowserRequest(request, currentBrowserRequest())) return;
    if (!response.ok || !body.ok) throw new Error("browser request failed");
  } catch {
    if (!isActiveBrowserRequest(request, currentBrowserRequest())) return;
    const message = request.mode === "script"
      ? "读取脚本目录失败，请确认脚本仍存在且位于允许目录"
      : "读取目录失败，请检查允许访问的目录";
    setProjectDialogError(message);
    addLocalLog("error", "读取目录失败，请检查允许访问的目录");
    return;
  }
  browserParentPath = body.parent;
  browserParentButton.disabled = !body.parent;
  browserCurrentPath.value = body.current || body.path || "";
  detectProjectButton.hidden = request.mode === "script";
  browserBackToProjectButton.hidden = request.mode !== "script";
  const directories = request.mode === "script"
    ? body.directories
    : (body.current ? body.directories : body.roots);
  const items = request.mode === "script"
    ? [
      ...(directories || []).map((item) => ({ ...item, kind: "directory" })),
      ...(body.files || []).map((item) => ({ ...item, kind: "file" })),
    ]
    : (directories || []).map((item) => ({ ...item, kind: "directory" }));
  directoryList.innerHTML = items.length
    ? items.map((item) => `<button class="directory-item" type="button" data-kind="${item.kind}" data-path="${escapeHtml(item.path)}"><span>${item.kind === "file" ? "📄" : "📁"}</span>${escapeHtml(item.name)}</button>`).join("")
    : `<p class="empty-state">当前目录没有${request.mode === "script" ? "脚本或子目录" : "子目录"}</p>`;
  detectionResult.hidden = true;
  if (request.mode === "project") detectedCandidates = [];
}

function setProjectDialogError(message = "") {
  projectDialogError.textContent = message;
  projectDialogError.hidden = !message;
}

function resetCustomBuildForm() {
  browserRequestGeneration += 1;
  defaultBuildScriptPath.value = "";
  testBuildScriptPath.value = "";
  productionBuildScriptPath.value = "";
  customBuildEnv.value = "";
  customBuildEnvPreview.textContent = "";
  buildEnvEditor.classList.remove("has-sensitive");
  customBuildEnvPreview.scrollTop = 0;
  customBuildEnvPreview.scrollLeft = 0;
  browserMode = "project";
  activeScriptField = null;
  detectProjectButton.hidden = false;
  browserBackToProjectButton.hidden = true;
}

function maskSensitiveBuildEnvText(text) {
  return String(text).split(/(\r\n|\n|\r)/).map((line, index) => {
    if (index % 2 === 1) return line;
    const separator = line.indexOf("=");
    if (separator < 0) return line;
    const key = line.slice(0, separator);
    const value = line.slice(separator + 1);
    if (!/(KEY|TOKEN|SECRET|PASSWORD)/.test(key) || value === "") return line;
    return `${key}=${[...value].map(() => "•").join("")}`;
  }).join("");
}

function hasSensitiveBuildEnvValue(text) {
  return String(text).split(/\r?\n|\r/).some((line) => {
    const separator = line.indexOf("=");
    return separator >= 0
      && /(KEY|TOKEN|SECRET|PASSWORD)/.test(line.slice(0, separator))
      && line.slice(separator + 1) !== "";
  });
}

function renderBuildEnvMask(maskedText = maskSensitiveBuildEnvText(customBuildEnv.value)) {
  const hasSensitive = hasSensitiveBuildEnvValue(customBuildEnv.value);
  customBuildEnvPreview.textContent = hasSensitive ? maskedText : "";
  buildEnvEditor.classList.toggle("has-sensitive", hasSensitive);
}

async function loadBuildScriptExamples() {
  if (buildScriptExamplesLoaded || buildScriptExamplesLoading) return;
  buildScriptExamplesLoading = true;
  buildScriptGuideStatus.textContent = "正在加载示例…";
  try {
    const response = await fetch("/api/build-script-examples");
    const body = await response.json();
    if (!response.ok || !body.ok || typeof body.android !== "string" || typeof body.ios !== "string") {
      throw new Error("invalid examples response");
    }
    androidBuildScriptExample.textContent = body.android;
    iosBuildScriptExample.textContent = body.ios;
    copyAndroidBuildScriptButton.disabled = false;
    copyIosBuildScriptButton.disabled = false;
    buildScriptExamplesLoaded = true;
    buildScriptGuideStatus.textContent = "示例已加载，可复制后按工程需要修改。";
  } catch {
    buildScriptGuideStatus.textContent = "示例加载失败，请关闭后重新展开重试。";
  } finally {
    buildScriptExamplesLoading = false;
  }
}

async function copyBuildScriptExample(source, button) {
  if (!source.textContent) return;
  try {
    await navigator.clipboard.writeText(source.textContent);
    const original = button.textContent;
    button.textContent = "复制成功";
    setTimeout(() => { button.textContent = original; }, 1500);
  } catch {
    buildScriptGuideStatus.textContent = "复制失败，请手动选择示例代码。";
  }
}

function parseBuildEnvPreview(text) {
  const reserved = new Set([
    "BUILD_PLATFORM", "BUILD_ENV", "BUILD_PROJECT_ID", "BUILD_PROJECT_NAME", "BUILD_PROJECT_DIR",
    "BUILD_GIT_ROOT", "BUILD_TARGET", "BUILD_APP_TARGET", "BUILD_OUTPUT_DIR",
    "BUILD_MARKETING_VERSION", "BUILD_NUMBER", "PGYER_API_KEY",
    "ANDROID_PROJECT_DIR_OVERRIDE", "ANDROID_MODULE", "ANDROID_APP", "ANDROID_BUILD_VARIANT",
    "IOS_PROJECT_DIR_OVERRIDE", "IOS_SCHEME_OVERRIDE", "IOS_APP", "IOS_BUILD_VARIANT",
    "IOS_RUN_POD_INSTALL", "IOS_MARKETING_VERSION", "IOS_BUILD_NUMBER",
    "PATH", "HOME", "SHELL", "PWD", "NODE_OPTIONS",
  ]);
  const values = {};
  const seen = new Set();
  for (const [index, line] of String(text).split(/\r?\n/).entries()) {
    if (line.trim() === "") continue;
    const separator = line.indexOf("=");
    if (separator < 0) throw new Error(`第 ${index + 1} 行格式无效，必须使用 KEY=VALUE`);
    const key = line.slice(0, separator);
    if (!/^[A-Z][A-Z0-9_]*$/.test(key)) throw new Error(`第 ${index + 1} 行变量名格式无效`);
    if (reserved.has(key)) throw new Error(`第 ${index + 1} 行使用了保留变量名 ${key}`);
    if (seen.has(key)) throw new Error(`第 ${index + 1} 行变量名 ${key} 重复`);
    seen.add(key);
    values[key] = line.slice(separator + 1);
  }
  return { values, count: seen.size };
}

function validateBuildEnvPreviewForSave() {
  try {
    return parseBuildEnvPreview(customBuildEnv.value);
  } catch (error) {
    setProjectDialogError(`自定义参数无效：${error.message}`);
    return null;
  }
}

function openScriptBrowser(field) {
  const selected = document.querySelector('input[name="projectCandidate"]:checked');
  const candidate = detectedCandidates[Number(selected?.value)];
  if (!candidate) return;
  browserMode = "script";
  activeScriptField = field;
  loadDirectory(candidate.path);
}

function closeScriptBrowser() {
  browserRequestGeneration += 1;
  browserMode = "project";
  activeScriptField = null;
  browserParentPath = null;
  browserParentButton.disabled = true;
  browserBackToProjectButton.hidden = true;
  detectProjectButton.hidden = false;
  const selected = document.querySelector('input[name="projectCandidate"]:checked');
  const candidate = detectedCandidates[Number(selected?.value)];
  browserCurrentPath.value = candidate?.path || "";
  directoryList.innerHTML = "";
  detectionResult.hidden = false;
  setProjectDialogError();
}

function syncCandidateSchemeControls() {
  const selected = document.querySelector('input[name="projectCandidate"]:checked');
  const candidate = detectedCandidates[Number(selected?.value)];
  const isIos = candidate?.platform === "ios";
  iosSchemeMapping.hidden = !isIos;
  if (!isIos) return;
  const options = candidate.targets.map((target) => `<option value="${escapeHtml(target.id)}">${escapeHtml(target.label)}</option>`).join("");
  iosTestSchemeSelect.innerHTML = options;
  iosProductionSchemeSelect.innerHTML = options;
  iosTestSchemeSelect.selectedIndex = 0;
  iosProductionSchemeSelect.selectedIndex = candidate.targets.length > 1 ? 1 : 0;
}

async function detectCurrentDirectory() {
  const currentPath = browserCurrentPath.value.trim();
  if (!currentPath) return;
  detectProjectButton.disabled = true;
  detectProjectButton.textContent = "正在识别...";
  setProjectDialogError();
  try {
    const response = await fetch("/api/projects/detect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: currentPath }),
    });
    const body = await response.json();
    if (!response.ok || !body.ok) throw new Error(body.error || "工程识别失败");
    detectedCandidates = body.candidates || [];
    projectCandidates.innerHTML = detectedCandidates.length
      ? detectedCandidates.map((candidate, index) => `
        <label class="candidate-item">
          <input type="radio" name="projectCandidate" value="${index}" ${index === 0 ? "checked" : ""} />
          <span><strong>${escapeHtml(candidate.name)}</strong><small>${escapeHtml(candidate.platform.toUpperCase())} · ${escapeHtml(candidate.path)} · ${candidate.targets.length} 个目标</small></span>
        </label>`).join("")
      : '<p class="empty-state">未发现 Android Application 工程或带共享 Scheme 的 iOS 工程。</p>';
    newProjectName.value = detectedCandidates[0]?.name || "";
    syncCandidateSchemeControls();
    detectionResult.hidden = false;
  } finally {
    detectProjectButton.disabled = false;
    detectProjectButton.textContent = "识别当前目录";
  }
}

async function saveDetectedProject() {
  const selected = document.querySelector('input[name="projectCandidate"]:checked');
  const candidate = detectedCandidates[Number(selected?.value)];
  if (!candidate) return;
  setProjectDialogError();
  if (!defaultBuildScriptPath.value) {
    setProjectDialogError("请选择默认打包脚本");
    return;
  }
  const envPreview = validateBuildEnvPreviewForSave();
  if (!envPreview) return;
  const testScheme = candidate.platform === "ios" ? iosTestSchemeSelect.value : undefined;
  const productionScheme = candidate.platform === "ios" ? iosProductionSchemeSelect.value : undefined;
  if (candidate.platform === "ios" && (!testScheme || !productionScheme || testScheme === productionScheme)) {
    setProjectDialogError("请选择两个不同的测试 Scheme 和正式 Scheme");
    return;
  }
  saveProjectButton.disabled = true;
  try {
    const response = await fetch("/api/projects/save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        path: candidate.path,
        platform: candidate.platform,
        name: newProjectName.value.trim(),
        testScheme,
        productionScheme,
        buildScripts: {
          default: defaultBuildScriptPath.value,
          test: testBuildScriptPath.value,
          production: productionBuildScriptPath.value,
        },
        buildEnvText: customBuildEnv.value,
      }),
    });
    const body = await response.json();
    if (!response.ok || !body.ok) throw new Error(body.error || "保存工程失败");
    projectDialog.close();
    location.hash = "#/projects";
    await loadProjects();
    addLocalLog("success", `已新增工程：${body.project.name}；自定义脚本已配置；参数 ${envPreview.count} 个`);
  } catch (error) {
    setProjectDialogError("保存工程失败，请检查脚本和参数配置");
    addLocalLog("error", "保存工程失败，请检查新增工程表单");
  } finally {
    saveProjectButton.disabled = false;
  }
}

function setPlatform(platform) {
  activePlatform = platform;
  tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.platform === platform));
  androidPanel.classList.toggle("active", platform === "android");
  iosPanel.classList.toggle("active", platform === "ios");
  render({
    running: buildButton.disabled && buildButton.textContent === "正在运行",
    startedAt: startedAt.textContent === "--" ? null : new Date().toISOString(),
    command: targets[platform]?.command || scriptPath.textContent,
    targets,
    logs: visibleLogs,
  });
  renderProjectOptions();
}

function setIosBuildVariant(variant) {
  activeIosBuildVariant = variant;
  const matchingTarget = selectIosTarget(activeProject?.targets, variant);
  if (matchingTarget) {
    activeProjectTarget = matchingTarget.id;
    projectTargetSelect.value = activeProjectTarget;
  }
  activeProjectTarget = matchingTarget?.id || "";
  buildButton.disabled = buildRunning || !activeProjectTarget;
  render({
    running: buildButton.disabled && buildButton.textContent === "正在运行",
    startedAt: startedAt.textContent === "--" ? null : new Date().toISOString(),
    command: targets[activePlatform]?.command || scriptPath.textContent,
    targets,
    logs: visibleLogs,
  });
}

function setAndroidBuildVariant(variant) {
  activeAndroidBuildVariant = variant;
  androidGradleTask.textContent = `:${activeProjectTarget}:assemble${variant === "production" ? "Release" : "Debug"}`;
  render({
    running: buildButton.disabled && buildButton.textContent === "正在运行",
    startedAt: startedAt.textContent === "--" ? null : new Date().toISOString(),
    command: targets[activePlatform]?.command || scriptPath.textContent,
    targets,
    logs: visibleLogs,
  });
}

async function startBuild() {
  buildSubmissionPending = true;
  buildButton.disabled = true;
  visibleLogs = [
    {
      type: "meta",
      time: new Date().toISOString(),
      text: `已发送打包请求：${activeProject?.name || activePlatform} / ${activeProjectTarget}`,
    },
  ];
  render({ running: true, startedAt: new Date().toISOString(), command: scriptPath.textContent, logs: visibleLogs });

  try {
    const response = await fetch("/api/build", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        platform: activePlatform,
        projectId: activeProject?.id,
        projectTarget: activeProjectTarget,
        androidApp: activeAndroidApp,
        androidBuildVariant: activeAndroidBuildVariant,
        iosApp: activeIosApp,
        iosBuildVariant: activeIosBuildVariant,
        iosMarketingVersion: iosMarketingVersion.value.trim(),
        iosBuildNumber: iosBuildNumber.value.trim(),
      }),
    });
    if (!response.ok) {
      buildSubmissionPending = false;
      const body = await response.json().catch(() => ({}));
      visibleLogs = [
        ...visibleLogs,
        {
          type: "error",
          time: new Date().toISOString(),
          text: body.error || `请求失败：HTTP ${response.status}`,
        },
      ];
      render({ running: false, command: scriptPath.textContent, logs: visibleLogs });
    }
  } catch (error) {
    buildSubmissionPending = false;
    visibleLogs = [
      ...visibleLogs,
      {
        type: "error",
        time: new Date().toISOString(),
        text: `无法连接本地服务：${error.message}`,
      },
    ];
    render({ running: false, command: scriptPath.textContent, logs: visibleLogs });
  }
}

function isActiveGitRequest(requestContext) {
  return requestContext.projectId === (activeProject?.id || "")
    && requestContext.platform === activePlatform
    && requestContext.iosApp === activeIosApp
    && requestContext.appTarget === (activePlatform === "android" ? activeAndroidApp : activeIosApp);
}

function captureGitRequestContext() {
  return { projectId: activeProject?.id || "", platform: activePlatform, iosApp: activeIosApp, appTarget: activePlatform === "android" ? activeAndroidApp : activeIosApp };
}

async function loadGitStatus() {
  const requestContext = captureGitRequestContext();
  refreshGitButton.disabled = true;
  try {
    const params = new URLSearchParams(requestContext);
    const response = await fetch(`/api/git/status?${params}`);
    const body = await response.json();
    if (!isActiveGitRequest(requestContext)) return;
    if (!response.ok || !body.ok) {
      throw new Error(body.error || `HTTP ${response.status}`);
    }

    gitDirty = body.dirty;
    currentBranch.textContent = body.currentBranch;
    worktreeState.textContent = body.dirty ? "有未提交改动" : "干净";
    worktreeState.style.color = body.dirty ? "#b42318" : "#027a48";
    gitProject.textContent = body.projectDir;
    renderRecentCommits(body.recentCommits || []);
    const branchItems = [
      ...body.localBranches.map((branch) => ({ branch, source: "本地" })),
      ...body.remoteBranches.map((branch) => ({ branch, source: "远程" })),
    ];
    branchOptions.innerHTML = branchItems
      .map(({ branch, source }) => `<option label="${source}" value="${branch.replace(/[&<>"]/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
      })[char])}"></option>`)
      .join("");
    switchBranchButton.disabled = buildButton.disabled || gitDirty;
  } catch (error) {
    if (!isActiveGitRequest(requestContext)) return;
    gitDirty = true;
    currentBranch.textContent = "--";
    worktreeState.textContent = "读取失败";
    worktreeState.style.color = "#b42318";
    renderRecentCommits([]);
    addLocalLog("error", `读取 Git 状态失败：${error.message}`);
  } finally {
    if (isActiveGitRequest(requestContext)) refreshGitButton.disabled = false;
  }
}

async function switchBranch(event) {
  event.preventDefault();
  const branch = branchInput.value.trim();
  if (!branch) {
    addLocalLog("error", "请输入目标分支");
    return;
  }

  const requestContext = captureGitRequestContext();
  gitOperationRunning = true;
  backToProjectsButton.disabled = true;
  switchBranchButton.disabled = true;
  addLocalLog("meta", `已发送切换分支请求：${branch}`);
  try {
    const response = await fetch("/api/git/switch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ branch, platform: requestContext.platform, iosApp: requestContext.iosApp, projectId: requestContext.projectId }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.ok) {
      throw new Error(body.error || `HTTP ${response.status}`);
    }
    if (!isActiveGitRequest(requestContext)) return;
    branchInput.value = "";
    await loadGitStatus();
  } catch (error) {
    if (!isActiveGitRequest(requestContext)) return;
    addLocalLog("error", `切换分支失败：${error.message}`);
    await loadGitStatus();
  } finally {
    gitOperationRunning = false;
    if (isActiveGitRequest(requestContext)) {
      backToProjectsButton.disabled = buildRunning;
      switchBranchButton.disabled = buildRunning || gitDirty;
    }
  }
}

buildButton.addEventListener("click", startBuild);
iosVariantSelect.addEventListener("change", () => setIosBuildVariant(iosVariantSelect.value));
androidVariantSelect.addEventListener("change", () => setAndroidBuildVariant(androidVariantSelect.value));
projectCards.addEventListener("click", (event) => {
  const row = event.target.closest(".project-row");
  if (!row) return;
  location.hash = buildProjectHash(row.dataset.projectId, row.dataset.appTarget);
});
retryProjectsButton.addEventListener("click", () => loadProjects().catch(() => {}));
backToProjectsButton.addEventListener("click", navigateToProjects);
window.addEventListener("hashchange", renderRoute);
addProjectButton.addEventListener("click", async () => {
  resetCustomBuildForm();
  projectDialog.showModal();
  setProjectDialogError();
  await loadDirectory();
});
directoryList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-path]");
  if (!button) return;
  if (button.dataset.kind === "file" && activeScriptField) {
    const fields = { default: defaultBuildScriptPath, test: testBuildScriptPath, production: productionBuildScriptPath };
    fields[activeScriptField].value = button.dataset.path;
    closeScriptBrowser();
    return;
  }
  await loadDirectory(button.dataset.path);
});
browserParentButton.addEventListener("click", () => browserParentPath && loadDirectory(browserParentPath));
browserBackToProjectButton.addEventListener("click", closeScriptBrowser);
browserGoButton.addEventListener("click", () => {
  const directory = browserCurrentPath.value.trim();
  if (directory) loadDirectory(directory);
});
browserCurrentPath.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  browserGoButton.click();
});
detectProjectButton.addEventListener("click", () => detectCurrentDirectory().catch((error) => { setProjectDialogError(`工程识别失败：${error.message}`); addLocalLog("error", `工程识别失败：${error.message}`); }));
saveProjectButton.addEventListener("click", saveDetectedProject);
selectDefaultBuildScriptButton.addEventListener("click", () => openScriptBrowser("default"));
selectTestBuildScriptButton.addEventListener("click", () => openScriptBrowser("test"));
selectProductionBuildScriptButton.addEventListener("click", () => openScriptBrowser("production"));
clearDefaultBuildScriptButton.addEventListener("click", () => { defaultBuildScriptPath.value = ""; });
clearTestBuildScriptButton.addEventListener("click", () => { testBuildScriptPath.value = ""; });
clearProductionBuildScriptButton.addEventListener("click", () => { productionBuildScriptPath.value = ""; });
buildScriptGuide.addEventListener("toggle", () => {
  if (buildScriptGuide.open) loadBuildScriptExamples();
});
copyAndroidBuildScriptButton.addEventListener("click", () => copyBuildScriptExample(androidBuildScriptExample, copyAndroidBuildScriptButton));
copyIosBuildScriptButton.addEventListener("click", () => copyBuildScriptExample(iosBuildScriptExample, copyIosBuildScriptButton));
customBuildEnv.addEventListener("input", () => {
  renderBuildEnvMask(maskSensitiveBuildEnvText(customBuildEnv.value));
});
customBuildEnv.addEventListener("scroll", () => {
  customBuildEnvPreview.scrollTop = customBuildEnv.scrollTop;
  customBuildEnvPreview.scrollLeft = customBuildEnv.scrollLeft;
});
projectDialog.addEventListener("close", () => resetCustomBuildForm());
projectCandidates.addEventListener("change", (event) => {
  if (event.target.name === "projectCandidate") {
    resetCustomBuildForm();
    newProjectName.value = detectedCandidates[Number(event.target.value)]?.name || "";
    setProjectDialogError();
    syncCandidateSchemeControls();
  }
});
async function pullGitAndRefresh() {
  const requestContext = captureGitRequestContext();
  gitOperationRunning = true;
  backToProjectsButton.disabled = true;
  commitPopoverOpen = true;
  gitCommitPopover.classList.add("open");
  refreshGitButton.disabled = true;
  addLocalLog("meta", "正在执行 git pull --rebase...");
  try {
    const response = await fetch("/api/git/pull", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform: requestContext.platform, iosApp: requestContext.iosApp, projectId: requestContext.projectId }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.ok) throw new Error(body.error || `HTTP ${response.status}`);
    if (!isActiveGitRequest(requestContext)) return;
    addLocalLog("success", `Git Pull 完成：${body.branch || currentBranch.textContent}`);
    await loadGitStatus();
  } catch (error) {
    if (!isActiveGitRequest(requestContext)) return;
    addLocalLog("error", `Git Pull 失败：${error.message}`);
  } finally {
    gitOperationRunning = false;
    if (isActiveGitRequest(requestContext)) {
      refreshGitButton.disabled = false;
      backToProjectsButton.disabled = buildRunning;
    }
  }
}
document.querySelectorAll("[data-scroll-target]").forEach((button) => button.addEventListener("click", () => {
  document.getElementById(button.dataset.scrollTarget)?.scrollIntoView({ behavior: "smooth", block: "start" });
}));
refreshGitButton.addEventListener("click", pullGitAndRefresh);
document.addEventListener("click", (event) => {
  if (gitCommitPopover.contains(event.target)) return;
  commitPopoverOpen = false;
  gitCommitPopover.classList.remove("open");
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  commitPopoverOpen = false;
  gitCommitPopover.classList.remove("open");
  refreshGitButton.blur();
});
switchBranchForm.addEventListener("submit", switchBranch);
clearButton.addEventListener("click", () => {
  visibleLogs = [];
  render({
    running: buildButton.disabled,
    startedAt: startedAt.textContent === "--" ? null : new Date().toISOString(),
    command: scriptPath.textContent,
    logs: visibleLogs,
  });
});
autoScrollToggle.addEventListener("click", () => {
  autoScrollEnabled = !autoScrollEnabled;
  autoScrollToggle.classList.toggle("active", autoScrollEnabled);
  autoScrollToggle.setAttribute("aria-pressed", String(autoScrollEnabled));
  if (autoScrollEnabled) logOutput.scrollTop = logOutput.scrollHeight;
});
errorFilterButton.addEventListener("click", () => {
  errorFilterEnabled = !errorFilterEnabled;
  errorFilterButton.classList.toggle("active", errorFilterEnabled);
  errorFilterButton.setAttribute("aria-pressed", String(errorFilterEnabled));
  renderLogs(visibleLogs);
});

const events = new EventSource("/api/events");
events.addEventListener("message", (event) => {
  queueSnapshot(JSON.parse(event.data));
});
events.addEventListener("error", () => {
  visibleLogs = [
    ...visibleLogs,
    {
      type: "error",
      time: new Date().toISOString(),
      text: "日志连接已断开，请确认 npm run dev 仍在运行，并通过 http://127.0.0.1:4173 访问页面",
    },
  ];
  render({ running: buildRunning, command: scriptPath.textContent, logs: visibleLogs });
});

fetch("/api/status")
  .then((response) => response.json())
  .then(render)
  .catch(() => {
    visibleLogs = [{
      type: "error",
      time: new Date().toISOString(),
      text: "无法连接本地服务",
    }];
    render({ running: false, command: "--", logs: visibleLogs });
  });

loadProjects().catch(() => {});
