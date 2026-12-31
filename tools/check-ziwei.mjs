import test from "node:test";
import assert from "node:assert/strict";
import { birthTime, buildChart, changes } from "../ziwei/chart.mjs";
import { searchPlaces } from "../ziwei/places.mjs";
import regions from "../ziwei/vendor/cn-places.mjs";

globalThis.self = globalThis;
const { default: lib } = await import("../ziwei/vendor/iztro-2.7.1.min.js");
const make = (input = {}) => buildChart({ calendar: "solar", date: "2024-02-10", time: "00:00", gender: "女", ...input }, lib);

test("甲辰年正月初一：公农历同盘，空宫不挪用对宫星曜", () => {
  const c = make();
  assert.deepEqual(c.palaces, make({ calendar: "lunar", date: "2024-1-1" }).palaces);
  assert.equal(c.pillars, "甲辰 丙寅 甲辰 甲子");
  assert.deepEqual([c.type, c.direction, c.life.pillar, c.body.pillar, c.element], ["阳女", "逆行", "丙寅", "丙寅", "火六局"]);
  assert.deepEqual(c.palaces.map(p => p.major.map(s => s.name).join("/")), [
    "", "", "天同", "武曲/破军", "太阳", "天府", "天机/太阴", "紫微/贪狼", "巨门", "天相", "天梁", "廉贞/七杀",
  ]);
  assert.deepEqual(c.birth.flights.map(f => f.star), ["廉贞", "破军", "武曲", "太阳"]);
  assert.equal(c.palaces[3].major[0].self, "禄");
  assert.equal(c.palaces[c.life.opposite].major[0].incoming, "权");
});

test("闰二月实际日期、十五和十六安宫分界", () => {
  const lunar = d => make({ calendar: "lunar", leap: true, date: `2023-2-${d}` });
  assert.equal(lunar(1).clock.civilDate, "2023-03-22");
  assert.deepEqual(lunar(1).palaces, make({ date: "2023-03-22" }).palaces);
  assert.equal(lunar(15).life.pillar, "乙卯");
  assert.equal(lunar(16).life.pillar, "丙辰");
  assert.throws(() => lunar(30), /农历日期/);
  assert.throws(() => make({ calendar: "lunar", leap: true, date: "2024-02-01" }), /闰月/);
});

test("拒绝无效日期、时间、校时参数", () => {
  for (const date of ["1900-02-29", "2024-04-31", "2024-13-01", "2024-1-", "2101-01-01"]) assert.throws(() => make({ date }));
  for (const time of ["", "24:00", "12:60"]) assert.throws(() => make({ time }), /时间/);
  for (const longitude of [undefined, NaN, 180.1, -181]) assert.throws(() => make({ trueSolar: true, longitude, offset: 8 }), /经度/);
  for (const offset of [undefined, NaN, 15, -13]) assert.throws(() => make({ trueSolar: true, longitude: 0, offset }), /UTC/);
  assert.equal(make({ date: "2024-02-29" }).clock.civilDate, "2024-02-29");
});

test("真太阳时先校正再换日，临近时辰边界有提示", () => {
  const solar = { trueSolar: true, longitude: 120, offset: 8 };
  const west = make({ ...solar, time: "00:05", dayDivide: "current" });
  assert.equal(west.clock.localDate, "2024-02-09");
  assert.ok(Math.abs(west.clock.correction + 850) < 20);
  assert.equal(west.birth.pillar, "癸卯");
  const forward = make({ ...solar, time: "00:05" });
  assert.equal(forward.clock.chartDate, "2024-02-10");
  assert.deepEqual(forward.palaces, make().palaces);
  assert.equal(make({ ...solar, longitude: 135, time: "23:55" }).clock.localDate, "2024-02-11");
  assert.equal(make({ ...solar, time: "09:10" }).clock.branch, "辰");
  assert.equal(make({ ...solar, time: "09:10" }).clock.nearBoundary, true);
  assert.equal(make({ ...solar, time: "09:20" }).clock.branch, "巳");
});

test("子正换日提示覆盖午夜两侧，子初换日在 23 点提醒", () => {
  const at = (time, dayDivide = "current") => make({ time, dayDivide }).clock;
  for (const time of ["23:59", "00:01"]) {
    assert.equal(at(time).nearDayBoundary, true);
    assert.equal(at(time, "forward").nearBoundary, false);
  }
  assert.equal(at("23:50").nearDayBoundary, false);
  assert.equal(at("00:10").nearDayBoundary, false);
  assert.equal(at("23:01", "forward").nearDayBoundary, true);
  assert.equal(at("23:01").nearHourBoundary, true);
  assert.equal(at("09:01").nearDayBoundary, false);
  assert.equal(make({ time: "00:15", dayDivide: "current", trueSolar: true, offset: 8, longitude: 120 }).clock.nearDayBoundary, true);
});

test("查询时间精确到分钟，出生当日不能提前一分钟", () => {
  const c = make({ time: "16:30" });
  assert.throws(() => c.periods("2024-02-10", "16:29"), /早于出生/);
  assert.equal(c.periods("2024-02-10", "16:30").age, 1);
  assert.equal(c.periods("2024-02-10", "16:31").age, 1);
  assert.equal(c.periods("2024-02-11", "00:00").age, 1);
});

test("春节前后跨日校时，运限按查询当日重新校正，出生时刻为虚岁一岁", () => {
  for (const [date, time, longitude, dayDivide] of [
    ["2024-02-09", "23:55", 135, "current"], ["2024-02-10", "00:05", 120, "current"],
    ["2024-02-09", "22:55", 135, "forward"], ["2024-02-09", "23:05", 120, "forward"],
  ]) {
    const options = { date, time, trueSolar: true, longitude, offset: 8, dayDivide };
    const c = make(options);
    const period = c.periods(date, time);
    assert.equal(period.age, 1);
    assert.equal(period.lunar, c.lunar);
    assert.equal(period.layers[3].pillar, c.birth.pillar);
    assert.deepEqual(period.clock, c.clock);
    const later = c.periods("2025-11-01", "09:00");
    assert.deepEqual(later.clock, make({ ...options, date: "2025-11-01", time: "09:00" }).clock);
    assert.notEqual(later.clock.correction, c.clock.correction);
  }
});

test("历史北京时间按公历日期计算，夏令时的跳时与重复时刻要求手动确认", () => {
  const options = { date: "1989-07-01", time: "12:00", trueSolar: true, longitude: 120, offset: 8 };
  const c = make({ ...options, historicalBeijing: true });
  assert.equal(c.clock.offset, 9);
  assert.equal(c.clock.localTime, make({ ...options, offset: 9 }).clock.localTime);
  assert.equal(make(options).clock.offset, 8);
  assert.match(make({ ...options, byPlace: true }).clock.zoneHint, /历史北京时间/);
  assert.equal(make({ ...options, byPlace: true, historicalBeijing: true }).clock.zoneHint, "");
  assert.equal(make({ ...options, byPlace: true, date: "1989-12-01" }).clock.zoneHint, "");
  assert.equal(c.periods("1989-12-01", "12:00").clock.offset, 8);
  assert.throws(() => make({ ...options, historicalBeijing: true, date: "1986-05-04", time: "02:30" }), /不存在/);
  assert.throws(() => c.periods("1991-09-15", "01:30"), /重复/);
  assert.equal(make({ ...options, trueSolar: false, historicalBeijing: true }).clock.correction, 0);
});

test("离线地名支持全名、简称、跨级和直辖地区，重名不合并", () => {
  assert.equal(new Set(regions.map(([label]) => label)).size, regions.length);
  assert.ok(regions.every(([label, lng]) => label && Number.isFinite(lng) && lng >= 73 && lng <= 136));
  for (const query of ["杞县", "开封杞县", "河南 杞县", "河南省/开封市/杞县"]) {
    assert.deepEqual(searchPlaces(query).map(p => p.label), ["河南省 开封市 杞县"]);
  }
  assert.equal(searchPlaces("开封")[0].label, "河南省 开封市");
  assert.equal(searchPlaces("仙桃")[0].label, "湖北省 仙桃市");
  assert.equal(searchPlaces("新疆乌鲁木齐")[0].label, "新疆维吾尔自治区 乌鲁木齐市");
  assert.deepEqual(searchPlaces("朝阳区").map(p => p.label), ["北京市 朝阳区", "吉林省 长春市 朝阳区"]);
  assert.equal(searchPlaces("长春朝阳区").length, 1);
  assert.deepEqual(searchPlaces("  "), []);
  assert.deepEqual(searchPlaces("不存在的地名"), []);
});

test("地区代表经度与手填经度校时一致，同名地区能跨越时辰边界", () => {
  const input = { time: "09:15", trueSolar: true, offset: 8 };
  const [beijing, changchun] = searchPlaces("朝阳区");
  const west = make({ ...input, longitude: beijing.longitude });
  const east = make({ ...input, longitude: changchun.longitude });
  assert.equal(west.clock.branch, "辰");
  assert.equal(east.clock.branch, "巳");
  assert.notEqual(west.life.pillar, east.life.pillar);
  assert.deepEqual(make({ ...input, longitude: searchPlaces("杞县")[0].longitude }).clock,
    make({ ...input, longitude: 114.782629 }).clock);
});

test("核对时间与确认排盘一致：开关校正、跨日、子时及农历闰月", () => {
  const input = { calendar: "solar", gender: "女", date: "2024-02-10", time: "00:05", trueSolar: true, longitude: 120, offset: 8 };
  for (const values of [
    { trueSolar: false, longitude: NaN, offset: NaN },
    { dayDivide: "current" }, { dayDivide: "forward" },
    { time: "23:55", longitude: 135 },
    { calendar: "lunar", date: "2023-02-01", leap: true, time: "09:10" },
    { time: "09:15", longitude: searchPlaces("长春朝阳区")[0].longitude },
  ]) {
    const data = { ...input, ...values };
    const preview = birthTime(data, lib.astro);
    assert.deepEqual(preview, make(data).clock);
    const original = Date.parse(`${preview.civilDate}T${preview.civilTime}:00Z`);
    const corrected = Date.parse(`${preview.localDate}T${preview.localTime}Z`);
    assert.equal((corrected - original) / 1000, preview.correction);
  }
});

test("除夕晚子时不同换日规则互不污染，运限沿用本盘规则", () => {
  const eve = { date: "2024-02-09", time: "23:00" };
  const next = make(eve), current = make({ ...eve, dayDivide: "current" });
  assert.deepEqual(next.palaces, make().palaces);
  assert.equal(current.birth.pillar, "癸卯");
  assert.equal(next.periods(eve.date, eve.time).layers[3].pillar, "甲辰");
  assert.equal(current.periods(eve.date, eve.time).layers[3].pillar, "癸卯");
});

test("十二时辰、男女顺逆、十二宫、四化落宫及三方四正", () => {
  for (const gender of ["男", "女"]) for (let i = 0; i < 12; i++) {
    const c = make({ gender, time: `${String(2 * i).padStart(2, "0")}:00` });
    assert.equal(c.clock.branch, "子丑寅卯辰巳午未申酉戌亥"[i]);
    assert.equal(c.direction, gender === "男" ? "顺行" : "逆行");
    assert.equal(new Set(c.palaces.map(p => p.name)).size, 12);
    assert.equal(c.palaces.filter(p => p.body).length, 1);
    assert.equal(c.palaces.filter(p => p.origin).length, 1);
    assert.equal(new Set(c.palaces.flatMap(p => p.major.map(s => s.name))).size, 14);
    assert.equal(new Set(c.palaces.flatMap(p => p.ages)).size, 120);
    assert.equal(new Set(c.palaces.flatMap(p => p.years)).size, 120);
    for (const p of c.palaces) {
      assert.equal(c.palaces[p.opposite].opposite, p.index);
      assert.equal(new Set([p.index, p.opposite, ...p.trine]).size, 4);
      assert.deepEqual(p.flights.map(f => f.change), changes);
      for (const f of p.flights) {
        const dest = c.palaces[f.target];
        assert.ok([...dest.major, ...dest.minor].some(s => s.name === f.star));
      }
    }
  }
});

test("童限、大限、春节换年、流时及查询范围", () => {
  const c = make({ date: "2010-03-01", time: "21:30", gender: "男" });
  const original = JSON.stringify(c.palaces);
  assert.equal(c.periods("2010-03-01", "21:30").layers[1].name, "童限");
  assert.equal(c.periods("2014-01-31", "12:00").layers[1].name, "大限");
  assert.equal(c.periods("2026-02-16", "12:00").age, 16);
  const { age, layers } = c.periods("2026-02-17", "12:00");
  assert.equal(age, 17);
  assert.deepEqual(layers.map(l => l.name), ["本命", "大限", "小限", "流年", "流月", "流日", "流时"]);
  assert.deepEqual(layers[3].flights.map(f => f.star), ["天同", "天机", "文昌", "廉贞"]);
  assert.ok(c.palaces[layers[2].index].ages.includes(age));
  assert.ok(c.palaces[layers[3].index].years.includes(age));
  assert.notEqual(c.periods("2026-02-17", "14:00").layers[6].index, layers[6].index);
  assert.equal(JSON.stringify(c.palaces), original);
  assert.throws(() => c.periods("2009-12-01", "12:00"), /早于出生/);
  const old = make({ date: "1910-06-05" });
  assert.equal(old.periods("2029-12-01", "12:00").age, 120);
  assert.throws(() => old.periods("2030-12-01", "12:00"), /120/);
});
