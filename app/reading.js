// AI 解读：构造提示词、SSE 流式请求、轻量 Markdown 渲染
import { buildSystemPrompt } from "./persona.js";

// 年度牌阵：第 n 月 → 具体年月（从占卜当月起算）
export function positionName(spread, i, date = new Date()) {
  const pos = spread.positions[i];
  if (!spread.months) return pos.name;
  const d = new Date(date.getFullYear(), date.getMonth() + i, 1);
  return `${pos.name}（${d.getFullYear()}年${d.getMonth() + 1}月）`;
}

export function readingOrderOf(spread) {
  return spread.readingOrder || spread.positions.map((_, i) => i + 1);
}

export function buildUserMessage({ question, spread, cards, flipOrder, flipMode, time }, deckMap, persona) {
  const when = time ? new Date(time) : new Date();
  const today = when.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "long" });
  const order = readingOrderOf(spread);
  const label = n => `第${n}位「${spread.positions[n - 1].name}」`;
  const lines = [
    `# 占卜请求`,
    `- 日期：${today}`,
    `- 问题：${question && question.trim() ? question.trim() : "（无特定问题，请做综合运势解读）"}`,
    `- 牌阵：${spread.name}（${spread.positions.length} 张）— ${spread.description}`,
    ``, `# 牌阵解读方法`,
    `- 建议解读顺序：${order.map(label).join(" → ")}`,
  ];
  if (spread.guide) lines.push(`- 解读要点：${spread.guide}`);
  if (flipOrder && flipOrder.length) {
    const manual = flipMode === "manual" || flipMode === "mixed";
    lines.push(``, `# 翻牌记录`);
    if (manual) {
      const same = flipOrder.join() === order.join();
      lines.push(`- 问卜者亲手翻牌的顺序：${flipOrder.map(label).join(" → ")}${flipMode === "mixed" ? "（之后其余牌一次性翻开）" : ""}`);
      lines.push(`- ${same ? "与建议解读顺序一致。" : `与建议解读顺序不同；问卜者最先翻开的是${label(flipOrder[0])}。`}`);
    } else {
      lines.push(`- 问卜者选择了一次性全部翻开（按建议顺序自动翻牌）。`);
    }
  }
  lines.push(``, `# 抽到的牌（按牌位编号；牌位由抽牌顺序决定）`);
  spread.positions.forEach((pos, i) => {
    const c = cards[i], d = deckMap[c.stem], o = c.reversed ? d.reversed : d.upright;
    lines.push(
      ``, `## 第 ${i + 1} 位 · ${positionName(spread, i, when)}（${pos.meaning}）`,
      `- 牌：${d.nameZh}（${d.nameEn}）· **${c.reversed ? "逆位" : "正位"}**`,
      `- 类别：${d.arcana === "major" ? "大阿卡纳" : "小阿卡纳 · " + { wands: "权杖", cups: "圣杯", swords: "宝剑", pentacles: "星币" }[d.suit]}；元素：${d.element}；对应：${d.astrology}`,
      `- 牌面：${d.imagery}`,
      `- ${c.reversed ? "逆位" : "正位"}关键词：${o.keywords.join("、")}`,
      `- ${c.reversed ? "逆位" : "正位"}牌义参考：${o.meaning}`,
    );
    // 仅给需要象征分析的角色补充资料，大牌阵缩短单张资料，留出追问空间。
    if (persona?.output.correspondences || ["golden-dawn", "jungian"].includes(persona?.school)) {
      const long = cards.length > 7;
      const symbols = d.symbols?.slice(0, long ? 1 : 2).map(s => s.name + "（" + s.meaning + "）");
      if (symbols?.length) lines.push("- 图像象征：" + symbols.join("、"));
      if (d.intro && persona.school === "golden-dawn") {
        lines.push("- 背景资料：" + d.intro.split(/(?<=。)/).slice(0, long ? 1 : 2).join(""));
      }
    }
  });
  lines.push(
    ``, `# 关于顺序的解读规则`,
    `- 每张牌的含义只由「牌位 + 牌面 + 正逆位」决定；翻牌顺序不会改变任何一张牌的含义或吉凶。`,
    `- 请按上面的「建议解读顺序」组织叙事（这是该牌阵的传统阅读路径），并遵循「解读要点」中的牌位对照关系。`,
    `- 手动翻牌顺序仅作记录，不能据此推断问卜者的心理。无需复述翻牌过程。`,
    ``, `请依据以上信息进行解读。`,
  );
  return lines.join("\n");
}

export function buildMessages(reading, deckMap, persona) {
  return [
    { role: "system", content: buildSystemPrompt(persona, reading.cards.length) },
    { role: "user", content: buildUserMessage(reading, deckMap, persona) },
  ];
}

export function availableModel(status, selected) {
  const usable = status.models.filter(m => m.hasKey);
  return usable.find(m => m.key === selected) || usable.find(m => m.key === status.default) || usable[0] || null;
}

// 历史记录只保留最初的提示词作为基准。重新构造上下文，跳过没有有效回答的轮次。
export function conversation(sess, pending = false) {
  const messages = sess.messages.slice(0, 2);
  sess.turns.forEach((turn, i) => {
    const last = pending && i === sess.turns.length - 1;
    if (!last && (turn.error || !turn.content?.trim())) return;
    if (turn.q) messages.push({ role: "user", content: turn.q });
    if (!last) messages.push({ role: "assistant", content: turn.content });
  });
  return messages;
}

// 流式请求；onDelta 收到的是截至本次更新的累计内容。
export async function streamChat({ messages, model, origin, signal, onDelta }) {
  const r = await fetch("/api/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, model, origin }), signal,
  });
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || `HTTP ${r.status}`), { code: body.code });
  }
  if (!r.body) throw new Error("模型未返回内容，请重试");
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = "", content = "", reasoning = "", finished = false, doneMarker = false;
  function consume(line) {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data) return;
    if (data === "[DONE]") { doneMarker = true; return; }
    let j;
    try { j = JSON.parse(data); } catch { throw new Error("解读数据不完整，请重试"); }
    if (j.error) throw new Error(typeof j.error === "string" ? j.error : j.error.message || "模型返回错误");
    const choice = j.choices?.[0], d = choice?.delta || {};
    const rc = d.reasoning_content || (typeof d.reasoning === "string" ? d.reasoning : "");
    if (rc) reasoning += rc;
    if (d.content) content += d.content;
    if (rc || d.content) onDelta({ content, reasoning });
    if (choice?.finish_reason) {
      if (choice.finish_reason !== "stop") throw new Error("回答未完成（" + choice.finish_reason + "）");
      finished = true;
    }
  }
  try {
    while (!doneMarker) {
      const { value, done } = await reader.read();
      buf += dec.decode(value, { stream: !done });
      const lines = buf.split("\n");
      buf = done ? "" : lines.pop();
      for (const line of lines) {
        consume(line.trim());
        if (doneMarker) break;
      }
      if (done) break;
    }
    if (!doneMarker && !finished) throw new Error("连接提前结束，回答不完整，请重试");
    if (!content.trim()) throw new Error("模型未返回正文，请重试");
    return { content, reasoning };
  } finally {
    reader.cancel().catch(() => {});
  }
}

// ---------- 轻量 Markdown ----------
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = s => esc(s)
  .replace(/`([^`]+)`/g, "<code>$1</code>")
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");

export function renderMarkdown(md) {
  const out = [], lines = md.replace(/\r/g, "").split("\n");
  let list = null, para = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.tag}>${list.items.map(i => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`); list = null; } };
  for (const raw of lines) {
    const line = raw.trimEnd();
    let m;
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { flushPara(); flushList(); const h = Math.min(4, m[1].length + 1); out.push(`<h${h}>${inline(m[2])}</h${h}>`); continue; }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) { flushPara(); flushList(); out.push("<hr>"); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { flushPara(); flushList(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
    if ((m = line.match(/^\s*[-*+]\s+(.*)$/)) || (m = line.match(/^\s*\d+[.)、]\s+(.*)$/))) {
      flushPara();
      const tag = /^\s*\d/.test(line) ? "ol" : "ul";
      if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
      list.items.push(m[1]); continue;
    }
    flushList(); para.push(line);
  }
  flushPara(); flushList();
  return out.join("");
}
