# Task 1 Review: 路由与应用卡片模型

## Verdict

- Spec: PASS
- Quality: APPROVED

## A. 规格符合性

- PASS — 创建了 brief 指定的 `public/project-routing.js` 与 `tests/project-routing.test.mjs`，且实现未引入框架或远程依赖。
- PASS — 导出了全部四个必需接口：`expandBuildApps`、`buildProjectHash`、`parseProjectHash`、`resolveBuildApp`（`public/project-routing.js:12`, `public/project-routing.js:47`, `public/project-routing.js:51`, `public/project-routing.js:71`）。
- PASS — Android 每个 target 独立生成卡片，名称为 `${project.name} · ${target.label}`（`public/project-routing.js:16-26`）。
- PASS — iOS 每个项目只生成一张卡片，并将测试/正式 target 汇总而不拆卡（`public/project-routing.js:29-40`）。
- PASS — iOS app target 按名称与路径的组合进行不区分大小写的 `teacher` 推断；其余内置项目为 `student`，非内置项目为 `app`（`public/project-routing.js:5-10`）。
- PASS — Android 与 iOS 两条生成路径返回的对象均恰好包含 `BuildApp` 要求的八个字段（`public/project-routing.js:17-26`, `public/project-routing.js:31-40`）。
- PASS — 空 Hash 与项目列表 Hash 解析为 projects view；同时兼容浏览器 `location.hash` 形式与设计文档中的 `/#/...` 形式（`public/project-routing.js:51-57`）。
- PASS — 项目 Hash 构造对两个动态段使用 `encodeURIComponent`，解析使用 `decodeURIComponent`（`public/project-routing.js:47-48`, `public/project-routing.js:60-65`）。
- PASS — 不匹配、缺段、多段及错误百分号编码均返回 `{ view: "invalid" }`，不会因解码错误抛出（`public/project-routing.js:57-68`）。
- PASS — `resolveBuildApp` 同时匹配 `projectId` 与 `appTarget`，非项目路由或无匹配时返回 `null`（`public/project-routing.js:71-75`）。
- PASS — 测试覆盖 brief 明列的 Android 学生/老师展开、内置 iOS 学生/老师卡片、Unicode/空格 Hash 往返、无效 Hash 和缺失项目解析（`tests/project-routing.test.mjs:11-120`）。
- PASS — 报告包含状态、变更文件、红/绿测试证据、自审与 concerns；依据审查要求，本次未重复执行报告中的测试。

## B. 代码质量

实现短小、职责单一，路由正则严格限制段数，异常百分号编码受到捕获；没有发现安全问题、超范围实现或影响正确性的边界缺陷。对未知平台返回空列表是安全的降级行为（`public/project-routing.js:43`）。

### Critical

无。

### Important

无。

### Minor

1. iOS 测试只断言 `appTarget`、`name`、`targetSummary` 三个字段，没有像 Android 测试一样验证对象“恰好”具有八个必需字段。因此未来 iOS 分支误删字段或加入额外字段时，该测试不会发现（`tests/project-routing.test.mjs:67-71`）。当前实现本身符合要求，所以不影响批准结论。
2. Hash 列表测试仅覆盖 `""` 与 `"#/projects"`，没有直接覆盖 brief 原文形式 `"/#/projects"`，尽管实现已经显式支持该形式（`tests/project-routing.test.mjs:96-99`, `public/project-routing.js:52`）。这是测试完整性问题，不是实现缺陷。

## 结论

任务实现符合 brief，代码清晰且边界处理合理。上述两项均为非阻断的测试强化建议。
