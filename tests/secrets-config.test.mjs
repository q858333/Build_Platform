import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("真实密钥独立存放并被 Git 忽略", async () => {
  const [gitignore, buildEnv, example, server, uploader] = await Promise.all([
    readFile(new URL(".gitignore", root), "utf8"),
    readFile(new URL("config/build.env", root), "utf8"),
    readFile(new URL("config/secrets.env.example", root), "utf8"),
    readFile(new URL("server.mjs", root), "utf8"),
    readFile(new URL("outputs/pgyer/upload_and_print.sh", root), "utf8"),
  ]);
  assert.match(gitignore, /^config\/secrets\.env$/m);
  assert.doesNotMatch(buildEnv, /^PGYER_API_KEY=/m);
  assert.match(example, /^PGYER_API_KEY=""$/m);
  assert.match(server, /readBuildConfig\(secretsPath\)/);
  assert.match(uploader, /config\/secrets\.env/);
});

