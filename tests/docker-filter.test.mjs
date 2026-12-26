import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dockerFilter as testatusFilter } from "../backend/src/docker-filter.js";
import { testatusRules } from "../backend/src/filtre.js";

// Faux Docker sur un socket : note ce qui lui parvient.
async function setup(t, dockerFilter, rules) {
  const sock = join(mkdtempSync(join(tmpdir(), "filtre-")), "s"); const seen = [];
  const docker = http.createServer(async (req, res) => {
    let body = ""; for await (const c of req) body += c;
    seen.push(`${req.method} ${req.url} ${body}`);
    res.end(JSON.stringify({ Id: "x", Config: { Env: ["MOT_DE_PASSE=secret"] }, State: {} }));
  }).listen(sock);
  const filter = dockerFilter(rules, sock).listen(0, "127.0.0.1");
  await new Promise((r) => filter.once("listening", r));
  t.after(() => { docker.close(); filter.close(); });
  const send = (method, path, body) => new Promise((resolve, reject) => {
    const req = http.request({ port: filter.address().port, method, path }, async (res) => { let x = ""; for await (const c of res) x += c; resolve({ code: res.statusCode, text: x }); });
    req.on("error", reject); req.end(body ? JSON.stringify(body) : undefined);
  });
  return { send, seen };
}

test("filtre de Testatus : seulement des conteneurs d'épreuve, bridés", async (t) => {
  const { send, seen } = await setup(t, testatusFilter, testatusRules());
  const name = "testatus_" + "a".repeat(32);
  const spec = (host = {}, top = {}) => ({ Image: "testatus-web-502:latest", Env: [], Labels: {}, HostConfig: { NetworkMode: "testatus_lab", Memory: 1, NanoCpus: 1, PidsLimit: 1, ...host }, ...top });
  const create = (body, n = name) => send("POST", `/containers/create?name=${n}`, body);
  assert.equal((await create(spec())).code, 200);
  assert.equal((await create(spec({ CapAdd: ["NET_ADMIN"] }))).code, 200);
  const before = seen.length;
  for (const bad of [spec({ Privileged: true }), spec({ Binds: ["/:/h"] }), spec({ binds: ["/:/h"] }), spec({ NetworkMode: "host" }), spec({ PidMode: "host" }), spec({ Memory: 0 }),
    spec({ CapAdd: ["SYS_ADMIN"] }), spec({ CapAdd: "ALL" }), spec({ CgroupnsMode: "host" }), spec({}, { Image: "alpine" }), spec({}, { Entrypoint: ["sh"] }), spec({}, { hostconfig: { Privileged: true } })])
    assert.equal((await create(bad)).code, 403, JSON.stringify(bad));
  assert.equal((await create(spec(), "autre")).code, 403);
  for (const [m, p, b] of [["GET", "/containers/quintus/json"], ["POST", "/containers/quintus/exec", { Cmd: ["id"] }], ["POST", `/containers/${name}/exec`, { Cmd: ["id"], Privileged: true }],
    ["DELETE", "/containers/quintus"], ["POST", "/networks/create", { Name: "autre" }]]) assert.equal((await send(m, p, b)).code, 403, `${m} ${p}`);
  assert.equal(seen.length, before);
  assert.equal((await setup(t, testatusFilter, testatusRules({ systemd: true })).then((s) => s.send("POST", `/containers/create?name=${name}`, spec({ CapAdd: ["SYS_ADMIN"], CgroupnsMode: "private" })))).code, 200);
});
