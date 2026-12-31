// 页面配置独立于受版本控制的模型清单。每份清单有自己的密钥和连接。
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const cli = require("./local-cli.js");

function check(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { statusCode: 400 });
}

function readConnections(file) {
  if (!fs.existsSync(file)) return { keys: [], profiles: [] };
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Array.isArray(data?.keys) && Array.isArray(data.profiles)) return data;
  } catch {}
  throw Object.assign(new Error("无法读取本机连接配置，请检查文件格式与权限"), { statusCode: 500 });
}

function writeConnections(file, data) {
  const temp = file + "." + randomUUID();
  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    fs.renameSync(temp, file);
  } catch {
    try { fs.unlinkSync(temp); } catch {}
    throw Object.assign(new Error("未能保存本机配置，请检查目录写入权限"), { statusCode: 500 });
  }
}

function apiKey(value) {
  check(typeof value === "string" && /^[\x21-\x7e]{1,4096}$/.test(value.trim()), "请输入有效的 API Key，不含空格或换行");
  return value.trim();
}

function apiBase(value) {
  let url;
  try { url = new URL(value); } catch {}
  check(url && !url.username && !url.password && !url.search && !url.hash &&
    (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))),
    "请填写 HTTPS 接口地址或本机 HTTP 地址，不含认证信息、参数和片段");
  return url.href.replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
}

function studioAccess(body, models) {
  const url = new URL(apiBase(body.baseUrl));
  check(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && ["/", "/v1"].includes(url.pathname),
    "LM Studio 请填写本机服务地址，例如 http://127.0.0.1:1234");
  const baseUrl = url.origin + "/v1";
  const saved = models.find(m => m.kind === "lmstudio" && m.key === body.key && m.baseUrl === baseUrl);
  const token = body.apiKey ? apiKey(body.apiKey) : saved?._key || "";
  return { baseUrl, apiKey: token, noKey: !token };
}

async function studioList(body, models) {
  check(body && typeof body === "object", "缺少 LM Studio 地址");
  const { baseUrl, apiKey } = studioAccess(body, models);
  const options = {
    headers: apiKey ? { Authorization: "Bearer " + apiKey } : {},
    signal: AbortSignal.timeout(5000), redirect: "error",
  };
  try {
    let reply = await fetch(new URL("/api/v1/models", baseUrl), options);
    if (reply.status === 404 || reply.status === 405) reply = await fetch(baseUrl + "/models", options);
    if (reply.status === 401 || reply.status === 403)
      throw Object.assign(new Error("请检查 LM Studio 的 API Token"), { statusCode: 401 });
    if (!reply.ok) throw new Error();
    const data = await reply.json();
    const entries = Array.isArray(data.models)
      ? data.models.filter(m => m.type === "llm").map(m => ({ id: m.key, loaded: !!m.loaded_instances?.length }))
      : data.data.filter(m => m.type !== "embedding" && !/embed/i.test(m.id)).map(m => ({ id: m.id, loaded: null }));
    return entries.filter(m => typeof m.id === "string" && m.id).sort((a, b) => Number(b.loaded) - Number(a.loaded));
  } catch (err) {
    if (err.statusCode === 401) throw err;
    throw Object.assign(new Error("无法读取模型，请在 LM Studio 的开发者页面启动本地服务并核对端口"), { statusCode: 503 });
  }
}

function profileModel(p) {
  const local = Object.hasOwn(cli.names, p.kind);
  if (!local && p.kind !== "api" && p.kind !== "lmstudio") return null;
  const label = local ? cli.names[p.kind] : p.kind === "lmstudio" ? "LM Studio" : new URL(p.baseUrl).host;
  return {
    key: p.key, provider: p.key, providerName: label, id: p.model, name: p.model || "默认模型",
    kind: p.kind, managed: true, hasKey: local ? !!cli.executable(p.kind) : !!p.apiKey || p.noKey,
    origin: local ? "cli://" + p.kind : new URL(p.baseUrl).origin,
    ...(local ? {} : { baseUrl: p.baseUrl, noKey: p.noKey, _url: p.baseUrl + "/chat/completions", _key: p.apiKey }),
  };
}

function updateConnection(file, body, models) {
  const data = readConnections(file);
  check(body && typeof body === "object", "连接参数缺失");
  const m = models.find(m => m.key === body.key);
  let selected = "";
  if (body.action === "remove") {
    check(m?.managed || m?.savedKey, "找不到已保存的连接");
    if (m.managed) data.profiles = data.profiles.filter(p => p.key !== m.key);
    else data.keys = data.keys.filter(k => k.provider !== m.provider || k.origin !== m.origin);
  } else if (body.action === "key") {
    check(m && !m.managed && !m.noKey && m.origin === body.origin, "模型配置已改变，请刷新设置");
    data.keys = data.keys.filter(k => k.provider !== m.provider || k.origin !== m.origin);
    data.keys.push({ provider: m.provider, origin: m.origin, apiKey: apiKey(body.apiKey) });
    selected = m.key;
  } else {
    check(body.action === "add" && typeof body.model === "string", "无效的连接参数");
    const model = body.model.trim();
    const kind = body.kind;
    const profile = { kind, model };
    if (kind === "api" || kind === "lmstudio") {
      check(model && model.length <= 200 && !/[\x00-\x1f]/.test(model), "请输入模型 ID");
      if (kind === "lmstudio") Object.assign(profile, studioAccess(body, models));
      else {
        profile.baseUrl = apiBase(body.baseUrl);
        profile.noKey = body.noKey === true;
        profile.apiKey = profile.noKey ? "" : apiKey(body.apiKey);
      }
    } else {
      check(typeof kind === "string" && Object.hasOwn(cli.names, kind) && cli.executable(kind), "未检测到该 CLI，请先安装并确认已加入 PATH");
      check(cli.validModel(kind, model), "请输入有效的 CLI 模型名");
    }
    // 同一连接再次保存只更新密钥。不同目标分配新 ID，避免历史记录被重新路由。
    const old = data.profiles.find(p => p.kind === kind && p.model === model && p.baseUrl === profile.baseUrl);
    selected = old?.key || "page/" + randomUUID();
    if (old) Object.assign(old, profile);
    else data.profiles.push({ ...profile, key: selected });
  }
  writeConnections(file, data);
  return selected;
}

module.exports = { readConnections, updateConnection, profileModel, studioList };
