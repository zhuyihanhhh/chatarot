// node --test tools/check-connections.mjs。仅使用临时配置、回环 HTTP 和 Node 测试进程。
import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { once } from "node:events";
import cli from "../local-cli.js";
import { streamChat } from "../app/reading.js";

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chatarot-connections-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
async function listen(t, server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  return "http://127.0.0.1:" + server.address().port;
}

const messages = [{ role: "system", content: "人设" }, { role: "user", content: "牌阵" },
  { role: "assistant", content: "上轮" }, { role: "user", content: "追问 & \n另起一行" }];

test("页面保存、更新、删除与服务来源绑定，使用本机临时 HTTP 和 CLI 替身", async t => {
  const folder = temp(t);
  const file = path.join(folder, "models.json");
  process.env.MODELS_FILE = file;
  const calls = [];
  const upstream = await listen(t, http.createServer(async (req, res) => {
    if (req.method === "GET") {
      if (req.url === "/api/v1/models") {
        if (req.headers.authorization === "Bearer legacy") { res.writeHead(404); return res.end(); }
        if (req.headers.authorization !== "Bearer private-key") { res.writeHead(401); return res.end(); }
        return res.end(JSON.stringify({ models: [{ type: "embedding", key: "vector" },
          { type: "llm", key: "cold", loaded_instances: [] }, { type: "llm", key: "hot", loaded_instances: [{}] }] }));
      }
      if (req.url === "/v1/models") return res.end(JSON.stringify({ data: [{ id: "text-embedding-a" }, { id: "old" }] }));
      res.writeHead(404); return res.end();
    }
    let raw = "";
    for await (const c of req) raw += c;
    calls.push([req.url, req.headers.authorization, JSON.parse(raw).model]);
    res.end('data: {"choices":[{"delta":{"content":"已收到"}}]}\n\ndata: [DONE]\n\n');
  }));
  const config = { providers: [{ id: "demo", baseUrl: upstream, models: [{ id: "a" }, { id: "b" }] }] };
  const original = JSON.stringify(config);
  fs.writeFileSync(file, original);
  const { server } = (await import("../server.js")).default;
  const host = await listen(t, server);
  const send = async (route, body, code = 200) => {
    const res = await fetch(host + route, body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const raw = await res.text();
    assert.equal(res.status, code, raw);
    assert.doesNotMatch(raw, /private-key/);
    return route === "/api/chat" ? raw : JSON.parse(raw);
  };
  const set = (body, code) => send("/api/connections", body, code);
  const change = { action: "key", key: "demo/a", origin: upstream, apiKey: "private-key" };
  assert.equal((await send("/api/status")).hasKey, false);
  await set({ ...change, apiKey: " " }, 400);
  await set({ ...change, origin: "https://example.invalid" }, 400);
  await set(change);
  assert.ok((await send("/api/status")).models.every(m => m.hasKey && m.savedKey));
  assert.equal(fs.readFileSync(file, "utf8"), original);
  await send("/api/chat", { messages, model: "demo/b", origin: upstream });
  assert.deepEqual(calls.pop(), ["/chat/completions", "Bearer private-key", "b"]);
  await set({ ...change, apiKey: "private-key-2" });
  await send("/api/chat", { messages, model: "demo/a", origin: upstream });
  assert.equal(calls.pop()[1], "Bearer private-key-2");
  config.providers[0].baseUrl = "https://example.invalid";
  fs.writeFileSync(file, JSON.stringify(config));
  assert.equal((await send("/api/status")).hasKey, false);
  fs.writeFileSync(file, original);
  assert.equal((await set({ action: "remove", key: "demo/a" })).status.hasKey, false);
  const custom = { action: "add", kind: "api", baseUrl: upstream + "/v1/chat/completions", model: "model/name", apiKey: "private-key" };
  const { selected } = await set(custom);
  assert.equal((await set(custom)).selected, selected);
  await send("/api/chat", { messages, model: selected });
  assert.deepEqual(calls.pop(), ["/v1/chat/completions", "Bearer private-key", "model/name"]);
  await set({ ...custom, baseUrl: "file:///test" }, 400);
  await set({ ...custom, baseUrl: "https://example.invalid/?key=private-key" }, 400);
  await set({ action: "remove", key: selected });
  await send("/api/chat", { messages, model: selected }, 409);
  assert.doesNotMatch(fs.readFileSync(file + ".chatarot.local", "utf8"), /private-key/);

  const studio = { action: "add", kind: "lmstudio", baseUrl: upstream, model: "hot" };
  const list = (params, code) => send("/api/lmstudio-models", params, code);
  await list({ baseUrl: "https://example.invalid" }, 400);
  await set({ ...studio, baseUrl: upstream + "/other" }, 400);
  await list(studio, 401);
  assert.deepEqual((await list({ ...studio, apiKey: "legacy" })).models, [{ id: "old", loaded: null }]);
  const keyless = await set(studio);
  await send("/api/chat", { messages, model: keyless.selected });
  assert.deepEqual(calls.pop(), ["/v1/chat/completions", undefined, "hot"]);
  const local = await set({ ...studio, baseUrl: upstream + "/v1", apiKey: "private-key" });
  assert.equal(local.selected, keyless.selected);
  assert.deepEqual((await list({ ...studio, key: local.selected })).models, [{ id: "hot", loaded: true }, { id: "cold", loaded: false }]);
  await send("/api/chat", { messages, model: local.selected, origin: "https://example.invalid" }, 409);
  await send("/api/chat", { messages, model: local.selected, origin: upstream });
  assert.deepEqual(calls.pop(), ["/v1/chat/completions", "Bearer private-key", "hot"]);
  await set({ action: "remove", key: local.selected });
  assert.deepEqual((await send("/api/status")).cli.map(c => c.kind), ["codex", "antigravity"]);
  const { executable, run } = cli;
  const originalFetch = globalThis.fetch;
  t.after(() => { Object.assign(cli, { executable, run }); globalThis.fetch = originalFetch; });
  cli.executable = () => ({ file: process.execPath, prefix: [] });
  cli.run = async (kind, model, input, signal, emit) => {
    assert.equal(kind, "codex");
    assert.deepEqual(input, messages);
    emit("测试"); emit("回答");
  };
  await set({ action: "add", kind: "unknown", model: "" }, 400);
  await set({ action: "add", kind: "codex", model: "--invalid" }, 400);
  const profile = await set({ action: "add", kind: "codex", model: "" });
  globalThis.fetch = (url, options) => originalFetch(new URL(url, host), options);
  const answer = await streamChat({ model: profile.selected, origin: "cli://codex", messages, onDelta() {} });
  assert.equal(answer.content, "测试回答");
  cli.run = async () => { throw new Error("CLI 调用失败"); };
  await assert.rejects(streamChat({ model: profile.selected, messages, onDelta() {} }), /CLI 调用失败/);
  await set({ action: "remove", key: profile.selected });
});

test("CLI 命令和模型参数受限，完整上下文只走 stdin", () => {
  for (const kind of ["codex", "antigravity"]) {
    const { args, prompt } = cli.invocation(kind, "my-model", messages);
    assert.equal(args[args.indexOf("--model") + 1], "my-model");
    if (kind === "antigravity") {
      assert.deepEqual(args.slice(0, 4), ["--input-format", "stream-json", "--output-format", "stream-json"]);
      assert.equal(JSON.parse(prompt).event, "user");
    } else assert.ok(args.includes("read-only") && args.at(-1) === "-");
    const input = kind === "codex" ? prompt : JSON.parse(prompt).message.content;
    assert.deepEqual(JSON.parse(input.slice(input.indexOf("\n"))), messages);
    assert.ok(!args.join(" ").includes("追问"));
    assert.throws(() => cli.invocation(kind, "--bad", messages));
  }
  for (const kind of ["ollama", "claude", "custom"]) assert.throws(() => cli.invocation(kind, "", messages));
});

test("Windows 在 PATH 未刷新时也能检测独立 CLI，不使用 GUI 启动器", { skip: process.platform !== "win32" }, t => {
  const dir = temp(t);
  const vars = ["PATH", "LOCALAPPDATA", "CODEX_CLI_PATH", "AGY_CLI_PATH"];
  const old = vars.map(k => process.env[k]);
  t.after(() => vars.forEach((k, i) => { if (old[i] == null) delete process.env[k]; else process.env[k] = old[i]; }));
  process.env.LOCALAPPDATA = dir;
  process.env.PATH = path.join(dir, "app");
  delete process.env.CODEX_CLI_PATH;
  delete process.env.AGY_CLI_PATH;
  const file = rel => {
    const target = path.join(dir, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, "");
    return target;
  };
  file("app/Codex.exe");
  file("app/resources/codex.exe");
  file("app/Antigravity.exe");
  const codex = file("Programs/OpenAI/Codex/bin/codex.exe");
  const agy = file("agy/bin/agy.exe");
  assert.equal(cli.executable("codex").file, codex);
  assert.equal(cli.executable("antigravity").file, agy);
  process.env.AGY_CLI_PATH = file("other/agy.exe");
  assert.equal(cli.executable("antigravity").file, process.env.AGY_CLI_PATH);
  process.env.AGY_CLI_PATH = "other/agy.exe";
  assert.equal(cli.executable("antigravity"), null);
});

test("真实子进程处理分块、去重、异常退出和取消，不调用外部模型", async t => {
  const dir = temp(t);
  const exec = async (kind, js, controller = new AbortController(), output = []) => {
    const file = path.join(dir, kind + ".cjs");
    fs.writeFileSync(file, js);
    await cli.run(kind, "", messages, controller.signal, chunk => output.push(chunk), { file: process.execPath, prefix: [file] });
    return output.join("");
  };
  const fixture = 'const input = require("fs").readFileSync(0,"utf8"); if (!input.includes("追问")) process.exit(2);\n';
  const event = JSON.stringify({ event: "step_update", step_update: { step_type: "agent_response", text_delta: "答案" } });
  const result = JSON.stringify({ event: "result", result: { status: "SUCCESS", response: "答案" } });
  const first = JSON.stringify(event.slice(0, 33));
  const rest = JSON.stringify(event.slice(33) + "\n" + result);
  assert.equal(await exec("antigravity", fixture + "process.stdout.write(" + first + ");setTimeout(()=>process.stdout.write(" + rest + "),10)"), "答案");
  assert.equal(await exec("antigravity", fixture + "console.log(" + JSON.stringify(result) + ")"), "答案");
  assert.equal(await exec("codex", fixture + "console.log('答案')"), "答案\n");
  await assert.rejects(exec("antigravity", fixture + "console.log(" + JSON.stringify(event) + ")"), /不完整/);
  await assert.rejects(exec("codex", fixture + "process.exit(1)"), /失败/);
  const ac = new AbortController();
  const abort = setTimeout(() => ac.abort(), 250);
  try { assert.equal(await exec("codex", fixture + "setTimeout(()=>console.log('late'),2000)", ac), ""); }
  finally { clearTimeout(abort); }
});
