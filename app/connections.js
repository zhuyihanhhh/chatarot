import { availableModel } from "./reading.js";

async function request(path, body) {
  const response = await fetch(path, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "操作失败，请刷新后重试");
  return data;
}

// 只接收公开的配置摘要，口令只存在于密码框及本次保存请求。
export function showConnections(root, { status, selected, esc, onChange }) {
  const $ = selector => root.querySelector(selector);
  let tab = "cli", pending = false;
  const modeFor = m => m?.kind === "api" || m?.kind === "lmstudio" ? m.kind : "cli";
  const label = m => m.providerName + " · " + m.name;
  const option = (key, name, active, disabled = false) =>
    `<option value="${esc(key)}"${key === active ? " selected" : ""}${disabled ? " disabled" : ""}>${esc(name)}</option>`;
  function feedback(message, bad = false) {
    if (!root.isConnected) return;
    $("#connectMsg").textContent = message;
    $("#connectMsg").classList.toggle("err", bad);
  }

  function render() {
    const active = availableModel(status, selected);
    const models = status.models || [];
    const groups = new Map();
    for (const m of models) {
      if (!groups.has(m.providerName)) groups.set(m.providerName, []);
      groups.get(m.providerName).push(m);
    }
    const opts = [...groups].map(([name, entries]) => `<optgroup label="${esc(name)}">${entries.map(m => {
      const note = !m.hasKey ? (m.kind === "api" ? "未配置 Key" : "未检测到 CLI") : m.note || "";
      return option(m.key, m.name + (note ? " · " + note : ""), active?.key, !m.hasKey);
    }).join("")}</optgroup>`).join("");
    root.innerHTML = `
      <label for="sModel">新解读使用的模型</label>
      <div class="connection-row">
        <select id="sModel" ${active ? "" : "disabled"}>${active ? "" : '<option value="">请选择下方接入方式</option>'}${opts}</select>
        <button id="sReload" type="button">刷新</button>
      </div>
      <div class="muted small" id="modelHint"></div>
      <div class="connection-tabs" role="group" aria-label="接入方式">
        <button type="button" id="cliTab">本地 CLI</button>
        <button type="button" id="lmstudioTab">LM Studio</button>
        <button type="button" id="apiTab">API Key</button>
      </div>
      <form id="connectionForm" autocomplete="off">
        <div id="connectionFields"></div>
        <div class="connection-row actions">
          <button type="button" id="removeConnection" class="danger" hidden></button>
          <button type="submit" id="connectSave" class="primary">保存并使用</button>
        </div>
      </form>
      <p class="small" id="connectMsg" role="status"></p>`;
    const select = $("#sModel");
    const showTarget = () => {
      const m = models.find(x => x.key === select.value);
      $("#modelHint").textContent = m ? (modeFor(m) === "cli" ? label(m) : m.origin) + " · 已有对话沿用原模型" : "配置后立即生效，无需重启";
    };
    showTarget();
    select.onchange = () => {
      selected = select.value;
      onChange(status, selected);
      showTarget();
      fields(modeFor(models.find(x => x.key === selected)));
    };
    $("#sReload").onclick = () => update();
    for (const mode of ["cli", "lmstudio", "api"]) $("#" + mode + "Tab").onclick = () => fields(mode);
    if (active) selected = active.key;
    fields(active ? modeFor(active) : tab);
    if (status.error) feedback(status.error, true);
  }

  function fields(mode) {
    tab = mode;
    const api = mode === "api";
    const active = status.models.find(m => m.key === selected);
    for (const name of ["cli", "lmstudio", "api"]) $("#" + name + "Tab").setAttribute("aria-pressed", name === mode);
    const choices = status.models.filter(m => modeFor(m) === mode && (!api || !m.noKey || m.managed));
    if (mode === "lmstudio") return studioFields(choices.find(m => m === active) || choices[0]);
    const cli = status.cli || [];
    const toolKind = cli.find(c => c.kind === active?.kind)?.kind || cli.find(c => c.installed)?.kind;
    const first = choices.find(m => m === active) || choices[0];
    const params = api
      ? choices.map(m => option(m.key, label(m), first?.key)).join("") + option("new", "＋ 自定义兼容接口", first ? "" : "new")
      : cli.map(c => option(c.kind, c.name + (c.installed ? " · 已检测到" : " · 未检测到"), toolKind)).join("");
    $("#connectionFields").innerHTML = `
      <label for="source">${api ? "API 服务" : "命令行工具"}</label>
      <select id="source">${params}</select>
      <div id="sourceFields"></div>`;
    const source = $("#source");
    function details() {
      feedback("");
      const chosen = api ? choices.find(m => m.key === source.value) : null;
      const tool = !api && cli.find(c => c.kind === source.value);
      const profile = !api && (choices.find(m => m.kind === source.value && m.key === selected)
        || choices.find(m => m.kind === source.value));
      const extra = $("#sourceFields");
      const remove = $("#removeConnection"), save = $("#connectSave");
      const canRemove = chosen?.savedKey || chosen?.managed || profile?.managed;
      remove.hidden = !canRemove;
      remove.textContent = chosen?.savedKey ? "清除页面密钥" : "删除连接";
      remove.onclick = () => {
        if (!confirm(chosen?.savedKey ? "清除此厂商在页面保存的 Key？原有文件配置仍会生效。" : "删除此连接？本地占卜记录会保留。")) return;
        update({ action: "remove", key: (chosen || profile).key });
      };
      save.disabled = !api && !tool?.installed;
      save.textContent = api ? "保存并使用" : "使用此 CLI";
      if (api) {
        const custom = !chosen || chosen.managed;
        extra.innerHTML = `
          ${custom ? `<label for="apiBase">接口地址（Base URL）</label>
            <input id="apiBase" type="url" required maxlength="1024" placeholder="https://example.com/v1" value="${esc(chosen?.baseUrl)}">
            <label for="apiModel">模型 ID</label><input id="apiModel" required maxlength="200" value="${esc(chosen?.id)}" placeholder="填写服务商提供的模型名称">
            <label class="row"><input type="checkbox" id="apiNoKey" ${chosen?.noKey ? "checked" : ""}> 此接口无需密钥</label>`
          : `<p class="muted small">${esc(chosen.origin)} · ${chosen.savedKey ? "已保存页面密钥" : chosen.hasKey ? "已使用文件或环境变量配置" : "尚未配置密钥"}</p>`}
          <div id="keyEntry">
            <label for="apiKey">API Key</label>
            <input id="apiKey" type="password" autocomplete="new-password" spellcheck="false" maxlength="4096" required
              placeholder="${chosen?.hasKey ? "填入新 Key 可替换页面配置" : "粘贴 API Key"}">
          </div>
          <p class="small muted">密钥以明文保存在本机配置文件，页面不回显。已有厂商的 Key 对该厂商同一服务地址下的模型生效。</p>`;
        if (custom) {
          const toggle = () => {
            const skip = $("#apiNoKey").checked;
            $("#keyEntry").hidden = skip;
            $("#apiKey").disabled = skip;
            if (skip) $("#apiKey").value = "";
          };
          $("#apiNoKey").onchange = toggle;
          toggle();
        }
      } else {
        const help = source.value === "antigravity"
          ? "请安装独立的 Antigravity CLI（agy）并在终端登录。仅安装编辑器无法调用。"
          : "请安装 Codex CLI，或在 .env 中设置 CODEX_CLI_PATH 后重启服务。";
        extra.innerHTML = `
          <label for="cliModel">模型名（留空使用 CLI 默认模型）</label>
          <input id="cliModel" maxlength="150" value="${esc(profile?.id)}" placeholder="默认模型">
          <p class="muted small">${tool?.installed
            ? "沿用本机 CLI 的账号和配置。问题、牌面和对话可能发送到云端并产生费用。"
            : help}</p>`;
      }
      $("#connectionForm").onsubmit = e => {
        e.preventDefault();
        if (!api) return update({ action: "add", kind: source.value, model: $("#cliModel").value });
        const apiKey = $("#apiKey").value.trim();
        if (chosen && !chosen.managed) return update({ action: "key", key: chosen.key, origin: chosen.origin, apiKey });
        update({ action: "add", kind: "api", baseUrl: $("#apiBase").value, model: $("#apiModel").value,
          apiKey, noKey: $("#apiNoKey").checked });
      };
    }
    source.onchange = details;
    details();
  }

  function studioFields(profile) {
    const save = $("#connectSave"), remove = $("#removeConnection");
    save.textContent = "使用此模型";
    save.disabled = true;
    remove.hidden = !profile;
    remove.textContent = "删除连接";
    remove.onclick = () => {
      if (confirm("删除 LM Studio 连接「" + profile.id + "」？本地占卜记录会保留。"))
        update({ action: "remove", key: profile.key });
    };
    $("#connectionFields").innerHTML = `
      <label for="studioBase">本机服务地址</label>
      <input id="studioBase" type="url" required maxlength="1024" value="${esc(profile?.origin || "http://127.0.0.1:1234")}">
      <label for="studioToken">API Token（可选）</label>
      <input id="studioToken" type="password" autocomplete="new-password" maxlength="4096"
        placeholder="${profile && !profile.noKey ? "留空沿用此地址已保存的 Token" : "未启用认证时留空"}">
      <label for="studioModel">本地对话模型</label>
      <div class="connection-row">
        <select id="studioModel" required disabled></select>
        <button id="listLocal" type="button">读取模型</button>
      </div>
      <p class="muted small">请在 LM Studio 的开发者页面启动本地服务。读取列表不会加载模型，首次解读时可能需要等待加载。Token 明文保存在本机。</p>`;
    const base = $("#studioBase"), token = $("#studioToken"), model = $("#studioModel"), list = $("#listLocal");
    const access = () => ({ baseUrl: base.value, apiKey: token.value.trim(), key: profile?.key });
    let revision = 0;
    const reset = () => {
      revision++;
      model.innerHTML = option("", "请读取模型");
      model.disabled = save.disabled = true;
      list.disabled = false;
      feedback("");
    };
    base.oninput = () => { token.value = ""; reset(); };
    token.oninput = reset;
    list.onclick = async () => {
      const previous = model.value || profile?.id;
      reset();
      const current = revision;
      list.disabled = true;
      feedback("正在读取本机模型…");
      try {
        const { models } = await request("/api/lmstudio-models", access());
        if (!list.isConnected || current !== revision) return;
        if (!models.length) return feedback("未找到对话模型，请先在 LM Studio 中下载模型。", true);
        model.innerHTML = models.map(m => option(m.id, m.id + (m.loaded == null ? "" : m.loaded ? " · 已加载" : " · 未加载"), previous)).join("");
        model.disabled = save.disabled = false;
        if ($("#connectMsg").textContent === "正在读取本机模型…") feedback("已读取 " + models.length + " 个对话模型");
      } catch (err) {
        if (list.isConnected && current === revision) feedback(err.message, true);
      } finally {
        if (current === revision) list.disabled = false;
      }
    };
    $("#connectionForm").onsubmit = e => {
      e.preventDefault();
      if (!save.disabled) update({ ...access(), action: "add", kind: "lmstudio", model: model.value });
    };
    list.onclick();
  }

  async function update(body) {
    if (pending) return;
    pending = true;
    root.inert = true;
    feedback(body ? "正在保存…" : "正在刷新…");
    try {
      const result = body ? await request("/api/connections", body) : await request("/api/status");
      status = body ? result.status : result;
      if (body && result.selected) selected = result.selected;
      onChange(status, result.selected || null);
      if (!root.isConnected) return;
      render();
      if (!status.error) feedback(!body ? "模型列表已刷新" : body.action === "remove" ? "已清除本机配置" : "已保存并选用，下一次解读生效");
    } catch (err) {
      feedback(err.message, true);
    } finally {
      root.inert = false;
      pending = false;
    }
  }
  render();
}
