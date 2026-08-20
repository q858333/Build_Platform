export function mapIosSchemeVariants(targets, testScheme, productionScheme) {
  const schemeIds = new Set((targets || []).map((target) => target.id));
  if (!schemeIds.has(testScheme) || !schemeIds.has(productionScheme)) {
    throw new Error("请选择检测到的测试和正式 Scheme");
  }
  if (testScheme === productionScheme) throw new Error("测试 Scheme 与正式 Scheme 不能相同");
  return targets
    .filter((target) => target.id === testScheme || target.id === productionScheme)
    .map((target) => ({ ...target, variant: target.id === testScheme ? "test" : "production" }));
}
