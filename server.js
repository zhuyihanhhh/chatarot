const http = require("http");
const fs = require("fs");
const path = require("path");
const cli = require("./local-cli.js");
const { readConnections, updateConnection, profileModel, studioList } = require("./connections.js");

const ROOT = __dirname;

function loadEnv() {
  const file = path.join(ROOT, ".env");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    let v = m[2];
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}
loadEnv();

const PORT = Number(process.env.PORT) || 3090;
const HOST = "127.0.0.1";
const MODELS_FILE = path.resolve(ROOT, process.env.MODELS_FILE || "models.json");
const CONNECTIONS_FILE = MODELS_FILE + ".chatarot.local";
const BAKE = process.argv.includes("--bake");

// 模型配置：models.json（每次请求重新读取，改完无需重启）；不存在时按 .env 的 DEEPSEEK_API_KEY 兜底
function loadModels() {
  let cfg, error = null;
  if (fs.existsSync(MODELS_FILE)) {
    try { cfg = JSON.parse(fs.readFileSync(MODELS_FILE, "utf8").replace(/^\uFEFF/, "")); }
    catch (e) { error = "模型配置解析失败，请检查 JSON 格式"; }
  }
  if (!cfg && (process.env.MODELS_FILE || fs.existsSync(MODELS_FILE))) {
    return { list: [], default: null, error: error || "请检查指定的模型配置文件" };
  }
  if (!cfg) cfg = {
    providers: [{ id: "deepseek", name: "DeepSeek", baseUrl: "https://api.deepseek.com", apiKeyEnv: "DEEPSEEK_API_KEY",
      models: [{ id: "deepseek-flash" }] }],
  };
  let saved;
  try { saved = readConnections(CONNECTIONS_FILE); }
  catch (e) { return { list: [], default: null, error: e.message }; }
  const list = [];
  for (const p of Array.isArray(cfg.providers) ? cfg.providers : []) {
    if (!p || !p.id || p.enabled === false) continue;
    const baseUrl = String(p.baseUrl || "").replace(/\/+$/, "");
    const url = baseUrl + (p.path || "/chat/completions");
    let origin;
    try {
      const parsed = new URL(url);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
      origin = parsed.origin;
    } catch { return { list: [], default: null, error: "请检查模型服务地址" }; }
    const override = saved.keys.find(k => k.provider === p.id && k.origin === origin);
    const key = override?.apiKey || (p.apiKeyEnv && process.env[p.apiKeyEnv]) || p.apiKey || "";
    for (const m of Array.isArray(p.models) ? p.models : []) {
      if (!m || !m.id || m.enabled === false) continue;
      list.push({
        key: `${p.id}/${m.id}`, provider: p.id, providerName: p.name || p.id, id: m.id, name: m.name || m.id,
        note: m.note || "", reasoning: !!m.reasoning, hasKey: !!key || p.noKey === true,
        origin, kind: "api", noKey: p.noKey === true, savedKey: !!override,
        _url: url, _key: key, _headers: p.headers || {}, _params: { ...(p.params || {}), ...(m.params || {}) },
      });
    }
  }
  try { list.push(...saved.profiles.map(profileModel).filter(Boolean)); }
  catch { return { list: [], default: null, error: "本机连接配置损坏，请检查配置文件" }; }
  const def = list.find(m => m.key === cfg.default && m.hasKey) || list.find(m => m.hasKey) || null;
  return { list, default: def && def.key, error };
}
const publicModel = ({ _url, _key, _headers, _params, ...m }) => m;

function status() {
  const m = loadModels();
  return { hasKey: m.list.some(x => x.hasKey), models: m.list.map(publicModel), default: m.default,
    error: m.error, configFile: path.basename(MODELS_FILE), cli: cli.detect() };
}

async function configure(req, res, listStudio = false) {
  let body;
  try { body = JSON.parse((await readBody(req, 32768)).toString("utf8")); }
  catch { return sendJson(res, 400, { error: "配置格式错误" }); }
  const models = loadModels();
  if (models.error) return sendJson(res, 400, { error: models.error });
  if (listStudio) return sendJson(res, 200, { models: await studioList(body, models.list) });
  const selected = updateConnection(CONNECTIONS_FILE, body, models.list);
  sendJson(res, 200, { selected, status: status() });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
};

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

function readBody(req, limit = 64 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(new Error("body too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// 仅公开运行时入口与资源。配置、工作目录及维护脚本不在静态根中。
const publicPaths = [
  /^\/index\.html$/,
  /^\/(?:app|engine|ziwei)\/[\w-]+\.(?:html|css|m?js)$/,
  /^\/ziwei\/vendor\/[\w.-]+\.(?:js|mjs|svg|txt)$/,
  /^\/data\/(?:deck\.(?:js|json)|(?:personas|spreads)\.json)$/,
  /^\/(?:cards|engine\/rigs|assets\/cards)\/RWSa-[A-Z]-[0-9A-Z]{2}\.(?:js|jpg|html)$/,
  /^\/assets\/baked\/RWSa-[A-Z]-[0-9A-Z]{2}\/(?:meta\.json|(?:plate|l\d+)\.webp)$/,
];
if (BAKE) publicPaths.push(/^\/tools\/bake\.html$/);

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return sendJson(res, 400, { error: "bad path" }); }
  if (rel.endsWith("/")) rel += "index.html";
  const denied = () => sendJson(res, 403, { error: "forbidden" });
  if (!publicPaths.some(re => re.test(rel))) return denied();
  const file = path.resolve(ROOT, "." + rel);
  const canonical = p => process.platform === "win32" ? p.toLowerCase() : p;
  if (canonical(file) === canonical(MODELS_FILE)) return denied();
  // 资源路径不允许经过链接或联接点跳到其他目录。
  const real = fs.realpathSync.native;
  try {
    const target = canonical(real(file));
    if (target !== canonical(path.join(real(ROOT), rel))) return denied();
    if (fs.existsSync(MODELS_FILE) && target === canonical(real(MODELS_FILE))) return denied();
  } catch { return sendJson(res, 404, { error: "not found" }); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return sendJson(res, 404, { error: "not found" });
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Content-Length": st.size,
      "Cache-Control": "no-cache",
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
  });
}

async function handleChat(req, res) {
  let body;
  try { body = JSON.parse((await readBody(req, 4 * 1024 * 1024)).toString("utf8")); }
  catch { return sendJson(res, 400, { error: "请求体不是合法 JSON" }); }
  if (!Array.isArray(body?.messages) || !body.messages.length) return sendJson(res, 400, { error: "messages 不能为空" });

  const models = loadModels();
  if (models.error) return sendJson(res, 400, { error: models.error });
  const requested = Object.hasOwn(body, "model") ? body.model : models.default;
  const m = models.list.find(x => x.key === requested);
  if (!m?.hasKey || (body.origin != null && body.origin !== m.origin)) {
    return sendJson(res, 409, { code: "MODEL_UNAVAILABLE", error: "原模型不可用或服务地址已变更，请在设置中刷新并确认模型" });
  }

  const ac = new AbortController();
  res.on("close", () => { if (!res.writableFinished) ac.abort(); });

  if (Object.hasOwn(cli.names, m.kind)) {
    if (body.messages.some(msg => !["system", "assistant", "user"].includes(msg?.role) || typeof msg.content !== "string"))
      return sendJson(res, 400, { error: "CLI 只接受文本消息" });
    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" });
    res.flushHeaders();
    const send = data => res.write("data: " + JSON.stringify(data) + "\n\n");
    try {
      await cli.run(m.kind, m.id, body.messages, ac.signal, content => send({ choices: [{ delta: { content } }] }));
      if (!ac.signal.aborted) res.end("data: [DONE]\n\n");
    } catch (err) {
      if (!ac.signal.aborted) { send({ error: err.message }); res.end(); }
    }
    return;
  }

  let up;
  try {
    up = await fetch(m._url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(m._key ? { Authorization: `Bearer ${m._key}` } : {}), ...m._headers },
      body: JSON.stringify({ ...m._params, model: m.id, messages: body.messages, stream: true }),
      signal: ac.signal, redirect: "error",
    });
  } catch (e) {
    if (ac.signal.aborted) return;
    return sendJson(res, 502, { error: `无法连接 ${m.providerName}：${e.message}` });
  }

  if (!up.ok) {
    const text = await up.text().catch(() => "");
    let msg = text;
    try { const j = JSON.parse(text); msg = j.error?.message || j.message || j.error || text; } catch {}
    const detail = m._key ? String(msg || up.statusText).replaceAll(m._key, "[已隐藏]") : String(msg || up.statusText);
    return sendJson(res, up.status, { error: `${m.providerName} ${up.status}: ${detail.slice(0, 500)}` });
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  try {
    for await (const chunk of up.body) res.write(chunk);
  } catch (e) {
    if (!ac.signal.aborted) res.write(`data: ${JSON.stringify({ error: e.message })}\n\n`);
  }
  res.end();
}

const { saveBake } = require("./bake.js");

async function handleBake(req, res, stem) {
  if (!BAKE) return sendJson(res, 403, { error: "烘焙未启用，请用 node server.js --bake 启动" });
  if (!/^RWSa-[A-Z]-[0-9A-Z]{2}$/.test(stem) || !fs.existsSync(path.join(ROOT, "assets", "cards", stem + ".jpg")))
    return sendJson(res, 400, { error: "invalid stem" });
  let body;
  try { body = JSON.parse((await readBody(req)).toString("utf8")); }
  catch { return sendJson(res, 400, { error: "bad json" }); }
  const result = saveBake(path.join(ROOT, "assets", "baked"), stem, body?.files);
  sendJson(res, 200, { ok: true, stem, ...result });
}

const server = http.createServer(async (req, res) => {
  try {
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(req.headers.host || "")) return sendJson(res, 403, { error: "forbidden" });
    const p = new URL(req.url, `http://${HOST}`).pathname;
    if (req.method === "POST" && p.startsWith("/api/")) {
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}`) return sendJson(res, 403, { error: "forbidden" });
      if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json")
        return sendJson(res, 415, { error: "请使用 application/json" });
    }
    if (p === "/api/status" && req.method === "GET") return sendJson(res, 200, status());
    if (p === "/api/connections" && req.method === "POST") return await configure(req, res);
    if (p === "/api/lmstudio-models" && req.method === "POST") return await configure(req, res, true);
    if (p === "/api/chat" && req.method === "POST") return await handleChat(req, res);
    const bake = p.match(/^\/api\/bake\/([^/]+)$/);
    if (bake && req.method === "POST") return await handleBake(req, res, bake[1]);
    if (p.startsWith("/api/")) return sendJson(res, 404, { error: "unknown api" });
    if (req.method !== "GET" && req.method !== "HEAD") return sendJson(res, 405, { error: "method not allowed" });
    if (p === "/") { res.writeHead(302, { Location: "/app/" }); return res.end(); }
    serveStatic(req, res, p);
  } catch (e) {
    if (!res.headersSent) sendJson(res, e.statusCode || 500, { error: e.statusCode ? e.message : "本地服务处理失败，请检查配置和文件权限" });
    else res.end();
  }
});

module.exports = { server, loadModels };
server.on("error", err => {
  console.error(err.code === "EADDRINUSE" ? `端口 ${PORT} 已被占用，请关闭原服务或在 .env 修改 PORT 后重试。` : err.message);
  process.exitCode = 1;
});

if (require.main === module) server.listen(PORT, HOST, () => {
  if (process.argv.includes("--open") && process.platform === "win32") {
    require("child_process").spawn("explorer.exe", [`http://${HOST}:${PORT}/app/`], { windowsHide: true, stdio: "ignore" })
      .on("error", () => console.warn("无法打开浏览器，请手动访问下方地址")).unref();
  }
  if (BAKE) console.log("维护模式已启用，允许烘焙写入");
  console.log(`塔罗占卜已启动: http://${HOST}:${PORT}/app/`);
  console.log(`单牌图鉴:       http://${HOST}:${PORT}/index.html`);
  const m = loadModels();
  if (m.error) console.log("警告: " + m.error);
  const usable = m.list.filter(x => x.hasKey);
  console.log(usable.length ? `可用模型 ${usable.length} 个，默认: ${m.default}` : "提示: 在页面「设置」中选择本地 CLI、LM Studio 或配置 API Key 即可启用解读");
});
