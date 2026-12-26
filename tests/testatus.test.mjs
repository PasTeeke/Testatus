import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("Testatus : supprimer un examinateur coupe tout de suite sa session", { skip: !existsSync(new URL("../backend/node_modules", import.meta.url)) }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "testatus-"));
  writeFileSync(join(dir, "users.json"), JSON.stringify([{ email: "a@exemple.fr", role: "examinateur", status: "active", hash: await hashOf("Mot-de-passe-1") }]));
  Object.assign(process.env, { DATA_DIR: dir, NODE_ENV: "development" });
  const { login, requireAuth } = await import("../backend/src/auth.js");
  const { deleteUser } = await import("../backend/src/users.js");
  const { token } = await login("a@exemple.fr", "Mot-de-passe-1");
  const allowed = () => { let ok = false; requireAuth({ headers: { authorization: `Bearer ${token}` } }, { status: () => ({ json() {} }) }, () => { ok = true; }); return ok; };
  assert.equal(allowed(), true);
  deleteUser("a@exemple.fr");
  assert.equal(allowed(), false);
});
const hashOf = async (p) => (await import("../backend/node_modules/bcryptjs/index.js")).default.hash(p, 4);
