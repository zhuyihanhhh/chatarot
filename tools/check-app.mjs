// 运行 node --test tools/check-app.mjs。使用临时配置、本机模拟上游和隔离的烘焙目录。
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { availableModel, conversation, streamChat } from "../app/reading.js";
import * as Hist from "../app/history.js";
import * as P from "../app/persona.js";
import bake from "../bake.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");
const deck = JSON.parse(read("data/deck.json"));

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chatarot-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function listen(t, server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  return "http://127.0.0.1:" + server.address().port;
}

test("仅提供公开资产，默认禁止写入，指定模型失效或来源变化时不转发", async t => {
  const hits = [];
  const baseUrl = await listen(t, http.createServer(async (req, res) => {
    let data = "";
    for await (const chunk of req) data += chunk;
    hits.push(JSON.parse(data).model);
    res.end("data: [DONE]\n\n");
  }));
  const file = path.join(temp(t), "models.json");
  process.env.MODELS_FILE = file;
  const cfg = { default: "cloud/a", providers: [
    { id: "cloud", baseUrl, models: [{ id: "a" }] },
    { id: "local", baseUrl, noKey: true, models: [{ id: "b" }] },
  ] };
  const write = () => fs.writeFileSync(file, JSON.stringify(cfg));
  write();
  const { server } = (await import("../server.js")).default;
  const host = await listen(t, server);
  const second = spawnSync(process.execPath, ["server.js"], {
    cwd: root, env: { ...process.env, PORT: String(server.address().port) }, windowsHide: true, timeout: 5000, encoding: "utf8",
  });
  assert.equal(second.status, 1);
  assert.match(second.stderr, /已被占用/);
  const status = await (await fetch(host + "/api/status")).json();
  assert.equal(status.default, "local/b");
  assert.equal(availableModel(status, "").key, "local/b");
  assert.equal(availableModel({ ...status, default: "cloud/a" }, "").key, "local/b");
  assert.equal(availableModel({ models: [] }, ""), null);
  for (const rel of ["/app/", "/app/main.js", "/index.html", "/ziwei/", "/ziwei/vendor/iztro-2.7.1.min.js",
    "/engine/card-motion.js", "/data/deck.json", "/assets/baked/RWSa-T-10/meta.json", "/cards/RWSa-S-10.html"]) {
    assert.equal((await fetch(host + rel, { method: "HEAD" })).status, 200, rel);
  }
  for (const rel of ["/models.json", "/.env", "/server.js", "/tools/bake.html", "/tools/models.mock.json", "/README.md"]) {
    assert.equal((await fetch(host + rel, { method: "HEAD" })).status, 403, rel);
  }
  const post = async (rel, data) => {
    const res = await fetch(host + rel, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    await res.text();
    return res.status;
  };
  assert.equal(await post("/api/bake/RWSa-T-00", { files: {} }), 403);
  const body = { model: "local/b", origin: baseUrl, messages: [{ role: "user", content: "test" }] };
  assert.equal(await post("/api/chat", body), 200);
  cfg.providers[0].apiKey = "dummy-value";
  cfg.providers[1].enabled = false;
  write();
  assert.equal(await post("/api/chat", body), 409);
  assert.equal(await post("/api/chat", { ...body, model: "cloud/a", origin: "http://localhost" }), 409);
  assert.deepEqual(hits, ["b"]);
  assert.ok(!(await (await fetch(host + "/api/status")).text()).includes("dummy-value"));
  fs.writeFileSync(file, "{bad");
  assert.equal(await post("/api/chat", body), 400);
});

test("对话从轮次重建，跳过失败的追问，末轮重试只发送一次当前问题", () => {
  const sess = { messages: [{ role: "system", content: "S" }, { role: "user", content: "Q0" },
    { role: "assistant", content: "过期记录" }], turns: [{ content: "A0" }, { q: "Q1", error: "失败", content: "半截" }] };
  const content = pending => conversation(sess, pending).map(m => m.content);
  assert.deepEqual(content(true), ["S", "Q0", "A0", "Q1"]);
  sess.turns.push({ q: "Q2", content: "A2" });
  assert.deepEqual(content(true), ["S", "Q0", "A0", "Q2"]);
  assert.deepEqual(content(false), ["S", "Q0", "A0", "Q2", "A2"]);
});

test("流式回答处理分块、正常终止、空内容、中断和错误", async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const data = 'data: {"choices":[{"delta":{"content":"解读"}}]}\r\n\r\n';
  let last;
  const run = raw => {
    globalThis.fetch = async () => new Response(new ReadableStream({ start(controller) {
      for (const b of Buffer.from(raw)) controller.enqueue(Uint8Array.of(b));
      controller.close();
    } }));
    return streamChat({ messages: [], onDelta: d => { last = d; } });
  };
  assert.equal((await run(data + "data: [DONE]")).content, "解读");
  assert.equal((await run(data + 'data: {"choices":[{"finish_reason":"stop"}]}')).content, "解读");
  await assert.rejects(run(data), /不完整/);
  assert.equal(last.content, "解读");
  await assert.rejects(run('data: {"choices":[{"delta":{"reasoning":"思考"}}]}\n\ndata: [DONE]'), /正文/);
  await assert.rejects(run("data: [DONE]"), /正文/);
  await assert.rejects(run(data + 'data: {"error":{"message":"offline"}}'), /offline/);
  await assert.rejects(run(data + 'data: {"choices":[{"finish_reason":"length"}]}'), /未完成/);
});

test("外部人设使用本地 ID，非法枚举回退。写入失败保留原有历史", t => {
  const storage = new Map();
  const orig = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v),
  } });
  t.after(() => { if (orig) Object.defineProperty(globalThis, "localStorage", orig); else delete globalThis.localStorage; });
  const result = P.importPersonas(JSON.stringify([{ id: 'quoted "id"', tone: "constructor", focus: ["love", "toString"] }]));
  assert.equal(result.warnings.length, 1);
  const [p] = P.getCustom();
  assert.match(p.id, /^p-[a-z0-9]+$/);
  assert.equal(p.tone, "gentle");
  assert.deepEqual(p.focus, ["love"]);
  for (let i = 0; i < 201; i++) Hist.save({ id: i });
  const before = Hist.list();
  assert.equal(before.length, 200);
  let writes = 0;
  localStorage.setItem = () => { writes++; throw new DOMException("full", "QuotaExceededError"); };
  assert.throws(() => Hist.save({ id: 201 }), /full/);
  assert.equal(writes, 1);
  assert.deepEqual(Hist.list(), before);
  localStorage.getItem = () => { throw new DOMException("disabled", "SecurityError"); };
  assert.throws(() => Hist.save({ id: 202 }), /disabled/);
  assert.equal(writes, 1);
});

function filesFor(stem) {
  const dir = "assets/baked/" + stem + "/";
  const meta = JSON.parse(read(dir + "meta.json"));
  const files = { "meta.json": meta };
  for (const { file } of meta.layers) files[file] = "data:image/webp;base64," + fs.readFileSync(path.join(root, dir, file), "base64");
  return files;
}

test("烘焙校验和写入失败保留旧数据，替换失败可回滚", t => {
  const dir = temp(t), stem = "RWSa-T-00", dest = path.join(dir, stem);
  fs.mkdirSync(dest);
  fs.writeFileSync(path.join(dest, "old"), "original");
  const original = () => {
    assert.deepEqual(fs.readdirSync(dest), ["old"]);
    assert.equal(fs.readFileSync(path.join(dest, "old"), "utf8"), "original");
  };
  const files = filesFor(stem);
  const incomplete = { "meta.json": { ...files["meta.json"], layers: files["meta.json"].layers.slice(0, 1) }, "plate.webp": files["plate.webp"] };
  for (const invalid of [{}, incomplete, { "meta.json": files["meta.json"] }, { ...files, "plate.webp": "data:image/webp;base64,AAAA" }]) {
    assert.throws(() => bake.saveBake(dir, stem, invalid), { statusCode: 400 });
    original();
  }
  for (const method of ["writeFileSync", "renameSync"]) {
    const io = Object.create(fs);
    let calls = 0;
    io[method] = (...args) => { if (++calls === 2) throw new Error("simulated"); return fs[method](...args); };
    assert.throws(() => bake.saveBake(dir, stem, files, io), /simulated/);
    original();
  }
  assert.equal(bake.saveBake(dir, stem, files).files, Object.keys(files).length);
  assert.deepEqual(fs.readdirSync(dest).sort(), Object.keys(files).sort());
});

test("78 张牌的烘焙哈希、图层文件、动效和真实几何变更", async () => {
  const ctx = vm.createContext({ innerWidth: 390, innerHeight: 844, addEventListener() {},
    fetch: async url => ({ json: async () => JSON.parse(read(url.slice(3))) }) });
  ctx.window = ctx;
  const run = file => vm.runInContext(read(file), ctx, { filename: file });
  run("engine/live2d-card.js");
  run("engine/card-motion.js");
  for (const { stem } of deck) {
    run("engine/rigs/" + stem + ".js");
    bake.decodeBake(stem, filesFor(stem));
  }
  run("tools/check-motion.js");
  assert.equal((await ctx.checkMotion()).cards, 78);
  const api = ctx.Live2DCard, cfg = api.rig("RWSa-T-10");
  const hash = api.rigHash(cfg);
  cfg.layers[0].poly[0][0] += 1e-11;
  assert.equal(api.rigHash(cfg), hash);
  cfg.layers[0].poly[0][0] += 1;
  assert.notEqual(api.rigHash(cfg), hash);
});
