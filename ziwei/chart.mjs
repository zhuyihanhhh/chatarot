const branches = "子丑寅卯辰巳午未申酉戌亥";
const minute = 60000, day = 86400000;
const dateOf = ms => new Date(ms).toISOString().slice(0, 10);
const timeOf = ms => new Date(ms).toISOString().slice(11, 19);

function parseDate(value) {
  if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(value)) throw new Error("请填写完整的年月日。");
  const [y, m, d] = value.split("-").map(Number);
  if (y < 1900 || y > 2100) throw new Error("支持 1900 至 2100 年。");
  if (m < 1 || m > 12 || d < 1 || d > 31) throw new Error("月份或日期超出范围。");
  return [y, m, d];
}

function solarDay(value) {
  const [y, m, d] = parseDate(value);
  const ms = Date.UTC(y, m - 1, d);
  if (new Date(ms).getUTCDate() !== d) throw new Error("该公历日期不存在。");
  return ms;
}

function birthDay(input, astro) {
  if (input.calendar === "solar") return solarDay(input.date);
  if (input.calendar !== "lunar") throw new Error("请选择公历或农历。");
  const [y, m, d] = parseDate(input.date);
  const leap = Boolean(input.leap);
  let natal;
  try {
    natal = astro.byLunar(input.date, 6, input.gender, leap, true, "zh-CN");
  } catch {
    throw new Error("该农历日期不存在，请检查大小月和闰月。");
  }
  const lunar = natal.rawDates.lunarDate;
  if (leap !== lunar.isLeap) throw new Error("该年没有所选的闰月。");
  if (y !== lunar.lunarYear || m !== lunar.lunarMonth || d !== lunar.lunarDay) {
    throw new Error("农历日期换算不一致，请核对年月日。");
  }
  return solarDay(natal.solarDate);
}

function clockMinutes(time) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("请填写正确的 24 小时时间。");
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

// 太阳几何平黄经、平近点角、偏心率和修正黄赤交角，按实际 UTC 瞬时估算均时差（分钟）。
function equationOfTime(utc) {
  const t = (utc / day - 10957.5) / 36525;
  const rad = Math.PI / 180;
  const l = (280.46646 + t * (36000.76983 + .0003032 * t)) * rad;
  const m = (357.52911 + t * (35999.05029 - .0001537 * t)) * rad;
  const e = .016708634 - t * (.000042037 + .0000001267 * t);
  const tilt = 23.439291 - .01300417 * t + .00256 * Math.cos((125.04 - 1934.136 * t) * rad);
  const y = Math.tan(tilt * rad / 2) ** 2;
  return 4 / rad * (y * Math.sin(2 * l) - 2 * e * Math.sin(m)
    + 4 * e * y * Math.sin(m) * Math.cos(2 * l) - .5 * y * y * Math.sin(4 * l)
    - 1.25 * e * e * Math.sin(2 * m));
}

// 钟表时间在夏令时切换日可能对应零个或两个时刻。用切换前后的偏移反查。
let beijingFormat;
function beijingOffset(civil) {
  try {
    beijingFormat ??= new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Shanghai", hourCycle: "h23",
      year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    });
  } catch {
    throw new Error("当前环境缺少历史时区数据，请手动填写 UTC 偏移。");
  }
  function offsetAt(utc) {
    const p = Object.fromEntries(beijingFormat.formatToParts(utc).map(({ type, value }) => [type, Number(value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - utc;
  }
  const offsets = new Set([offsetAt(civil - day), offsetAt(civil + day)]);
  const valid = [...offsets].filter(delta => offsetAt(civil - delta) === delta);
  if (!valid.length) throw new Error("历史北京时间在此处跳时，该钟表时间不存在，请核对输入。");
  if (valid.length > 1) throw new Error("历史北京时间在此处重复，请核对记录并手动指定 UTC 偏移。");
  return valid[0] / (60 * minute);
}

function clockAt(civil, input) {
  let longitudeMinutes = 0, equation = 0;
  let offset = null;
  if (input.trueSolar) {
    const { longitude } = input;
    offset = input.historicalBeijing ? beijingOffset(civil) : input.offset;
    if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) throw new Error("请填写经度，东经为正，西经为负，范围 −180 至 180。");
    if (!Number.isFinite(offset) || offset < -12 || offset > 14) throw new Error("请填写出生当时的 UTC 偏移，范围 −12 至 14 小时。");
    longitudeMinutes = 4 * (((longitude - 15 * offset + 540) % 360) - 180);
    equation = equationOfTime(civil - offset * 60 * minute);
  }
  const correction = Math.round((longitudeMinutes + equation) * 60);
  const local = civil + correction * 1000;
  const hour = new Date(local).getUTCHours();
  const timeIndex = Math.floor((hour + 1) / 2);
  const advances = timeIndex === 12 && input.dayDivide !== "current";
  const chartDate = dateOf(local + (advances ? day : 0));
  parseDate(chartDate);
  const seconds = ((local % day + day) % day) / 1000;
  const nearHourBoundary = Math.abs(seconds % 7200 - 3600) < 600;
  const nearDayBoundary = input.dayDivide === "current"
    ? Math.min(seconds, 86400 - seconds) < 600 : Math.abs(seconds - 23 * 3600) < 600;
  let zoneHint = "";
  if (input.trueSolar && input.byPlace && !input.historicalBeijing) {
    try {
      if (beijingOffset(civil) !== offset) zoneHint = "当日历史北京时间与固定 UTC+8 不同，请核对时区规则";
    } catch {
      zoneHint = "无法唯一确定历史北京时间，请核对当地钟表记录";
    }
  }
  return {
    civilDate: dateOf(civil), civilTime: timeOf(civil).slice(0, 5),
    localDate: dateOf(local), localTime: timeOf(local), chartDate, advances,
    trueSolar: Boolean(input.trueSolar), correction, longitudeMinutes, equation, offset, zoneHint,
    timeIndex, branch: branches[timeIndex % 12], nearHourBoundary, nearDayBoundary,
    nearBoundary: nearHourBoundary || nearDayBoundary,
  };
}

export function birthTime(input, astro) {
  if (!["男", "女"].includes(input.gender)) throw new Error("请选择性别。");
  return clockAt(birthDay(input, astro) + clockMinutes(input.time) * minute, input);
}

export const changes = ["禄", "权", "科", "忌"];
const palaceName = name => name === "命宫" ? name : (name === "仆役" ? "交友" : name) + "宫";

export function buildChart(input, lib = globalThis.iztro) {
  const clock = birthTime(input, lib.astro);
  const calibration = { ...input };
  const birthCivil = solarDay(clock.civilDate) + clockMinutes(clock.civilTime) * minute;
  const dayDivide = input.dayDivide === "current" ? "current" : "forward";
  const natal = lib.astro.withOptions({
    type: "solar", dateStr: clock.localDate, timeIndex: clock.timeIndex, gender: input.gender,
    language: "zh-CN", fixLeap: true,
    config: { dayDivide, yearDivide: "normal", horoscopeDivide: "normal", ageDivide: "normal", algorithm: "default" },
  });
  const [yearStem, yearBranch] = natal.rawDates.chineseDate.yearly;
  const yang = "甲丙戊庚壬".includes(yearStem);
  const positions = new Map();
  for (const p of natal.palaces) {
    for (const star of [...p.majorStars, ...p.minorStars]) positions.set(star.name, p.index);
  }
  const flights = names => names.map((star, i) => ({ star, change: changes[i], target: positions.get(star) }));
  const fromStem = stem => flights(lib.util.getMutagensByHeavenlyStem(stem));
  const palaces = natal.palaces.map(p => {
    const firstYear = (branches.indexOf(p.earthlyBranch) - branches.indexOf(yearBranch) + 12) % 12 + 1;
    return {
      index: p.index, name: palaceName(p.name), pillar: p.heavenlyStem + p.earthlyBranch,
      body: p.isBodyPalace, origin: p.isOriginalPalace,
      decade: p.decadal.range, ages: p.ages, years: p.ages.map((_, i) => firstYear + i * 12),
      cycles: { 长生: p.changsheng12, 博士: p.boshi12, 岁前: p.suiqian12, 将前: p.jiangqian12 },
      opposite: (p.index + 6) % 12, trine: [(p.index + 4) % 12, (p.index + 8) % 12],
      flights: fromStem(p.heavenlyStem),
    };
  });
  for (const p of palaces) {
    const at = natal.palaces[p.index];
    const starInfo = ({ name, brightness, mutagen }) => ({
      name, brightness, birth: mutagen,
      self: p.flights.find(f => f.star === name)?.change,
      incoming: palaces[p.opposite].flights.find(f => f.star === name)?.change,
    });
    p.major = at.majorStars.map(starInfo);
    p.minor = at.minorStars.map(starInfo);
    p.other = at.adjectiveStars.map(starInfo);
  }
  const life = palaces.find(p => p.name === "命宫");
  const birth = { name: "本命", pillar: yearStem + yearBranch, index: life.index, flights: fromStem(yearStem) };

  function periods(date, time) {
    const civil = solarDay(date) + clockMinutes(time) * minute;
    if (civil < birthCivil) throw new Error("查询时间不能早于出生时间。");
    const target = clockAt(civil, calibration);
    // iztro 按 timeIndex 和本盘的换日规则处理晚子时，传入校正日可避免重复进位。
    const scope = natal.horoscope(target.localDate, target.timeIndex);
    const age = scope.age.nominalAge;
    if (age < 1 || age > 120) throw new Error("运限查询范围为虚岁 1 至 120 岁。");
    const layers = [birth];
    for (const item of [scope.decadal, scope.age, scope.yearly, scope.monthly, scope.daily, scope.hourly]) {
      layers.push({ name: item.name, pillar: item.heavenlyStem + item.earthlyBranch,
        index: item.index, flights: flights(item.mutagen) });
    }
    return { age, layers, lunar: scope.lunarDate, clock: target };
  }

  return {
    clock, dayDivide, palaces, life, body: palaces.find(p => p.body), birth, periods,
    type: (yang ? "阳" : "阴") + natal.gender, direction: yang === (natal.gender === "男") ? "顺行" : "逆行",
    lunar: natal.lunarDate, pillars: natal.chineseDate, element: natal.fiveElementsClass,
    lifeLord: natal.soul, bodyLord: natal.body,
  };
}
