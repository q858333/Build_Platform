function targetSummary(targets) {
  return targets.map((target) => target.label).join(" / ");
}

function inferIosAppTarget(project) {
  const identity = `${project.name ?? ""} ${project.path ?? ""}`.toLowerCase();
  if (identity.includes("teacher")) return "teacher";
  if (project.builtIn) return "student";
  return "app";
}

export function expandBuildApps(projects) {
  return projects.flatMap((project) => {
    const targets = Array.isArray(project.targets) ? project.targets : [];

    if (project.platform === "android") {
      return targets.map((target) => ({
        key: `${project.id}:${target.id}`,
        projectId: project.id,
        platform: project.platform,
        appTarget: target.id,
        name: `${project.name} · ${target.label}`,
        projectName: project.name,
        path: project.path,
        targetSummary: target.label,
      }));
    }

    if (project.platform === "ios") {
      const appTarget = inferIosAppTarget(project);
      return [{
        key: `${project.id}:${appTarget}`,
        projectId: project.id,
        platform: project.platform,
        appTarget,
        name: project.name,
        projectName: project.name,
        path: project.path,
        targetSummary: targetSummary(targets),
      }];
    }

    return [];
  });
}

export function buildProjectHash(projectId, appTarget) {
  return `#/project/${encodeURIComponent(projectId)}/${encodeURIComponent(appTarget)}`;
}

export function parseProjectHash(hash) {
  if (hash === "" || hash === "#" || hash === "#/projects" || hash === "/#/projects") {
    return { view: "projects" };
  }

  const normalizedHash = hash.startsWith("/#/") ? hash.slice(1) : hash;
  const match = /^#\/project\/([^/]+)\/([^/]+)$/.exec(normalizedHash);
  if (!match) return { view: "invalid" };

  try {
    return {
      view: "project",
      projectId: decodeURIComponent(match[1]),
      appTarget: decodeURIComponent(match[2]),
    };
  } catch {
    return { view: "invalid" };
  }
}

export function resolveBuildApp(apps, route) {
  if (route.view !== "project") return null;
  return apps.find((app) => (
    app.projectId === route.projectId && app.appTarget === route.appTarget
  )) ?? null;
}

export function selectIosTarget(targets, variant) {
  return (targets || []).find((target) => target.variant === variant) || null;
}

export function shouldApplySnapshot(latestRevision, snapshot) {
  return Number.isFinite(snapshot?.sequence) && snapshot.sequence > latestRevision;
}

export function resolveRunningBuildIdentity(project, snapshot) {
  const target = (project?.targets || []).find((item) => item.id === snapshot?.projectTarget);
  if (!target) return null;
  return {
    projectTarget: target.id,
    appTarget: snapshot.appTarget,
    variant: project.platform === "ios" ? (target.variant || null) : null,
  };
}
