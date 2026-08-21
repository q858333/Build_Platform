import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const css = await readFile(new URL("../public/styles.css", import.meta.url), "utf8");
const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const server = await readFile(new URL("../server.mjs", import.meta.url), "utf8");

function evaluateNamedFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `缺少 ${name}`);
  const bodyStart = source.indexOf("{", start);
  let depth = 0;
  for (let index = bodyStart; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    if (source[index] === "}") depth -= 1;
    if (depth === 0) return Function(`return (${source.slice(start, index + 1)})`)();
  }
  throw new Error(`${name} 函数未闭合`);
}

const existingIds = [
  "buildButton", "clearButton", "statusText", "startedAt", "scriptPath",
  "logOutput", "refreshGitButton", "switchBranchForm", "switchBranchButton",
  "branchInput", "branchOptions", "currentBranch", "worktreeState", "gitProject",
  "androidTab", "iosTab", "androidPanel", "iosPanel", "iosVariantSelect",
  "iosMarketingVersion", "iosBuildNumber", "androidVariantSelect", "androidGradleTask",
  "projectSelect", "projectTargetSelect", "selectedProjectPath", "addProjectButton",
  "projectDialog", "browserParentButton", "browserCurrentPath", "browserGoButton", "browserBackToProjectButton", "detectProjectButton",
  "directoryList", "detectionResult", "projectCandidates", "newProjectName",
  "saveProjectButton", "pgyerResult", "pgyerDownloadLink", "pgyerQrCode",
];

const customBuildIds = [
  "defaultBuildScriptPath", "testBuildScriptPath", "productionBuildScriptPath",
  "selectDefaultBuildScriptButton", "selectTestBuildScriptButton", "selectProductionBuildScriptButton",
  "clearDefaultBuildScriptButton", "clearTestBuildScriptButton", "clearProductionBuildScriptButton",
  "customBuildEnv", "buildParameterReference",
  "customBuildEnvPreview",
];

const buildGuideIds = [
  "buildScriptGuide", "buildScriptGuideStatus", "androidBuildScriptExample", "iosBuildScriptExample",
  "copyAndroidBuildScriptButton", "copyIosBuildScriptButton",
];

const standardBuildVariables = [
  "BUILD_PLATFORM", "BUILD_ENV", "BUILD_PROJECT_ID", "BUILD_PROJECT_NAME", "BUILD_PROJECT_DIR",
  "BUILD_GIT_ROOT", "BUILD_TARGET", "BUILD_APP_TARGET", "BUILD_OUTPUT_DIR",
  "BUILD_MARKETING_VERSION", "BUILD_NUMBER", "PGYER_API_KEY",
];

const androidCompatibilityVariables = [
  "ANDROID_PROJECT_DIR_OVERRIDE", "ANDROID_MODULE", "ANDROID_APP", "ANDROID_BUILD_VARIANT",
];

const iosCompatibilityVariables = [
  "IOS_PROJECT_DIR_OVERRIDE", "IOS_SCHEME_OVERRIDE", "IOS_APP", "IOS_BUILD_VARIANT",
  "IOS_RUN_POD_INSTALL", "IOS_MARKETING_VERSION", "IOS_BUILD_NUMBER",
];

test("保留现有交互依赖的 DOM 元素", () => {
  for (const id of existingIds) {
    assert.match(html, new RegExp(`id=["']${id}["']`), `缺少 #${id}`);
  }
});

test("提供控制台布局和日志工具所需元素", () => {
  for (const id of ["appSidebar", "buildPipeline", "autoScrollToggle", "errorFilterButton"]) {
    assert.match(html, new RegExp(`id=["']${id}["']`), `缺少 #${id}`);
  }
});

test("页面不依赖远程字体、脚本或样式", () => {
  assert.doesNotMatch(html, /<(?:script|link)[^>]+(?:src|href)=["']https?:\/\//i);
});

test("提供控制台组件和键盘焦点样式", () => {
  for (const selector of [".app-sidebar", ".pipeline-step", ".status-badge", ":focus-visible"]) {
    assert.ok(css.includes(selector), `缺少样式 ${selector}`);
  }
});

test("提供项目首页和项目打包页两级视图", () => {
  for (const id of [
    "projectHomeView", "projectCards", "projectHomeMessage", "retryProjectsButton",
    "buildDetailView", "backToProjectsButton", "detailProjectName", "detailPlatformBadge",
  ]) {
    assert.match(html, new RegExp(`id=["']${id}["']`), `缺少 #${id}`);
  }

  assert.ok(html.indexOf('id="projectHomeView"') < html.indexOf('id="buildDetailView"'), "项目首页应位于打包页之前");
  assert.doesNotMatch(html.match(/<[^>]+id=["']projectHomeView["'][^>]*>/)?.[0] || "", /\shidden(?:\s|>|=)/, "项目首页初始应可见");
  assert.match(html.match(/<[^>]+id=["']buildDetailView["'][^>]*>/)?.[0] || "", /\shidden(?:\s|>|=)/, "打包页初始应隐藏");
  assert.match(html, /<h1[^>]*>可打包项目<\/h1>/);

  const homeSource = html.slice(html.indexOf('id="projectHomeView"'), html.indexOf('id="buildDetailView"'));
  for (const id of ["projectCards", "projectHomeMessage", "retryProjectsButton", "addProjectButton"]) {
    assert.match(homeSource, new RegExp(`id=["']${id}["']`), `#${id} 应位于项目首页`);
  }

  const detailSource = html.slice(html.indexOf('id="buildDetailView"'), html.indexOf('<dialog id="projectDialog"'));
  for (const id of ["backToProjectsButton", "detailProjectName", "detailPlatformBadge", ...existingIds.filter((id) => !["addProjectButton", "projectDialog", "browserParentButton", "browserCurrentPath", "browserGoButton", "browserBackToProjectButton", "detectProjectButton", "directoryList", "detectionResult", "projectCandidates", "newProjectName", "saveProjectButton"].includes(id))]) {
    assert.match(detailSource, new RegExp(`id=["']${id}["']`), `#${id} 应位于项目打包页`);
  }
});

test("所有保留与新增 ID 均只出现一次", () => {
  for (const id of [...existingIds, ...customBuildIds, ...buildGuideIds, "projectHomeView", "projectCards", "projectHomeMessage", "retryProjectsButton", "buildDetailView", "backToProjectsButton", "detailProjectName", "detailPlatformBadge"]) {
    assert.equal(html.match(new RegExp(`id=["']${id}["']`, "g"))?.length, 1, `#${id} 应只出现一次`);
  }
});

test("新增工程提供只读脚本路径、原生选择和独立清除控件", () => {
  for (const id of customBuildIds) assert.match(html, new RegExp(`id=["']${id}["']`), `缺少 #${id}`);
  for (const id of ["defaultBuildScriptPath", "testBuildScriptPath", "productionBuildScriptPath"]) {
    assert.match(html.match(new RegExp(`<input[^>]+id=["']${id}["'][^>]*>`))?.[0] || "", /\sreadonly(?:\s|>|=)/);
    assert.match(html, new RegExp(`<label[^>]+for=["']${id}["']`));
  }
  for (const id of customBuildIds.filter((id) => /Button$/.test(id))) {
    const button = html.match(new RegExp(`<button[^>]+id=["']${id}["'][^>]*>`))?.[0] || "";
    assert.match(button, /type=["']button["']/);
    const field = /Default/.test(id) ? "默认" : /Test/.test(id) ? "测试" : "正式";
    assert.match(button, new RegExp(`aria-label=["'][^"']*${field}[^"']*["']`), `#${id} 缺少字段特定名称`);
  }
  assert.match(html, /默认打包脚本[\s\S]*?必填/);
  assert.match(html, /测试脚本覆盖[\s\S]*?可选/);
  assert.match(html, /正式脚本覆盖[\s\S]*?可选/);
});

test("参数清单使用 details 分组列出全部变量和执行规则", () => {
  const details = html.match(/<details[^>]+id=["']buildParameterReference["'][^>]*>[\s\S]*?<\/details>/)?.[0] || "";
  assert.ok(details, "参数清单必须是 details");
  for (const group of ["通用", "Android兼容", "iOS兼容"]) assert.ok(details.includes(group), `缺少 ${group} 分组`);
  for (const name of [...standardBuildVariables, ...androidCompatibilityVariables, ...iosCompatibilityVariables]) {
    assert.ok(details.includes(name), `参数清单缺少 ${name}`);
  }
  assert.match(details, /测试[\s\S]*?默认[\s\S]*?正式[\s\S]*?默认/);
  assert.match(details, /\/bin\/bash/);
  assert.match(details, /BUILD_PLATFORM[\s\S]*?android[\s\S]*?ios/);
  assert.match(details, /BUILD_OUTPUT_DIR[\s\S]*?APK[\s\S]*?IPA/);
  assert.match(details, /PGYER_API_KEY[\s\S]*?敏感/);
  assert.match(details, /IOS_RUN_POD_INSTALL[\s\S]*?pod install/);
  assert.match(details, /<dl[^>]+class="build-parameter-list"/);
});

test("新增工程弹窗内可展开说明与两个规范示例", () => {
  const dialog = html.slice(html.indexOf('<dialog id="projectDialog"'), html.indexOf("</dialog>"));
  assert.match(dialog, /<details[^>]+id="buildScriptGuide"/);
  assert.match(dialog, /查看说明与示例/);
  assert.match(dialog, /脚本优先级/);
  assert.match(dialog, /自定义参数/);
  assert.match(dialog, /id="androidBuildScriptExample"/);
  assert.match(dialog, /id="iosBuildScriptExample"/);
  assert.match(dialog, /id="copyAndroidBuildScriptButton"[^>]+type="button"/);
  assert.match(dialog, /id="copyIosBuildScriptButton"[^>]+type="button"/);
});

test("示例在首次展开时懒加载且支持复制与安全状态提示", () => {
  assert.match(server, /GET["']\s*&&\s*requestUrl\.pathname\s*===\s*["']\/api\/build-script-examples/);
  assert.match(app, /fetch\(["']\/api\/build-script-examples["']\)/);
  assert.match(app, /buildScriptGuide\.addEventListener\(["']toggle["']/);
  assert.match(app, /navigator\.clipboard\.writeText/);
  assert.match(app, /copyAndroidBuildScriptButton/);
  assert.match(app, /copyIosBuildScriptButton/);
  assert.match(app, /复制成功/);
  assert.match(app, /示例加载失败/);
  assert.doesNotMatch(app, /innerHTML\s*=\s*(?:body|examples)\./, "示例代码必须使用 textContent 渲染");
});

test("自定义参数使用 KEY=VALUE 多行等宽输入且移动端脚本行堆叠", () => {
  const textarea = html.match(/<textarea[^>]+id=["']customBuildEnv["'][^>]*>/)?.[0] || "";
  assert.match(textarea, /placeholder=["'][^"']*KEY=VALUE/);
  assert.match(css, /#customBuildEnv[^\{]*\{[^}]*font:[^}]*monospace/s);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?\.script-path-row\s*\{[^}]*grid-template-columns:\s*1fr/s);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?\.script-path-row button\s*\{[^}]*min-height:\s*44px/s);
});

test("敏感自定义参数按值字符视觉掩码且不改变其他文本", () => {
  const maskSensitiveBuildEnvText = evaluateNamedFunction(app, "maskSensitiveBuildEnvText");
  assert.equal(maskSensitiveBuildEnvText("API_KEY=abc"), "API_KEY=•••");
  assert.equal(maskSensitiveBuildEnvText("TOKEN_ENDPOINT=https://a=b"), "TOKEN_ENDPOINT=•••••••••••");
  assert.equal(maskSensitiveBuildEnvText("CLIENT_SECRET=密🔐"), "CLIENT_SECRET=••");
  assert.equal(maskSensitiveBuildEnvText("PASSWORD=hunter2"), "PASSWORD=•••••••");
  assert.equal(maskSensitiveBuildEnvText("API_HOST=https://a=b"), "API_HOST=https://a=b");
  assert.equal(maskSensitiveBuildEnvText("EMPTY_TOKEN="), "EMPTY_TOKEN=");
  assert.equal(maskSensitiveBuildEnvText("FLAG=on\r\nAPI_KEY=密钥\n"), "FLAG=on\r\nAPI_KEY=••\n");
});

test("自定义参数 overlay 保留真实 textarea 并提供隐藏预览层", () => {
  const editor = html.match(/<div[^>]+class=["'][^"']*build-env-editor[^"']*["'][^>]*>[\s\S]*?<\/div>/)?.[0] || "";
  assert.match(editor, /<textarea[^>]+id=["']customBuildEnv["']/);
  assert.match(editor, /<pre[^>]+id=["']customBuildEnvPreview["'][^>]+aria-hidden=["']true["']/);
  assert.doesNotMatch(editor.match(/<textarea[^>]+id=["']customBuildEnv["'][^>]*>/)?.[0] || "", /aria-hidden/);
  assert.match(css, /\.build-env-editor\s*\{[^}]*position:\s*relative/s);
  assert.match(css, /#customBuildEnvPreview\s*\{[^}]*white-space:\s*pre-wrap/s);
  assert.match(css, /\.build-env-editor\.has-sensitive\s+#customBuildEnv\s*\{[^}]*color:\s*transparent[^}]*caret-color:/s);
  assert.match(css, /\.build-env-editor\.has-sensitive\s+#customBuildEnvPreview\s*\{[^}]*display:\s*block/s);
});

test("输入更新遮罩与敏感态、同步滚动且 reset 清理预览", () => {
  assert.match(app, /const\s+customBuildEnvPreview\s*=\s*document\.querySelector\(["']#customBuildEnvPreview["']\)/);
  const maskRenderSource = app.slice(app.indexOf("function renderBuildEnvMask("), app.indexOf("function parseBuildEnvPreview("));
  assert.match(maskRenderSource, /customBuildEnvPreview\.textContent[\s\S]*?classList\.toggle\(["']has-sensitive["']/);
  assert.match(app, /customBuildEnv\.addEventListener\(["']input["'][\s\S]*?renderBuildEnvMask\(maskSensitiveBuildEnvText\(customBuildEnv\.value\)\)/);
  assert.match(app, /customBuildEnv\.addEventListener\(["']scroll["'][\s\S]*?customBuildEnvPreview\.scrollTop\s*=\s*customBuildEnv\.scrollTop[\s\S]*?scrollLeft/);
  const resetSource = app.slice(app.indexOf("function resetCustomBuildForm("), app.indexOf("function parseBuildEnvPreview("));
  assert.match(resetSource, /customBuildEnvPreview\.textContent\s*=\s*["']{2}/);
  assert.match(resetSource, /classList\.remove\(["']has-sensitive["']\)/);
});

test("自定义参数预览按首个等号解析并报告行号、重复与保留名", () => {
  const parseBuildEnvPreview = evaluateNamedFunction(app, "parseBuildEnvPreview");
  assert.deepEqual(parseBuildEnvPreview("\nAPI_HOST=https://example.test/a=b\nFLAG=on\n"), {
    values: { API_HOST: "https://example.test/a=b", FLAG: "on" }, count: 2,
  });
  assert.throws(() => parseBuildEnvPreview("lower=value"), /第 1 行/);
  assert.throws(() => parseBuildEnvPreview("GOOD=1\nGOOD=2"), /第 2 行.*重复/);
  for (const key of [...standardBuildVariables, ...androidCompatibilityVariables, ...iosCompatibilityVariables, "PATH", "HOME", "SHELL", "PWD", "NODE_OPTIONS"]) {
    assert.throws(() => parseBuildEnvPreview(`${key}=blocked`), /第 1 行.*保留/);
  }
});

test("脚本浏览模式使用 files 端点，目录导航而文件选择不触发工程识别", () => {
  assert.match(app, /let\s+browserMode\s*=\s*["']project["']/);
  assert.match(app, /let\s+activeScriptField\s*=\s*null/);
  const loadSource = app.slice(app.indexOf("async function loadDirectory("), app.indexOf("function setProjectDialogError("));
  assert.match(loadSource, /request\.mode\s*===\s*["']script["'][\s\S]*?\/api\/fs\/files/);
  assert.match(loadSource, /extension["']?\s*[:,]\s*["']\.sh["']/);
  const clickSource = app.slice(app.indexOf('directoryList.addEventListener("click"'), app.indexOf("browserParentButton.addEventListener"));
  assert.match(clickSource, /dataset\.kind\s*===\s*["']file["'][\s\S]*?activeScriptField/);
  assert.match(clickSource, /dataset\.kind\s*===\s*["']file["'][\s\S]*?closeScriptBrowser\(\)/);
  const fileBranch = clickSource.slice(clickSource.indexOf('dataset.kind === "file"'));
  assert.doesNotMatch(fileBranch, /detectCurrentDirectory\(/);
  assert.match(clickSource, /loadDirectory\(button\.dataset\.path\)/);
  assert.match(loadSource, /request\.mode\s*===\s*["']script["']\s*\?\s*body\.directories/);
});

test("脚本浏览可返回工程配置并保留识别结果", () => {
  assert.match(html, /id=["']browserBackToProjectButton["'][^>]*hidden/);
  const closeSource = app.slice(app.indexOf("function closeScriptBrowser("), app.indexOf("function syncCandidateSchemeControls("));
  assert.match(closeSource, /browserMode\s*=\s*["']project["']/);
  assert.match(closeSource, /detectionResult\.hidden\s*=\s*false/);
  assert.match(closeSource, /candidate\?\.path/);
  assert.doesNotMatch(closeSource, /detectedCandidates\s*=\s*\[\]/);
  assert.match(app, /browserBackToProjectButton\.addEventListener\(["']click["'],\s*closeScriptBrowser\)/);
});

test("工程目录浏览在根层级直接展示允许访问的根目录", () => {
  const loadSource = app.slice(app.indexOf("async function loadDirectory("), app.indexOf("function setProjectDialogError("));
  assert.match(loadSource, /body\.current\s*\?\s*body\.directories\s*:\s*body\.roots/);
  assert.doesNotMatch(loadSource, /body\.directories\s*\|\|\s*body\.roots/);
});

test("工程目录支持手动输入绝对路径并通过按钮或回车前往", () => {
  assert.match(html, /<input[^>]+id=["']browserCurrentPath["'][^>]+placeholder=["'][^"']*绝对目录/);
  assert.match(html, /id=["']browserGoButton["']/);
  assert.match(app, /browserGoButton\.addEventListener\(["']click["'][\s\S]*?browserCurrentPath\.value\.trim\(\)[\s\S]*?loadDirectory\(directory\)/);
  assert.match(app, /browserCurrentPath\.addEventListener\(["']keydown["'][\s\S]*?event\.key\s*!==\s*["']Enter["'][\s\S]*?browserGoButton\.click\(\)/);
  assert.match(app, /const currentPath\s*=\s*browserCurrentPath\.value\.trim\(\)/);
});

test("浏览请求只接受 generation、模式和脚本字段均匹配的响应", () => {
  const isActiveBrowserRequest = evaluateNamedFunction(app, "isActiveBrowserRequest");
  const current = { generation: 7, mode: "script", field: "test" };
  assert.equal(isActiveBrowserRequest({ generation: 7, mode: "script", field: "test" }, current), true);
  assert.equal(isActiveBrowserRequest({ generation: 6, mode: "script", field: "test" }, current), false, "旧 generation 必须失效");
  assert.equal(isActiveBrowserRequest({ generation: 7, mode: "project", field: "test" }, current), false, "旧模式必须失效");
  assert.equal(isActiveBrowserRequest({ generation: 7, mode: "script", field: "default" }, current), false, "旧字段必须失效");
  assert.equal(isActiveBrowserRequest({ generation: 7, mode: "project", field: null }, { generation: 7, mode: "project", field: null }), true);
});

test("浏览响应更新前校验请求快照且重置和文件选择使旧请求失效", () => {
  const loadSource = app.slice(app.indexOf("async function loadDirectory("), app.indexOf("function setProjectDialogError("));
  assert.match(loadSource, /const request\s*=\s*\{[\s\S]*?generation:[\s\S]*?mode:[\s\S]*?field:/);
  assert.match(loadSource, /await fetch[\s\S]*?isActiveBrowserRequest\(request,/);
  assert.match(loadSource, /await response\.json\(\)[\s\S]*?isActiveBrowserRequest\(request,/);
  assert.match(loadSource, /request\.mode\s*===\s*["']script["']/);
  assert.doesNotMatch(loadSource.slice(loadSource.indexOf("await fetch")), /browserMode\s*===/);
  const resetSource = app.slice(app.indexOf("function resetCustomBuildForm("), app.indexOf("function parseBuildEnvPreview("));
  assert.match(resetSource, /browserRequestGeneration\s*\+=\s*1/);
  const fileBranch = app.slice(app.indexOf('if (button.dataset.kind === "file"'), app.indexOf("browserParentButton.addEventListener"));
  assert.match(fileBranch, /closeScriptBrowser\(\)/);
  const closeSource = app.slice(app.indexOf("function closeScriptBrowser("), app.indexOf("function syncCandidateSchemeControls("));
  assert.match(closeSource, /browserRequestGeneration\s*\+=\s*1/);
});

test("脚本清除彼此独立且重置覆盖打开关闭和候选切换", () => {
  for (const [button, input] of [
    ["clearDefaultBuildScriptButton", "defaultBuildScriptPath"],
    ["clearTestBuildScriptButton", "testBuildScriptPath"],
    ["clearProductionBuildScriptButton", "productionBuildScriptPath"],
  ]) assert.match(app, new RegExp(`${button}\\.addEventListener\\([\\s\\S]*?${input}\\.value\\s*=\\s*["']{2}`));
  const resetSource = app.slice(app.indexOf("function resetCustomBuildForm("), app.indexOf("function parseBuildEnvPreview("));
  for (const input of ["defaultBuildScriptPath", "testBuildScriptPath", "productionBuildScriptPath", "customBuildEnv"]) {
    assert.match(resetSource, new RegExp(`${input}\\.value\\s*=\\s*["']{2}`));
  }
  assert.match(resetSource, /browserMode\s*=\s*["']project["']/);
  assert.match(resetSource, /activeScriptField\s*=\s*null/);
  assert.match(app, /addProjectButton\.addEventListener[\s\S]*?resetCustomBuildForm\(\)/);
  assert.match(app, /projectDialog\.addEventListener\(["']close["'][\s\S]*?resetCustomBuildForm\(\)/);
  assert.match(app, /projectCandidates\.addEventListener[\s\S]*?resetCustomBuildForm\(\)/);
});

test("保存发送精确脚本和原始参数文本且日志不含值或路径", () => {
  const saveSource = app.slice(app.indexOf("async function saveDetectedProject()"), app.indexOf("function setPlatform("));
  assert.match(saveSource, /if\s*\(!defaultBuildScriptPath\.value\)/);
  assert.match(app, /parseBuildEnvPreview\(customBuildEnv\.value\)/);
  assert.match(saveSource, /validateBuildEnvPreviewForSave\(\)/);
  assert.match(saveSource, /buildScripts:\s*\{\s*default:\s*defaultBuildScriptPath\.value,\s*test:\s*testBuildScriptPath\.value,\s*production:\s*productionBuildScriptPath\.value,?\s*\}/s);
  assert.match(saveSource, /buildEnvText:\s*customBuildEnv\.value/);
  assert.match(saveSource, /自定义脚本已配置/);
  assert.match(saveSource, /参数[^`]*\$\{envPreview\.count\}/);
  assert.doesNotMatch(saveSource, /\$\{customBuildEnv\.value\}|\$\{(?:default|test|production)BuildScriptPath\.value\}/);
});

test("脚本浏览与保存失败只使用固定安全文案", () => {
  const interactionSource = app.slice(app.indexOf('addProjectButton.addEventListener("click"'), app.indexOf("async function pullGitAndRefresh("));
  const browserSource = interactionSource.replace(/detectProjectButton\.addEventListener[^\n]+\n/, "");
  assert.doesNotMatch(browserSource, /addLocalLog\([^\n]*error\.message/);
  assert.doesNotMatch(browserSource, /setProjectDialogError\([^\n]*error\.message/);
  assert.match(app, /addLocalLog\(["']error["'],\s*["']读取目录失败，请检查允许访问的目录["']\)/);
  const saveSource = app.slice(app.indexOf("async function saveDetectedProject()"), app.indexOf("function setPlatform("));
  const saveCatch = saveSource.slice(saveSource.lastIndexOf("catch (error)"));
  assert.doesNotMatch(saveCatch, /error\.message/);
  assert.match(saveCatch, /setProjectDialogError\(["']保存工程失败，请检查脚本和参数配置["']\)/);
});

test("旧工程与平台切换控件以隐藏兼容控件保留", () => {
  for (const id of ["projectSelect", "projectTargetSelect", "androidTab", "iosTab"]) {
    const tag = html.match(new RegExp(`<[^>]+id=["']${id}["'][^>]*>`))?.[0] || "";
    assert.match(tag, /\shidden(?:\s|>|=)/, `#${id} 应隐藏`);
  }
});

test("提供项目列表、详情标题与首页状态样式", () => {
  for (const selector of [
    ".view[hidden]", ".project-list", ".project-list-header", ".project-row",
    ".project-row:hover", ".project-row:focus-visible", ".build-status", ".detail-breadcrumb",
    ".detail-project-heading", ".project-home-message.loading", ".project-home-message.empty",
    ".project-home-message.error",
  ]) {
    assert.ok(css.includes(selector), `缺少样式 ${selector}`);
  }
  assert.doesNotMatch(html, /class=["'][^"']*project-grid/);
  assert.doesNotMatch(css, /\.project-grid\b/);
  assert.match(html, /id="projectCards"\s+class="project-list"/);
  assert.match(css, /\.project-list-header\s*,\s*\.project-row\s*\{[^}]*grid-template-columns:/s);
  assert.match(css, /@media \(max-width: 900px\)[\s\S]*?\.project-list-(?:header|cell)/);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?\.project-row\s*\{[^}]*grid-template-columns:\s*1fr/);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?content:\s*attr\(data-label\)/);
});

test("提供平板和手机响应式断点", () => {
  assert.ok(css.includes("@media (max-width: 900px)"), "缺少 900px 断点");
  assert.ok(css.includes("@media (max-width: 640px)"), "缺少 640px 断点");
});

test("新增工程弹窗标题栏滚动时吸顶", () => {
  assert.match(css, /\.dialog-heading\s*\{[^}]*position:\s*sticky[^}]*top:\s*0[^}]*z-index:/s);
  assert.match(css, /\.dialog-heading\s*\{[^}]*background:\s*var\(--surface\)/s);
});

test("前端实现构建阶段和日志筛选状态", () => {
  for (const name of ["deriveBuildPhase", "renderPipeline", "autoScrollEnabled", "errorFilterEnabled"]) {
    assert.ok(app.includes(name), `缺少 ${name}`);
  }
  assert.match(app, /autoScrollToggle\.addEventListener/);
  assert.match(app, /errorFilterButton\.addEventListener/);
});

test("新构建会清除上一轮状态日志", () => {
  const startBuildSource = app.slice(app.indexOf("async function startBuild()"));
  const firstLogAssignment = startBuildSource.match(/visibleLogs\s*=\s*\[([\s\S]*?)\]/)?.[1] || "";
  assert.doesNotMatch(firstLogAssignment, /\.\.\.visibleLogs/);
});

test("刷新按钮提供最近三次提交气泡", () => {
  assert.match(html, /id=["']recentCommits["']/);
  assert.match(html, /id=["']gitCommitPopover["']/);
  assert.ok(css.includes(".commit-popover"), "缺少最近提交气泡样式");
  assert.ok(css.includes(":hover > .commit-popover"), "气泡不支持鼠标悬停");
  assert.ok(css.includes(":focus-within > .commit-popover"), "气泡不支持键盘聚焦");
  assert.ok(app.includes("renderRecentCommits"), "缺少最近提交渲染函数");
  assert.ok(app.includes("body.recentCommits"), "Git 状态未消费 recentCommits");
  assert.ok(app.includes("commitPopoverOpen"), "缺少移动端气泡状态");
});

test("Git 刷新按钮明确提示会执行 Pull Rebase", () => {
  assert.match(html, /id="refreshGitButton"[^>]+aria-label="[^"]*Pull Rebase/i);
});

test("项目首页路由导入纯函数并提供命名入口", () => {
  assert.match(app, /import\s*\{[^}]*expandBuildApps[^}]*buildProjectHash[^}]*parseProjectHash[^}]*resolveBuildApp[^}]*\}\s*from\s*["']\.\/project-routing\.js["']/s);
  for (const name of ["renderProjectHome", "activateBuildApp", "renderRoute", "navigateToProjects"]) {
    assert.match(app, new RegExp(`function\\s+${name}\\s*\\(`), `缺少 ${name}`);
  }
});

test("项目列表行使用单一原生按钮并通过 Hash 导航", () => {
  const rowTemplate = app.match(/<button[^>]+class="project-row"[\s\S]*?<\/button>/)?.[0] || "";
  assert.match(rowTemplate, /^<button[^>]+data-project-id=/s);
  assert.equal((rowTemplate.match(/<button\b/g) || []).length, 1, "项目行不得嵌套按钮");
  assert.match(app, /data-app-target=/);
  assert.match(app, /location\.hash\s*=\s*buildProjectHash\(/);
  assert.match(app, /分支读取失败/);
});

test("项目列表按平台分组并提供七列与移动标签", () => {
  for (const label of ["平台", "项目 / 应用", "Git 分支", "上次打包时间", "环境", "状态", "操作"]) {
    assert.ok(app.includes(label), `缺少列表列：${label}`);
  }
  assert.match(app, /class="project-list-header"/);
  assert.match(app, /class="project-group-heading"/);
  assert.match(app, /data-label="Git 分支"/);
  assert.match(app, /data-label="上次打包时间"/);
});

test("构建历史具备明确格式化与命名渲染函数", () => {
  for (const name of ["formatBuildHistory", "renderBuildHistory", "loadBuildHistory"]) {
    assert.match(app, new RegExp(`function\\s+${name}\\s*\\(`), `缺少 ${name}`);
  }
  const formatSource = app.slice(app.indexOf("function formatBuildHistory("), app.indexOf("function renderBuildHistory("));
  for (const status of ["running", "success", "failed", "never", "error"]) assert.ok(formatSource.includes(`"${status}"`));
  assert.match(formatSource, /record\.status === "running"\s*\?\s*record\.startedAt\s*:\s*record\.finishedAt/);
  assert.match(formatSource, /environment === "test"\s*\?\s*"测试"\s*:\s*"正式"/);
  assert.match(formatSource, /<time datetime=/);
  assert.match(formatSource, /从未打包/);
  assert.match(formatSource, /读取失败/);
});

test("首页历史读取独立更新并受 generation 保护", () => {
  const historySource = app.slice(app.indexOf("async function loadBuildHistory("), app.indexOf("function renderProjectHome("));
  assert.match(historySource, /fetch\(["']\/api\/build-history["']\)/);
  assert.match(historySource, /generation !== projectCardsGeneration/);
  assert.match(historySource, /renderBuildHistory\(/);
  assert.match(historySource, /catch[\s\S]*?renderBuildHistory\([^)]*["']error["']/);
  const homeSource = app.slice(app.indexOf("function renderProjectHome("), app.indexOf("function activateBuildApp("));
  assert.match(homeSource, /loadBuildHistory\(generation\)/);
  assert.match(homeSource, /读取中/);
});

test("historyRevision 仅在递增时刷新且不受首页可见性限制", () => {
  const isNewHistoryRevision = evaluateNamedFunction(app, "isNewHistoryRevision");
  assert.equal(isNewHistoryRevision(-1, { historyRevision: 0 }), true, "初始 status revision 应触发读取");
  assert.equal(isNewHistoryRevision(3, { historyRevision: 4 }), true, "更大 SSE revision 应触发读取");
  assert.equal(isNewHistoryRevision(4, { historyRevision: 4 }), false, "相同 revision 不应重复读取");
  assert.equal(isNewHistoryRevision(4, { historyRevision: 3 }), false, "旧 revision 不应读取");
  assert.equal(isNewHistoryRevision(4, {}), false, "缺少 revision 不应读取");

  const renderSource = app.slice(app.indexOf("function render(snapshot)"), app.indexOf("function queueSnapshot("));
  assert.match(app, /let\s+latestHistoryRevision\s*=\s*-1/);
  assert.match(renderSource, /isNewHistoryRevision\(latestHistoryRevision, snapshot\)/);
  assert.match(renderSource, /latestHistoryRevision\s*=\s*snapshot\.historyRevision[\s\S]*?loadBuildHistory\(projectCardsGeneration\)/);
  assert.doesNotMatch(renderSource, /previousBuildRunning/);
  const revisionBranch = renderSource.slice(renderSource.indexOf("isNewHistoryRevision"), renderSource.indexOf("if (buildSubmissionPending"));
  assert.doesNotMatch(revisionBranch, /projectHomeView\.hidden/, "隐藏首页时也必须刷新历史");

  const navigateSource = app.slice(app.indexOf("function navigateToProjects("), app.indexOf("function renderRoute("));
  assert.match(navigateSource, /renderRoute\(\)/);
  const routeSource = app.slice(app.indexOf("function renderRoute("), app.indexOf("function selectProject("));
  assert.match(routeSource, /route\.view === "projects"[\s\S]*?renderProjectHome\(\)/);
});

test("历史接口失败响应映射为全行读取失败", () => {
  const readBuildHistoryResponse = evaluateNamedFunction(app, "readBuildHistoryResponse");
  assert.equal(readBuildHistoryResponse(false, { ok: false, records: {} }), null, "HTTP 500 不得当作空历史");
  assert.equal(readBuildHistoryResponse(true, { ok: false, records: {} }), null, "ok:false 不得当作空历史");
  assert.deepEqual(readBuildHistoryResponse(true, { ok: true, records: {} }), {}, "合法空历史才表示从未打包");
  const historySource = app.slice(app.indexOf("async function loadBuildHistory("), app.indexOf("function renderProjectHome("));
  assert.match(historySource, /readBuildHistoryResponse\(response\.ok, body\)/);
  assert.match(historySource, /records === null[\s\S]*?renderBuildHistory\(\{\}, "error"\)/);
});

test("项目路由响应 Hash 变化、返回和无效项目", () => {
  assert.match(app, /addEventListener\(["']hashchange["'],\s*renderRoute\)/);
  assert.match(app, /backToProjectsButton\.addEventListener\(["']click["'],\s*navigateToProjects\)/);
  assert.match(app, /项目不存在或已被移除/);
});

test("构建快照同步导航保护状态并禁用返回按钮", () => {
  assert.match(app, /let\s+buildRunning\s*=\s*false/);
  const renderSource = app.slice(app.indexOf("function render(snapshot)"), app.indexOf("function queueSnapshot("));
  assert.match(renderSource, /buildRunning\s*=\s*Boolean\(snapshot\.running\)/);
  assert.match(renderSource, /backToProjectsButton\.disabled\s*=\s*buildRunning/);
});

test("构建中导航保护恢复当前项目 Hash 并写入非阻塞提示", () => {
  const guardSource = app.slice(app.indexOf("function guardProjectNavigation("), app.indexOf("function navigateToProjects("));
  assert.match(guardSource, /!buildRunning\s*&&\s*!gitOperationRunning/);
  assert.match(guardSource, /if\s*\(currentProjectHash\)\s*location\.hash\s*=\s*currentProjectHash/);
  assert.match(guardSource, /addLocalLog\([^)]*["']构建进行中，无法切换项目["']/);
  assert.match(guardSource, /return false/);
  assert.doesNotMatch(guardSource, /\b(?:alert|confirm)\s*\(/);
});

test("返回和 Hash 路由都先经过构建导航保护", () => {
  const navigateSource = app.slice(app.indexOf("function navigateToProjects("), app.indexOf("function renderRoute("));
  const routeSource = app.slice(app.indexOf("function renderRoute("), app.indexOf("function selectProject("));
  assert.match(navigateSource, /guardProjectNavigation\(["']#\/projects["']\)/);
  assert.match(routeSource, /guardProjectNavigation\(location\.hash\)/);
  assert.ok(routeSource.indexOf("guardProjectNavigation(location.hash)") < routeSource.indexOf("parseProjectHash(location.hash)"), "应在解析变更 Hash 前保护导航");
});

test("日志流断线只追加错误并保留最后已知构建状态", () => {
  const eventSourceError = app.slice(
    app.indexOf('events.addEventListener("error"'),
    app.indexOf('fetch("/api/status")'),
  );
  assert.match(eventSourceError, /visibleLogs\s*=\s*\[\s*\.\.\.visibleLogs,/);
  assert.match(eventSourceError, /日志连接已断开/);
  assert.match(eventSourceError, /render\(\{\s*running:\s*buildRunning,/);
  assert.doesNotMatch(eventSourceError, /running:\s*false/);
});

test("新增工程成功后关闭弹窗、回首页、重载项目并记录成功", () => {
  const saveSource = app.slice(app.indexOf("async function saveDetectedProject()"), app.indexOf("function setPlatform("));
  const closeIndex = saveSource.indexOf("projectDialog.close()");
  const navigateIndex = saveSource.indexOf('location.hash = "#/projects"');
  const reloadIndex = saveSource.indexOf("await loadProjects()");
  const logIndex = saveSource.indexOf("已新增工程：");
  assert.ok(closeIndex >= 0 && closeIndex < navigateIndex, "保存成功后应先关闭弹窗");
  assert.ok(navigateIndex < reloadIndex && reloadIndex < logIndex, "应回首页后重载项目再记录成功");
  assert.doesNotMatch(saveSource, /activePlatform\s*=|tabs\.forEach|androidPanel\.classList|iosPanel\.classList|loadProjects\([^)]*body\.project\.id/);

  const catchSource = saveSource.slice(saveSource.indexOf("catch (error)"));
  assert.match(catchSource, /保存工程失败/);
  assert.doesNotMatch(catchSource, /projectDialog\.close\(\)/);
});

test("详情页不再绑定平台和项目切换监听器", () => {
  assert.doesNotMatch(app, /tabs\.forEach\([\s\S]*?addEventListener\(["']click["'][\s\S]*?setPlatform/);
  assert.doesNotMatch(app, /projectSelect\.addEventListener\(["']change["']/);
  assert.doesNotMatch(app, /projectTargetSelect\.addEventListener\(["']change["']/);
});

test("Git 状态响应只写回发起请求时对应的有效项目", () => {
  const loadGitStatusSource = app.slice(
    app.indexOf("async function loadGitStatus("),
    app.indexOf("async function switchBranch("),
  );

  assert.match(loadGitStatusSource, /const requestContext\s*=\s*captureGitRequestContext\(\)/);
  assert.match(loadGitStatusSource, /await response\.json\(\);[\s\S]*?if \(!isActiveGitRequest\(requestContext\)\) return;[\s\S]*?gitDirty\s*=/);
  assert.match(loadGitStatusSource, /catch \(error\) \{\s*if \(!isActiveGitRequest\(requestContext\)\) return;[\s\S]*?gitDirty\s*=/);
  assert.match(loadGitStatusSource, /finally \{\s*if \(isActiveGitRequest\(requestContext\)\) refreshGitButton\.disabled = false;/);
});

test("详情页导航不覆盖 Hash 路由", () => {
  const detail = html.slice(html.indexOf('id="buildDetailView"'), html.indexOf('<dialog id="projectDialog"'));
  assert.doesNotMatch(detail, /href="#(?:build-config|buildPipeline|build-logs|project-config)"/);
  assert.match(app, /scrollIntoView/);
});

test("新增 iOS 工程要求明确选择测试与正式 Scheme 并显示错误", () => {
  for (const id of ["iosSchemeMapping", "iosTestSchemeSelect", "iosProductionSchemeSelect", "projectDialogError"]) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
  }
  assert.match(html, /id="projectDialogError"[^>]+aria-live="assertive"/);
  assert.match(app, /testScheme/);
  assert.match(app, /productionScheme/);
  assert.match(server, /mapIosSchemeVariants/);
});

test("服务端快照提供修订号和完整运行身份", () => {
  for (const field of ["sequence", "projectId", "projectTarget", "appTarget"]) {
    assert.match(server, new RegExp(`${field}(?:\s*:|,)`));
  }
  assert.match(app, /latestSnapshotSequence/);
  assert.match(app, /latestServerSnapshot/);
});

test("弹窗消息位于隐藏的识别结果容器之外", () => {
  const dialog = html.slice(html.indexOf('<dialog id="projectDialog"'), html.indexOf('</dialog>'));
  const messageIndex = dialog.indexOf('id="projectDialogError"');
  const detectionStart = dialog.indexOf('id="detectionResult"');
  const detectionEnd = dialog.indexOf('</section>', detectionStart);
  assert.ok(messageIndex >= 0 && !(messageIndex > detectionStart && messageIndex < detectionEnd));
});

test("Git 操作和卡片分支请求具有竞态保护", () => {
  assert.match(app, /gitOperationRunning/);
  assert.match(app, /projectCardsGeneration/);
  assert.match(app, /captureGitRequestContext/);
});
