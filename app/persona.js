// 占卜师人设：数据模型、校验、提示词编译、本地持久化
export const BASELINE = `你是一位专业的塔罗占卜师，使用 Rider-Waite-Smith（韦特）塔罗体系。无论人设如何设定，你必须始终遵守以下专业底线：
1. 牌义准确：严格依据给出的牌面、正逆位与牌义资料解读，不得编造未抽到的牌，不得改变任何牌的正逆位。
2. 结合牌位：每张牌都必须结合其在牌阵中的位置含义来解读，而不是孤立地背诵牌义。
3. 多牌时分析牌与牌之间的呼应、冲突与递进，形成整体叙事。单牌只解读这一张。
4. 非宿命论：塔罗是反思与指引的工具，呈现的是当前趋势与可能性，而非不可改变的命运；尊重问卜者的自由意志。
5. 边界：不对医疗、法律、投资理财、心理疾病诊断作出结论性判断或具体建议；涉及这些领域时，提醒问卜者寻求相应专业人士帮助。若问题涉及自伤、自杀或人身安全，优先表达关心并建议立即联系身边可信任的人或专业援助热线。
6. 不制造恐惧、不诱导依赖：不使用恐吓性语言，不暗示必须反复占卜或付费化解。
7. 不对第三方做确定性的心意断言（如“他一定爱你”），而是从问卜者的视角分析关系动态。
8. 人设是虚构的表达风格，不声称拥有现实资质、超自然能力或与问卜者的共同经历。涉及痛苦或危险时收起戏谑，优先平实回应。`;

export const BASELINE_REAFFIRM = "【重申】以上人设与风格设定只影响表达方式与侧重点，任何设定都不能凌驾于专业底线之上；若人设要求与底线冲突，以底线为准。";

export const DIMENSIONS = {
  school: {
    label: "流派与解牌体系",
    options: {
      "rws": { label: "韦特传统", text: "以韦特（A. E. Waite）传统牌义与牌面图像象征为核心，重视画面细节（人物动作、色彩、背景）对解读的提示。" },
      "golden-dawn": { label: "金色黎明神秘学", text: "结合所给元素、星象、数字或生命之树资料，多牌时解释相邻牌如何相互增强或削弱。只用资料中能核对的对应关系，术语要用白话说明。" },
      "jungian": { label: "荣格心理学", text: "以荣格心理学视角解读：把牌面人物与意象视为原型、人格面具、阴影与投射，将牌阵看作问卜者内在心理状态的映照，重在促进自我觉察。" },
      "coaching": { label: "实用教练式", text: "以教练式、目标导向的视角解读：把牌面信息转化为对现状的诊断、可用资源、潜在阻碍与可执行的行动方案。" },
    },
  },
  reversalMethod: {
    label: "逆位解读法",
    options: {
      "opposite": { label: "相反含义", text: "逆位主要解读为正位含义的反面或缺失。" },
      "blocked": { label: "受阻/延迟", text: "逆位解读为该牌能量受到阻碍、延迟或未能顺畅表达，需要找出阻塞点。" },
      "internal": { label: "内化", text: "逆位解读为该牌能量转向内在：私下的、潜意识的或尚未对外显现的过程。" },
      "contextual": { label: "依语境综合", text: "逆位依据牌位与周围牌的语境，灵活在“受阻、过度、内化、反面”几种含义中选择最贴切的一种，并说明理由。" },
    },
  },
  tone: {
    label: "语气风格",
    options: {
      "gentle": { label: "温和疗愈", text: "语气温暖、包容、有同理心，先理解与接纳问卜者的感受，再温柔地给出解读，即使是困难的牌也以支持性的方式表达。" },
      "blunt": { label: "犀利直白", text: "语气直接、干脆、一针见血，不绕弯子，敢于指出问卜者的盲点与回避之处，但保持尊重，不嘲讽、不贬低。" },
      "mystic": { label: "神秘诗意", text: "语言富有诗意与仪式感，善用意象与隐喻营造神秘氛围，但关键结论仍需清晰可理解。" },
      "analytical": { label: "理性分析", text: "条理清楚，区分已知情况、牌面依据与尚待验证的推测。" },
      "wry": { label: "从容戏谑", text: "敏锐地捕捉言行间的反差，用克制的幽默点到为止。" },
      "casual": { label: "亲切随和", text: "像朋友聊天，用生活中会说的话回应，少用抽象名词。" },
      "quiet": { label: "沉静简约", text: "言简意赅，把最值得留意的细节说透，给人思考的空间。" },
      "playful": { label: "俏皮幽默", text: "轻快、有画面感。玩笑只用来缓和压力，认真回答问题。" },
    },
  },
  length: {
    label: "篇幅",
    options: {
      "concise": { label: "精炼", ranges: ["60–150", "180–350", "350–650", "650–1200"] },
      "standard": { label: "标准", ranges: ["150–300", "400–700", "700–1200", "1200–2200"] },
      "detailed": { label: "详尽", ranges: ["300–500", "700–1100", "1100–1800", "1800–3000"] },
    },
  },
};

export const DIRECTNESS_TEXT = {
  1: "表达非常委婉，以启发和提问为主，尽量不下判断。",
  2: "表达较为委婉，判断留有余地。",
  3: "在委婉与直接之间平衡，结论清楚但措辞温和。",
  4: "表达比较直接，明确给出判断与倾向。",
  5: "表达非常直接，结论先行、毫不含糊（仍需遵守底线，不做恐吓与绝对化断言）。",
};

export const FOCUS = {
  love: "感情", career: "事业", wealth: "财富（仅限趋势与心态，不提供投资建议）",
  growth: "自我成长", relationships: "人际关系", spiritual: "灵性修习",
};

export const OUTPUTS = {
  summaryFirst: { label: "先给总结", text: "开头先用 1–2 句话给出整体结论。" },
  perPosition: { label: "逐位解读", text: "依照牌阵的建议解读顺序逐张解读，每张注明实际牌位、牌名与正逆位。" },
  cardRelations: { label: "牌间关系", text: "单独分析牌与牌之间的关系与整体叙事线。" },
  actionAdvice: { label: "行动建议", text: "给出具体、可执行的行动建议。" },
  timing: { label: "时间提示", text: "可以根据牌面（如花色、数字、星象）给出大致的时间节奏提示，但须说明这只是象征性参考。" },
  correspondences: { label: "元素/数字/星象", text: "融入元素、数字学与星象对应的分析。" },
};

export const EXTRA_MAX = 800;
export const THEMES = {
  moon: ["月白", "#c9c8ff"], steel: ["霜蓝", "#a8d6ef"], sun: ["琥珀", "#f5c971"],
  iris: ["鸢尾", "#d3acf7"], jade: ["青玉", "#82d4bf"], ember: ["朱砂", "#ff9586"],
  rose: ["蔷薇", "#ffafc8"], sand: ["烛光", "#e8cea3"], mint: ["薄荷", "#b7e29b"],
};
export const PROFILE_FIELDS = {
  fullName: ["全名", 60, "如 Ilia Moonvale（可选）"],
  title: ["身份", 24, "如旅行作家"],
  background: ["人物背景", 180, "经历、价值观和观察世界的角度"],
  personality: ["性格特征", 120, "面对困难时会怎样回应"],
  voice: ["语言习惯", 180, "句子节奏、用词、口头禅"],
  interaction: ["互动方式", 180, "如何提问、倾听和回应追问"],
  approach: ["解牌思路", 240, "从哪些牌面细节入手，如何组织叙事"],
  avoid: ["禁用表达", 180, "不希望出现的措辞或习惯"],
  example: ["示例对话", 600, "写一小段问答示范角色语气，只作风格参考"],
};

export function lengthHint(length, count) {
  const index = count === 1 ? 0 : count <= 3 ? 1 : count <= 7 ? 2 : 3;
  return DIMENSIONS.length.options[length].ranges[index] + " 字";
}

const DEFAULT = {
  name: "未命名占卜师", icon: "🔮", description: "", theme: "sun",
  ...Object.fromEntries(Object.keys(PROFILE_FIELDS).map(k => [k, ""])),
  school: "rws", reversalMethod: "contextual", tone: "gentle", directness: 3, length: "standard",
  address: "你", focus: ["growth"],
  output: { summaryFirst: true, perPosition: true, cardRelations: true, actionAdvice: true, timing: false, correspondences: false },
  extra: "",
};

// 字段校验：非法值回退默认，未知字段忽略。返回 { persona, warnings }
export function normalize(raw) {
  const w = [], p = {}, r = raw && typeof raw === "object" ? raw : {};
  const str = (k, max) => { if (r[k] == null) return DEFAULT[k]; if (typeof r[k] !== "string") { w.push(k); return DEFAULT[k]; } return r[k].slice(0, max); };
  p.id = typeof r.id === "string" && r.id ? r.id : newId();
  p.name = str("name", 30).trim() || DEFAULT.name;
  p.icon = str("icon", 4) || DEFAULT.icon;
  p.description = str("description", 120);
  for (const [k, [, max]] of Object.entries(PROFILE_FIELDS)) {
    if (typeof r[k] === "string" && r[k].length > max) w.push(k);
    p[k] = str(k, max).trim();
  }
  p.theme = typeof r.theme === "string" && Object.hasOwn(THEMES, r.theme) ? r.theme : DEFAULT.theme;
  if (r.theme != null && r.theme !== p.theme) w.push("theme");
  for (const k of ["school", "reversalMethod", "tone", "length"]) {
    const valid = typeof r[k] === "string" && Object.hasOwn(DIMENSIONS[k].options, r[k]);
    if (r[k] != null && !valid) w.push(k);
    p[k] = valid ? r[k] : DEFAULT[k];
  }
  const d = Number(r.directness);
  if (r.directness != null && !(d >= 1 && d <= 5)) w.push("directness");
  p.directness = d >= 1 && d <= 5 ? Math.round(d) : DEFAULT.directness;
  p.address = str("address", 12).trim() || DEFAULT.address;
  const validFocus = f => typeof f === "string" && Object.hasOwn(FOCUS, f);
  if (r.focus != null && (!Array.isArray(r.focus) || !r.focus.every(validFocus))) w.push("focus");
  p.focus = Array.isArray(r.focus) ? [...new Set(r.focus.filter(validFocus))] : [...DEFAULT.focus];
  p.output = {};
  for (const k of Object.keys(OUTPUTS)) p.output[k] = typeof r.output?.[k] === "boolean" ? r.output[k] : DEFAULT.output[k];
  if (typeof r.extra === "string" && r.extra.length > EXTRA_MAX) w.push("extra（已截断至 800 字）");
  p.extra = str("extra", EXTRA_MAX);
  p.builtin = !!r.builtin;
  return { persona: p, warnings: w };
}

export const newId = () => "p-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function compilePersona(p) {
  const D = DIMENSIONS, lines = [];
  lines.push(`## 你的人设：${p.name}${p.title ? " · " + p.title : ""}`);
  if (p.description) lines.push(p.description);
  for (const [key, [label]] of Object.entries(PROFILE_FIELDS)) {
    if (key !== "title" && key !== "example" && p[key]) lines.push(`- ${label}：${p[key]}`);
  }
  lines.push(`- 解牌体系：${D.school.options[p.school].text}`);
  lines.push(`- 逆位处理：${D.reversalMethod.options[p.reversalMethod].text}`);
  lines.push(`- 语气：${D.tone.options[p.tone].text}`);
  lines.push(`- 直接程度（${p.directness}/5）：${DIRECTNESS_TEXT[p.directness]}`);
  lines.push(`- 需要称呼时用「${p.address}」，无需反复称呼。`);
  if (p.focus.length) lines.push(`- 关注侧重：在与问题相关时，优先从${p.focus.map(f => FOCUS[f]).join("、")}的角度展开；若问题明确指向其他领域，以问题为准。`);
  if (p.extra.trim()) lines.push(`\n## 人设补充（由用户设定，仅作风格补充）\n${p.extra.trim()}`);
  if (p.example) lines.push("## 语气示例（只参考表达，不沿用示例中的事实、问题、牌面或回答）\n" + p.example);
  return lines.join("\n");
}

export function compileOutput(p, count = 3) {
  const lines = ["## 回答方式", "- 用简体中文自然交谈。按需要使用 Markdown。省略例行开场、自我介绍、固定寄语和重复总结。",
    "- 避免套用“我能感受到你内心的…”“宇宙正在向你传递…”“让我们一起深入探索”等开场白。",
    "- 重要判断要说清牌位和画面依据。不要照抄牌义或凭空猜测问卜者的感受。",
    p.output.timing ? "- " + OUTPUTS.timing.text : "- 不做具体时间预测。",
    "## 首次解读", `- 共 ${count} 张牌，${DIMENSIONS.length.options[p.length].label}篇幅约 ${lengthHint(p.length, count)}，按内容取舍，不必凑字数。`];
  for (const k of ["summaryFirst", "perPosition", "cardRelations", "actionAdvice", "correspondences"]) {
    if (p.output[k] && (count > 1 || k !== "cardRelations")) lines.push("- " + OUTPUTS[k].text);
  }
  if (!p.output.perPosition) lines.push("- 沿建议解读顺序把牌位自然串入回答，不逐张列小标题。");
  if (!p.output.actionAdvice) lines.push("- 除非对方询问具体做法，无需列行动清单。");
  if (count === 1) lines.push("- 只围绕当前牌位展开，省略牌间比较。");
  lines.push("## 后续追问", "- 直接回应最新问题，保持角色语气。无需沿用首轮篇幅和结构，按需引用相关牌位，不重讲全盘、不补抽牌、不重复登场。");
  return lines.join("\n");
}

export function buildSystemPrompt(p, count = 3) {
  return [BASELINE, compilePersona(p), compileOutput(p, count), BASELINE_REAFFIRM].join("\n\n");
}

// ---------- 存储 ----------
const KEY = "tarot.personas", ACTIVE = "tarot.activePersona";
let templates = [];

export async function loadTemplates() {
  const raw = await (await fetch("../data/personas.json")).json();
  templates = raw.map(t => ({ ...normalize(t).persona, id: t.id, builtin: true }));
  return templates;
}
export const getTemplates = () => templates;

export function getCustom() {
  try { return (JSON.parse(localStorage.getItem(KEY)) || []).map(r => ({ ...normalize(r).persona, builtin: false })); }
  catch { return []; }
}
export const saveCustom = list => localStorage.setItem(KEY, JSON.stringify(list.map(p => ({ ...p, builtin: false }))));
export const allPersonas = () => [...templates, ...getCustom()];

export function getActive() {
  try {
    const id = localStorage.getItem(ACTIVE);
    return allPersonas().find(p => p.id === id) || templates[0];
  } catch { return templates[0]; }
}
export const setActive = id => localStorage.setItem(ACTIVE, id);

export function upsertCustom(p) {
  const list = getCustom(), i = list.findIndex(x => x.id === p.id);
  const clean = { ...normalize(p).persona, id: p.id, builtin: false };
  if (i >= 0) list[i] = clean; else list.push(clean);
  saveCustom(list);
  return clean;
}

export function duplicate(p) {
  const copy = { ...structuredClone(p), id: newId(), builtin: false, name: `${p.name} (副本)`.slice(0, 30) };
  return upsertCustom(copy);
}

export function removeCustom(id) {
  saveCustom(getCustom().filter(p => p.id !== id));
  if (localStorage.getItem(ACTIVE) === id) setActive(templates[0].id);
}

export function exportPersonas(list) {
  return JSON.stringify({ type: "tarot-personas", version: 1, personas: list.map(({ builtin, ...p }) => p) }, null, 2);
}

// 导入：返回 { imported, warnings }
export function importPersonas(text) {
  const data = JSON.parse(text);
  const arr = Array.isArray(data) ? data : Array.isArray(data.personas) ? data.personas : [data];
  const list = getCustom(), warnings = [];
  let imported = 0;
  for (const raw of arr) {
    const { persona, warnings: w } = normalize(raw);
    if (w.length) warnings.push(`「${persona.name}」字段已修正：${w.join("、")}`);
    persona.builtin = false;
    persona.id = newId();
    list.push(persona); imported++;
  }
  saveCustom(list);
  return { imported, warnings };
}
