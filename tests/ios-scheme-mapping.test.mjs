import assert from "node:assert/strict";
import test from "node:test";

import { mapIosSchemeVariants } from "../lib/ios-scheme-mapping.mjs";

test("persists explicit distinct test and production scheme variants", () => {
  const targets = [{ id: "Dev", label: "Dev" }, { id: "Store", label: "Store" }];
  assert.deepEqual(mapIosSchemeVariants(targets, "Dev", "Store"), [
    { id: "Dev", label: "Dev", variant: "test" },
    { id: "Store", label: "Store", variant: "production" },
  ]);
});

test("rejects missing, unknown, or identical iOS schemes", () => {
  const targets = [{ id: "Dev", label: "Dev" }, { id: "Store", label: "Store" }];
  assert.throws(() => mapIosSchemeVariants(targets, "", "Store"), /请选择/);
  assert.throws(() => mapIosSchemeVariants(targets, "Unknown", "Store"), /请选择/);
  assert.throws(() => mapIosSchemeVariants(targets, "Dev", "Dev"), /不能相同/);
});
