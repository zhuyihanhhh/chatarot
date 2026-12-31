import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as P from "../app/persona.js";
import { buildMessages, conversation } from "../app/reading.js";

const json = file => JSON.parse(readFileSync(new URL("../data/" + file + ".json", import.meta.url), "utf8"));
const personas = json("personas"), spreads = json("spreads"), deck = json("deck");
const byStem = Object.fromEntries(deck.map(d => [d.stem, d]));
function reading(spread) {
  const cards = spread.positions.map((_, i) => ({ stem: deck[i].stem, reversed: i % 2 === 0 }));
  return { question: "下个阶段值得留意什么？", time: Date.UTC(2026, 0, 1), spread, cards };
}

test("九位占卜师有独立表达与示例，原有模板 ID 不变", () => {
  assert.deepEqual(personas.map(p => p.name), ["伊莉娅", "凯德", "奥瑞昂", "维瑞斯", "布兰", "薇丝珀", "梅芙", "奥德林", "皮普"]);
  assert.deepEqual(personas.slice(0, 5).map(p => p.id), ["tpl-healer", "tpl-blunt", "tpl-golden-dawn", "tpl-jungian", "tpl-coach"]);
  for (const key of ["id", "icon", "theme", ...Object.keys(P.PROFILE_FIELDS)]) {
    assert.equal(new Set(personas.map(p => p[key])).size, 9, key);
  }
  for (const p of personas) {
    const { persona, warnings } = P.normalize(p);
    assert.deepEqual(warnings, []);
    assert.deepEqual(persona, { ...p, builtin: false });
    const prompt = P.buildSystemPrompt(persona);
    for (const key of Object.keys(P.PROFILE_FIELDS)) assert.ok(p[key] && prompt.includes(p[key]), key);
  }
});

test("九人 × 十七牌阵均遵循底线、牌阵顺序与抽牌正逆位，单牌不要求分析牌间关系", () => {
  assert.equal(spreads.length, 17);
  for (const persona of personas) for (const spread of spreads) {
    const r = reading(spread);
    const [system, user] = buildMessages(r, byStem, persona);
    assert.ok(system.content.startsWith(P.BASELINE) && system.content.endsWith(P.BASELINE_REAFFIRM));
    assert.ok(system.content.includes(P.lengthHint(persona.length, r.cards.length)));
    assert.match(system.content, /后续追问/);
    assert.doesNotMatch(system.content, /结尾以一句简短的寄语|按牌阵位置顺序/);
    if (r.cards.length === 1) assert.ok(!system.content.includes(P.OUTPUTS.cardRelations.text));
    const order = spread.readingOrder.map(i => `第${i}位「${spread.positions[i - 1].name}」`).join(" → ");
    assert.ok(user.content.includes(order));
    for (const c of r.cards) {
      const d = byStem[c.stem];
      assert.ok(user.content.includes(`${d.nameZh}（${d.nameEn}）· **${c.reversed ? "逆位" : "正位"}**`));
      assert.ok(user.content.includes((c.reversed ? d.reversed : d.upright).meaning));
    }
    assert.equal(user.content.includes("图像象征："), ["jungian", "golden-dawn"].includes(persona.school));
    assert.equal(user.content.includes("背景资料："), persona.school === "golden-dawn");
  }
});

test("篇幅随牌数和编辑选项变动，后续对话保留原角色", () => {
  assert.deepEqual([1, 3, 4, 7, 10, 12].map(n => P.lengthHint("standard", n)),
    ["150–300 字", "400–700 字", "700–1200 字", "700–1200 字", "1200–2200 字", "1200–2200 字"]);
  const messages = buildMessages(reading(spreads[0]), byStem, personas[8]);
  const next = conversation({ messages, turns: [{ content: "第一轮" }, { q: "为什么？" }] }, true);
  assert.equal(next[0].content, messages[0].content);
  assert.match(next[0].content, /皮普/);
  assert.equal(next.at(-1).content, "为什么？");
});

test("旧模板缺省兼容，新增字段限制与导入导出保持一致", t => {
  const storage = new Map();
  t.after(() => delete globalThis.localStorage);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: k => storage.get(k), setItem: (k, value) => storage.set(k, value),
  } });
  const old = { id: "p-old", name: "旧模板", extra: "请用口语", output: { perPosition: false } };
  storage.set("tarot.personas", JSON.stringify([old]));
  const legacy = P.getCustom()[0];
  assert.equal(legacy.id, old.id);
  assert.equal(legacy.output.perPosition, false);
  assert.match(P.buildSystemPrompt(legacy), /请用口语/);
  const { persona, warnings } = P.normalize({ theme: "constructor", voice: 12, example: "字".repeat(601) });
  assert.equal(persona.theme, "sun");
  assert.equal(persona.example.length, 600);
  assert.equal(warnings.length, 3);
  const copy = P.duplicate(personas[5]);
  const result = P.importPersonas(P.exportPersonas([copy]));
  assert.deepEqual(result, { imported: 1, warnings: [] });
  const imported = P.getCustom().at(-1);
  assert.notEqual(imported.id, copy.id);
  assert.deepEqual({ ...imported, id: copy.id }, copy);
});
