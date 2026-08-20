import assert from "node:assert/strict";
import test from "node:test";

import {
  buildProjectHash,
  expandBuildApps,
  parseProjectHash,
  resolveBuildApp,
  selectIosTarget,
  shouldApplySnapshot,
  resolveRunningBuildIdentity,
} from "../public/project-routing.js";

test("selects iOS schemes only through explicit variants", () => {
  const targets = [
    { id: "ClassroomDev", label: "Dev", variant: "test" },
    { id: "ClassroomStore", label: "Store", variant: "production" },
  ];
  assert.equal(selectIosTarget(targets, "test")?.id, "ClassroomDev");
  assert.equal(selectIosTarget(targets, "production")?.id, "ClassroomStore");
  assert.equal(selectIosTarget([{ id: "OnlyScheme", label: "Only" }], "test"), null);
});

test("rejects stale snapshots by monotonic state revision", () => {
  assert.equal(shouldApplySnapshot(5, { sequence: 4 }), false);
  assert.equal(shouldApplySnapshot(5, { sequence: 5 }), false);
  assert.equal(shouldApplySnapshot(5, { sequence: 6 }), true);
});

test("restores the exact running iOS production scheme and variant", () => {
  const project = { platform: "ios", targets: [
    { id: "AppDev", variant: "test" },
    { id: "AppStore", variant: "production" },
  ] };
  assert.deepEqual(resolveRunningBuildIdentity(project, {
    projectTarget: "AppStore", appTarget: "teacher",
  }), { projectTarget: "AppStore", appTarget: "teacher", variant: "production" });
});

test("restores the exact running Android target", () => {
  const project = { platform: "android", targets: [{ id: "student" }, { id: "teacher" }] };
  assert.deepEqual(resolveRunningBuildIdentity(project, {
    projectTarget: "teacher", appTarget: "teacher",
  }), { projectTarget: "teacher", appTarget: "teacher", variant: null });
});

test("expands every Android target into a student or teacher card", () => {
  const apps = expandBuildApps([{
    id: "default-android",
    name: "WhiteBoardOnline Android",
    platform: "android",
    path: "/work/android",
    targets: [
      { id: "student", label: "学生端" },
      { id: "teacher", label: "老师端" },
    ],
  }]);

  assert.deepEqual(apps, [
    {
      key: "default-android:student",
      projectId: "default-android",
      platform: "android",
      appTarget: "student",
      name: "WhiteBoardOnline Android · 学生端",
      projectName: "WhiteBoardOnline Android",
      path: "/work/android",
      targetSummary: "学生端",
    },
    {
      key: "default-android:teacher",
      projectId: "default-android",
      platform: "android",
      appTarget: "teacher",
      name: "WhiteBoardOnline Android · 老师端",
      projectName: "WhiteBoardOnline Android",
      path: "/work/android",
      targetSummary: "老师端",
    },
  ]);
});

test("creates one student and one teacher card for the built-in iOS projects", () => {
  const apps = expandBuildApps([
    {
      id: "default-ios-student",
      name: "ArtVideoWB iOS 学生端",
      platform: "ios",
      path: "/work/student-ios",
      builtIn: true,
      targets: [{ id: "StudentTest", label: "测试" }, { id: "Student", label: "正式" }],
    },
    {
      id: "default-ios-teacher",
      name: "ArtVideoWB iOS 老师端",
      platform: "ios",
      path: "/work/teacher-ios",
      builtIn: true,
      targets: [{ id: "TeacherTest", label: "测试" }, { id: "Teacher", label: "正式" }],
    },
  ]);

  assert.equal(apps.length, 2);
  assert.deepEqual(apps.map(({ appTarget, name, targetSummary }) => ({ appTarget, name, targetSummary })), [
    { appTarget: "student", name: "ArtVideoWB iOS 学生端", targetSummary: "测试 / 正式" },
    { appTarget: "teacher", name: "ArtVideoWB iOS 老师端", targetSummary: "测试 / 正式" },
  ]);
});

test("infers app for an unrecognized added iOS project", () => {
  const [app] = expandBuildApps([{
    id: "ios-other",
    name: "课堂",
    platform: "ios",
    path: "/work/classroom",
    targets: [],
  }]);

  assert.equal(app.appTarget, "app");
});

test("round trips project hashes containing spaces and Unicode", () => {
  const hash = buildProjectHash("项目 alpha", "老师 端");
  assert.equal(hash, "#/project/%E9%A1%B9%E7%9B%AE%20alpha/%E8%80%81%E5%B8%88%20%E7%AB%AF");
  assert.deepEqual(parseProjectHash(hash), {
    view: "project",
    projectId: "项目 alpha",
    appTarget: "老师 端",
  });
});

test("parses empty and projects hashes as the projects view", () => {
  assert.deepEqual(parseProjectHash(""), { view: "projects" });
  assert.deepEqual(parseProjectHash("#/projects"), { view: "projects" });
});

test("returns invalid for malformed or unrecognized hashes without throwing", () => {
  for (const hash of ["#/unknown", "#/project/only-one", "#/project/%E0%A4%A/app", "#/project/a/b/extra"]) {
    assert.doesNotThrow(() => parseProjectHash(hash));
    assert.deepEqual(parseProjectHash(hash), { view: "invalid" });
  }
});

test("resolves a matching app and returns null for a missing project", () => {
  const apps = expandBuildApps([{
    id: "android-one",
    name: "Android",
    platform: "android",
    path: "/work/android",
    targets: [{ id: "student", label: "学生端" }],
  }]);

  assert.equal(resolveBuildApp(apps, { view: "project", projectId: "android-one", appTarget: "student" }), apps[0]);
  assert.equal(resolveBuildApp(apps, { view: "project", projectId: "missing", appTarget: "student" }), null);
  assert.equal(resolveBuildApp(apps, { view: "projects" }), null);
});
