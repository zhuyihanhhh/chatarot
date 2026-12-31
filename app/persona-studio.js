import * as P from "./persona.js";
import { buildMessages, renderMarkdown, streamChat } from "./reading.js";

// 内置角色使用主题色线稿，自定义角色沿用用户选择的图标。
const emblems = {
  "tpl-healer": '<path d="M28 9a16 16 0 1 0 11 24A16 16 0 0 1 28 9Z"/><path d="m33 11 1.8 5.2L40 18l-5.2 1.8L33 25l-1.8-5.2L26 18l5.2-1.8Z" fill="currentColor"/>',
  "tpl-blunt": '<path d="M23 31 10 15l-1-6 6 1 16 13M29 31l8 8m-7-4 5-5M10 39l9-9m-6 0 5 5M16 27 33 10l6-1-1 6-17 17Z"/><path d="m22 26 10-10"/>',
  "tpl-golden-dawn": '<circle cx="24" cy="24" r="13"/><path d="m24 5 4 14 13-3-9 9 9 8-13-3-4 13-4-13-13 3 9-8-9-9 13 3Z"/><circle cx="24" cy="24" r="3" fill="currentColor"/>',
  "tpl-jungian": '<ellipse cx="24" cy="22" rx="13" ry="16"/><path d="M24 6v32m-8 4h16M12 26q12-18 24 0-12 13-24 0Z"/><circle cx="24" cy="25" r="4" fill="currentColor"/>',
  "tpl-coach": '<circle cx="24" cy="24" r="16"/><path d="M24 5v6m0 26v6M5 24h6m26 0h6M14 34l6-14 14-6-6 14Z"/><path d="m20 20 8 8 6-14Z" fill="currentColor"/>',
  "tpl-witch": '<path d="M23 5c4 11-16 16-12 28 3 10 24 11 26-3 1-6-2-10-4-13 0 4-1 6-4 7 4-11-3-17-6-19Z"/><path d="M24 39c-9-2-6-9 0-15-1 6 9 9 0 15Z" fill="currentColor"/>',
  "tpl-friend": '<path d="M13 8h22c2 14-1 21-11 21S11 22 13 8Zm0 10c9-5 14 6 22 0M24 29v11m-8 0h16"/><path d="M17 13h5"/>',
  "tpl-hermit": '<path d="M24 6c2 5 6 7 5 11 0 6-10 6-10 0 0-3 3-5 5-11Z" fill="currentColor"/><path d="M24 19v6m-7 13V25h14v13m-21 0h28l-5 4H15Zm-4-22H8m27 0h5M16 9l-3-3m19 3 3-3"/>',
  "tpl-cat": '<path fill="#130e22" d="m10 22 1-13 10 7h6l10-7 1 13c7 23-35 23-28 0Z"/><path d="m15 24 5 2m8 0 5-2m-11 6 2 2 2-2m-12 0-8-1m8 4-7 2m27-5 8-1m-8 4 7 2M24 8v4m-2-2h4"/>',
};

export function avatar(p, esc) {
  const art = p.builtin && Object.hasOwn(emblems, p.id) && emblems[p.id];
  return `<span class="pm-avatar" aria-hidden="true">${art
    ? `<svg viewBox="0 0 48 48" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`
    : esc(p.icon)}</span>`;
}

export function editorHTML(p, edit, esc) {
  const choice = k => {
    const dim = P.DIMENSIONS[k];
    return `<label for="f_${k}">${dim.label}</label><div>${edit
      ? `<select id="f_${k}">${Object.entries(dim.options).map(([v, o]) => `<option value="${v}" ${p[k] === v ? "selected" : ""}>${o.label}</option>`).join("")}</select>`
      : dim.options[p[k]].label}</div>`;
  };
  const field = key => {
    const [label, max, hint] = P.PROFILE_FIELDS[key];
    if (!edit && !p[key]) return "";
    const input = key === "title" || key === "fullName"
      ? `<input id="f_${key}" maxlength="${max}" value="${esc(p[key])}" placeholder="${hint}">`
      : `<textarea id="f_${key}" rows="${key === "example" ? 4 : 2}" maxlength="${max}" placeholder="${hint}">${esc(p[key])}</textarea>`;
    return `<label for="f_${key}">${label}</label><div class="extra">${edit ? input : esc(p[key])}</div>`;
  };
  const example = p.example?.split("\n") || [];
  const accent = P.THEMES[p.theme][1];
  return `
    <section class="pm-intro" style="--accent:${accent}">
      <div class="pm-head">
        ${edit ? `<input id="fIcon" aria-label="图标" class="icon-in" maxlength="4" value="${esc(p.icon)}"><input id="fName" aria-label="名称" maxlength="30" value="${esc(p.name)}" placeholder="名称">`
          : `${avatar(p, esc)}<div><h2>${esc(p.name)}</h2>
             ${p.fullName ? `<p class="pm-fullname">${esc(p.fullName)}</p>` : ""}
             <p class="pm-title">${esc(p.title || "自定义占卜师")}</p></div>`}
      </div>
      ${edit ? `<input id="fDesc" aria-label="简介" maxlength="120" value="${esc(p.description)}" placeholder="一句话简介（可选）">` : `<p>${esc(p.description)}</p>`}
      ${!edit && p.example ? `<blockquote class="pm-quote"><small>示例对话</small>
        ${example.map(line => `<p>${esc(line)}</p>`).join("")}</blockquote>` : ""}
    </section>
    <div class="pm-actions">
      ${edit ? `<button class="primary" id="saveBtn">保存</button><button id="cancelBtn">取消</button>`
        : `<button class="primary" id="useBtn">使用此人设</button>${p.builtin
          ? `<button id="dupBtn">复制为自定义</button>`
          : `<button id="editBtn">编辑</button><button id="dupBtn">复制</button><button id="delBtn" class="danger">删除</button>`}`}
      <button id="tryBtn" aria-expanded="false" aria-controls="trial">试聊</button>
      <button id="previewBtn" aria-expanded="false" aria-controls="promptPreview">预览提示词</button>
    </div>
    <section id="trial" class="pm-tool" hidden></section>
    <section id="promptPreview" class="pm-tool" hidden>
      <label>预览牌阵 <select id="previewSpread"></select></label>
      <pre class="preview" id="previewBox"></pre>
    </section>
    <details class="baseline"><summary>专业底线（固定，不可修改）</summary><pre>${esc(P.BASELINE)}</pre></details>
    <h3>人物设定</h3>
    <div class="form">
      ${edit ? field("fullName") + field("title") + `<label for="fTheme">主题色</label><select id="fTheme">${Object.entries(P.THEMES)
        .map(([id, [label]]) => `<option value="${id}" ${id === p.theme ? "selected" : ""}>${label}</option>`).join("")}</select>` : ""}
      ${["background", "personality", "voice", "interaction", "approach", "avoid"].map(field).join("")}
      ${edit ? field("example") : ""}
      ${edit || p.extra ? `<label for="fExtra">人设补充</label><div>${edit
        ? `<textarea id="fExtra" rows="3" maxlength="${P.EXTRA_MAX}" placeholder="其他个人偏好">${esc(p.extra)}</textarea><div class="muted small" id="extraCount">${p.extra.length} / ${P.EXTRA_MAX}</div>`
        : `<div class="extra">${esc(p.extra)}</div>`}</div>` : ""}
    </div>
    <h3>解读偏好</h3>
    <div class="form">
      ${choice("school")}${choice("reversalMethod")}${choice("tone")}
      <label for="fDir">直接程度</label><div>${edit ? `<input type="range" id="fDir" min="1" max="5" step="1" value="${p.directness}"> ` : ""}<span id="dirText">${p.directness} · ${esc(P.DIRECTNESS_TEXT[p.directness])}</span></div>
      ${choice("length")}
      <label for="fAddr">称呼</label><div>${edit ? `<input id="fAddr" maxlength="12" value="${esc(p.address)}">` : esc(p.address)}</div>
      <label>关注点</label><div class="checks">${Object.entries(P.FOCUS).map(([k, v]) => edit
        ? `<label><input type="checkbox" name="focus" value="${k}" ${p.focus.includes(k) ? "checked" : ""}>${esc(v.split("（")[0])}</label>`
        : p.focus.includes(k) ? `<span class="tag">${esc(v.split("（")[0])}</span>` : "").join("") || "随问题而定"}</div>
      <label>输出结构</label><div class="checks">${Object.entries(P.OUTPUTS).map(([k, v]) => edit
        ? `<label><input type="checkbox" name="out" value="${k}" ${p.output[k] ? "checked" : ""}>${v.label}</label>`
        : p.output[k] ? `<span class="tag">${v.label}</span>` : "").join("") || "自然对话"}</div>
    </div>`;
}

// 试聊使用独立的固定样牌，不读取本次占卜内容，也不写入历史。
export function bindStudio(ed, { spreads, spread, deckMap, models, preferred, read, esc }) {
  const $ = id => ed.querySelector("#" + id);
  const trial = $("trial"), preview = $("promptPreview"), picker = $("previewSpread");
  const choices = models.filter(m => m.hasKey);
  const sample = spreads.find(s => s.id === "three");
  const cards = ["RWSa-C-02", "RWSa-T-09", "RWSa-S-QU"].map((stem, i) => ({ stem, reversed: i === 0 }));
  let controller, messages = [], firstQuestion;
  picker.innerHTML = spreads.map(s => `<option value="${esc(s.id)}">${esc(s.name)} · ${s.positions.length} 张</option>`).join("");
  picker.value = spread?.id || sample.id;
  const updatePreview = () => {
    const count = spreads.find(s => s.id === picker.value).positions.length;
    $("previewBox").textContent = P.buildSystemPrompt(read(), count);
  };
  picker.onchange = updatePreview;
  $("previewBtn").onclick = () => {
    preview.hidden = !preview.hidden;
    $("previewBtn").setAttribute("aria-expanded", !preview.hidden);
    if (!preview.hidden) updatePreview();
  };
  trial.innerHTML = choices.length ? `
    <form id="trialForm">
      <label>试聊模型 <select id="trialModel">${choices.map(m =>
        `<option value="${esc(m.key)}" ${m.key === preferred ? "selected" : ""}>${esc(m.providerName)} · ${esc(m.name)}</option>`).join("")}</select></label>
      <p class="small" id="trialOrigin"></p>
      <p class="trial-cards">${cards.map((c, i) => `<span>${esc(sample.positions[i].name)} · ${esc(deckMap[c.stem].nameZh)}${c.reversed ? "逆" : "正"}</span>`).join("")}</p>
      <p class="muted small">固定样牌。发送时会使用当前草稿和所选模型，可能联网并产生费用。试聊不写入占卜记录。</p>
      <div id="trialLog" role="log"></div>
      <textarea id="trialQuestion" aria-label="试聊问题" rows="2" required maxlength="500">最近总是我先联系，我还要继续主动吗？</textarea>
      <div class="pm-actions"><button class="primary" id="trialSend">发送试聊</button>
        <button type="button" id="trialStop" hidden>停止</button>
        <button type="button" id="trialClear">重新试聊</button></div>
      <p class="small" id="trialStatus" role="status"></p>
    </form>` : `<p>尚无可用模型。请先在「设置」中配置连接。你仍可以查看示例对话和预览提示词。</p>`;
  const cancel = () => { controller?.abort(); controller = null; };
  $("tryBtn").onclick = () => {
    trial.hidden = !trial.hidden;
    $("tryBtn").setAttribute("aria-expanded", !trial.hidden);
    if (trial.hidden) controller?.abort();
  };
  const model = () => choices.find(m => m.key === $("trialModel").value);
  function reset() {
    if (!choices.length) return;
    cancel();
    messages = [];
    $("trialLog").replaceChildren();
    $("trialQuestion").value = firstQuestion || $("trialQuestion").defaultValue;
    $("trialOrigin").textContent = "发送目标 · " + model().origin;
    $("trialStatus").textContent = "";
    busy(false);
  }
  function busy(value) {
    $("trialSend").disabled = $("trialQuestion").disabled = value;
    $("trialStop").hidden = !value;
    $("trialSend").textContent = messages.length ? "发送追问" : "发送试聊";
  }
  ed.oninput = event => {
    if (trial.contains(event.target) || preview.contains(event.target)) return;
    if (event.target.id === "fTheme") ed.querySelector(".pm-intro").style.setProperty("--accent", P.THEMES[event.target.value][1]);
    if (!preview.hidden) updatePreview();
    if (controller || messages.length) {
      reset();
      $("trialStatus").textContent = "人设已修改，下次发送将使用最新草稿重新试聊。";
    }
  };
  if (!choices.length) return cancel;
  reset();
  $("trialModel").onchange = reset;
  $("trialClear").onclick = reset;
  $("trialStop").onclick = () => controller?.abort();
  $("trialForm").onsubmit = async event => {
    event.preventDefault();
    const question = $("trialQuestion").value.trim();
    if (!question || controller) return;
    if (!messages.length) firstQuestion = question;
    const target = model();
    const request = messages.length ? [...messages, { role: "user", content: question }]
      : buildMessages({ question, spread: sample, cards }, deckMap, read());
    const run = controller = new AbortController();
    const log = $("trialLog"), q = document.createElement("p"), a = document.createElement("div");
    q.className = "trial-q";
    q.textContent = question;
    a.className = "md";
    log.append(q, a);
    busy(true);
    $("trialStatus").textContent = "正在等候回答…";
    try {
      const answer = await streamChat({ messages: request, model: target.key, origin: target.origin, signal: run.signal,
        onDelta({ content }) {
          if (controller !== run) return;
          a.innerHTML = renderMarkdown(content);
          log.scrollTop = log.scrollHeight;
        } });
      if (controller !== run || run.signal.aborted) return;
      messages = [...request, { role: "assistant", content: answer.content }];
      $("trialQuestion").value = "";
      $("trialQuestion").placeholder = "继续追问…";
      $("trialStatus").textContent = "";
    } catch (err) {
      if (controller !== run) return;
      q.remove(); a.remove();
      $("trialStatus").textContent = run.signal.aborted ? "已停止，问题已保留。" : err.message;
    } finally {
      if (controller === run) { controller = null; busy(false); }
    }
  };
  return cancel;
}
