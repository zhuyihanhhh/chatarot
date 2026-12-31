import { birthTime, buildChart, changes } from "./chart.mjs";
import { searchPlaces } from "./places.mjs";

const $ = id => document.getElementById(id);
const birth = $("birth"), board = $("board");
const tabs = [...document.querySelectorAll('[role="tab"]')];
let chart;

function showTab(tab) {
  for (const button of tabs) {
    const selected = tab === button;
    button.setAttribute("aria-selected", selected);
    button.tabIndex = selected ? 0 : -1;
    $(button.getAttribute("aria-controls")).hidden = !selected;
  }
}

tabs.forEach((tab, i) => {
  tab.onclick = () => showTab(tab);
  tab.onkeydown = event => {
    const index = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    const next = tabs[(index + tabs.length) % tabs.length];
    showTab(next);
    next.focus();
  };
});

function compass(p) {
  const canvas = $("compass"), ctx = canvas.getContext("2d");
  canvas.width = canvas.height = 800;
  ctx.setTransform(2, 0, 0, 2, 400, 400);
  function circle(radius, color) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  circle(194, "#b79c654d");
  circle(171, "#b79c654d");
  circle(150, "#b79c652b");
  for (let i = 0; i < 120; i++) {
    ctx.save();
    ctx.rotate((i - 45) * Math.PI / 60);
    const index = i / 10;
    const focus = p.index === index;
    const related = p.trine.includes(index) || p.opposite === index;
    ctx.fillStyle = focus ? "#ffd791" : related ? "#91d5bc" : "#b79c658c";
    ctx.fillRect(-.6, -194, 1.2, i % 10 === 0 ? 20 : i % 5 === 0 ? 11 : 5);
    if (i % 10 === 0) {
      ctx.translate(0, -160);
      ctx.rotate(Math.PI / 4);
      const size = focus ? 10 : related ? 7 : 3;
      ctx.fillRect(-size / 2, -size / 2, size, size);
    }
    ctx.restore();
  }
}

const mark = (change, prefix = "") => change ? `<b class="mark" data-kind="${change}">${prefix}${change}</b>` : "";
const jump = i => `<button type="button" data-palace="${i}">${chart.palaces[i].name}</button>`;
const tag = p => `${p.body ? '<em>身宫</em>' : ''}${p.origin ? '<em>来因</em>' : ''}`;
const starList = stars => stars.map(s => `<span class="star">${s.name}<small>${s.brightness || ""}</small>${mark(s.birth)}${mark(s.self, "↓")}${mark(s.incoming, "↑")}</span>`).join("") || "无";

function selectPalace(index) {
  const p = chart.palaces[index];
  for (const cell of board.querySelectorAll(".cell")) {
    const i = Number(cell.dataset.palace);
    cell.setAttribute("aria-pressed", i === index);
    cell.classList.toggle("related", p.trine.includes(i) || i === p.opposite);
    cell.querySelector(".relation").textContent = i === p.opposite ? "对宫" : p.trine.includes(i) ? "三合" : "";
  }
  compass(p);
  $("inspector").innerHTML = `
    <div class="palace-title"><h2>${p.name}</h2><span>${p.pillar}</span>${tag(p)}<small>大限 ${p.decade.join("–")} 岁</small></div>
    <dl class="stars">
      <dt>主星</dt><dd>${p.major.length ? starList(p.major) : "无主星"}</dd>
      <dt>辅星</dt><dd>${starList(p.minor)}</dd>
      <dt>杂曜</dt><dd>${starList(p.other)}</dd>
    </dl>
    <div class="cycles">${Object.entries(p.cycles).map(([key, value]) => `<span><small>${key}</small>${value}</span>`).join("")}</div>
    <h3>三方四正</h3>
    <div class="links"><small>三合</small>${p.trine.map(jump).join("")}<small>对宫</small>${jump(p.opposite)}</div>
    <h3>${p.pillar[0]}干飞化</h3>
    <div class="flow">${p.flights.map(f => `<div>${mark(f.change)}${f.star}<i class="icon next"></i>${jump(f.target)}</div>`).join("")}</div>
    <h3>行限 <small>虚岁</small></h3>
    <dl class="ages"><dt>小限</dt><dd>${p.ages.join(" · ")}</dd><dt>流年</dt><dd>${p.years.join(" · ")}</dd></dl>`;
}

$("result").addEventListener("click", event => {
  const button = event.target.closest("[data-palace]");
  if (!button) return;
  const index = Number(button.dataset.palace);
  showTab($("tab-chart"));
  selectPalace(index);
  if (!board.contains(button)) board.querySelector(`[data-palace="${index}"]`).focus({ preventScroll: true });
  if (matchMedia("(max-width: 920px)").matches) $("inspector").scrollIntoView({ block: "nearest" });
  else board.scrollIntoView({ block: "nearest" });
});

function renderBoard() {
  const { clock, life, body } = chart;
  $("facts").innerHTML = `
    <div class="principal">${chart.type} · ${chart.element}</div>
    <div>${chart.lunar}</div><div>${clock.branch}时 · 大限${chart.direction}</div>
    <div class="pillars">${chart.pillars}</div>
    <div>命主 ${chart.lifeLord}　身主 ${chart.bodyLord}</div>
    <div>命宫 ${life.pillar[1]}　身宫 ${body.pillar[1]}</div>`;
  board.querySelectorAll(".cell").forEach(el => el.remove());
  for (const p of chart.palaces) {
    const major = p.major.map(s => `<span>${s.name}${mark(s.birth)}</span>`).join("");
    const minor = p.minor.map(s => `<span>${s.name}${mark(s.birth)}</span>`).join("");
    board.insertAdjacentHTML("beforeend", `
      <button type="button" class="cell pos-${p.index}" data-palace="${p.index}">
        <span class="cell-title">${p.name}${tag(p)}<small>${p.pillar}</small></span>
        <span class="major">${major || '<small>空宫</small>'}</span>
        <span class="minor">${minor}</span>
        <span class="range">${p.decade.join("–")}<span class="relation"></span></span>
      </button>`);
  }
  selectPalace(life.index);
}

function flightTable(rows, periods = false) {
  const head = changes.map(c => `<th scope="col">${mark(c)}<span>化${c}</span></th>`).join("");
  const body = rows.map(row => `<tr>
    <th scope="row">${row.name}<small>${row.pillar}</small>${periods ? jump(row.index) : ""}</th>
    ${row.flights.map(f => `<td>${f.star}<i class="icon next"></i>${jump(f.target)}</td>`).join("")}
  </tr>`).join("");
  return `<table><thead><tr><th scope="col">${periods ? "运限" : "起宫"}</th>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

const utcLabel = offset => "UTC" + (offset >= 0 ? "+" : "") + Number(offset.toFixed(4));
function boundaryHint(c) {
  if (!c.nearBoundary) return "";
  const kind = c.nearDayBoundary ? (c.nearHourBoundary ? "换日和时辰分界" : "换日分界") : "时辰分界";
  return "距" + kind + "不足 10 分钟，请核对时间";
}

function updatePeriods() {
  const scope = $("scope");
  try {
    const period = chart.periods($("target-date").value, $("target-time").value);
    const c = period.clock;
    scope.textContent = [period.lunar, "虚岁 " + period.age,
      c.trueSolar && `真太阳时 ${c.localDate} ${c.localTime}（${utcLabel(c.offset)}）`,
      `入盘 ${c.chartDate} ${c.branch}时`, boundaryHint(c), c.zoneHint].filter(Boolean).join(" · ");
    scope.classList.remove("error");
    $("period-table").innerHTML = flightTable(period.layers, true);
  } catch (err) {
    scope.textContent = err.message;
    scope.classList.add("error");
    $("period-table").replaceChildren();
  }
}

const placeInput = $("birthplace"), options = $("place-options"), placeStatus = $("place-status");
const placeHint = placeStatus.textContent, solarTime = $("solar-time");
const pageSize = 30;
let selectedPlace = null, matches = [], active = -1, pageStart = 0;

function closePlaces() {
  options.hidden = true;
  active = -1;
  placeInput.setAttribute("aria-expanded", "false");
  placeInput.removeAttribute("aria-activedescendant");
}

function showPlaces() {
  if (selectedPlace) return;
  closePlaces();
  matches = searchPlaces(placeInput.value);
  if (!matches.length) {
    placeStatus.textContent = placeInput.value.trim() ? "未找到地区，可换用现地名或手动校正。" : placeHint;
    return;
  }
  renderPlaces(0);
}

function renderPlaces(start) {
  pageStart = start;
  const end = Math.min(matches.length, start + pageSize);
  const page = (index, label) => `<li class="place-page" role="presentation" data-page="${index}">${label}</li>`;
  placeStatus.textContent = `找到 ${matches.length} 个地区` +
    (matches.length > pageSize ? ` · 显示第 ${start + 1}–${end} 项，可用方向键翻页` : "");
  options.innerHTML = (start ? page(start - pageSize, "上一页") : "") +
    matches.slice(start, end).map(({ label, name }, i) => `
    <li id="place-${start + i}" role="option" data-index="${start + i}" aria-label="${label}" aria-selected="false"
        aria-posinset="${start + i + 1}" aria-setsize="${matches.length}">
      <strong>${name}</strong><small>${label.slice(0, -name.length).trim()}</small>
    </li>`).join("") + (end < matches.length ? page(end, "下一页") : "");
  options.hidden = false;
  options.scrollTop = 0;
  placeInput.setAttribute("aria-expanded", "true");
}

function choosePlace(index) {
  selectedPlace = matches[index];
  placeInput.value = selectedPlace.label;
  $("longitude").value = selectedPlace.longitude;
  $("offset").value = 8;
  placeStatus.textContent = `东经约 ${selectedPlace.longitude.toFixed(4)}°`;
  placeStatus.toggleAttribute("data-selected", true);
  solarTime.checked = true;
  closePlaces();
  previewTime();
}

placeInput.oninput = () => {
  selectedPlace = null;
  if (!placeInput.value.trim()) solarTime.checked = false;
  $("longitude").value = "";
  $("offset").value = 8;
  placeStatus.removeAttribute("data-selected");
  showPlaces();
};
placeInput.onfocus = showPlaces;
placeInput.onclick = () => { if (options.hidden) showPlaces(); };
placeInput.onblur = closePlaces;
options.onmousedown = event => event.preventDefault();
options.onclick = event => {
  const page = event.target.closest("[data-page]");
  if (page) {
    active = -1;
    placeInput.removeAttribute("aria-activedescendant");
    renderPlaces(Number(page.dataset.page));
    return;
  }
  const option = event.target.closest("[data-index]");
  if (option) choosePlace(Number(option.dataset.index));
};
placeInput.onkeydown = event => {
  if (event.isComposing) return;
  if (event.key === "Escape" && !options.hidden) {
    event.preventDefault();
    closePlaces();
  } else if (event.key === "Enter" && !options.hidden) {
    event.preventDefault();
    if (active >= 0) choosePlace(active);
    else if (matches.length === 1) choosePlace(0);
    else placeStatus.textContent = "有多个匹配地区，请选择具体出生地。";
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (options.hidden) showPlaces();
    if (options.hidden) return;
    event.preventDefault();
    if (active >= 0) $("place-" + active).setAttribute("aria-selected", "false");
    if (active < 0) active = event.key === "ArrowDown" ? pageStart : (pageStart || matches.length) - 1;
    else active = (active + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
    if (active < pageStart || active >= pageStart + pageSize) renderPlaces(Math.floor(active / pageSize) * pageSize);
    const option = $("place-" + active);
    option.setAttribute("aria-selected", "true");
    placeInput.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView({ block: "nearest" });
  }
};

function birthInput() {
  if (!globalThis.iztro) throw new Error("排盘库未加载，请重新打开页面。");
  const inputs = birth.elements;
  const byPlace = inputs.locationMode.value === "search";
  if (byPlace && selectedPlace?.label !== placeInput.value && (solarTime.checked || placeInput.value.trim())) {
    throw new Error("请从候选中选择出生地，或清空地名并关闭真太阳时。");
  }
  return {
    gender: inputs.gender.value, calendar: inputs.calendar.value,
    date: [$("year").value, $("month").value, $("day").value].join("-"), leap: $("leap").checked,
    time: $("time").value, dayDivide: $("divide").value, trueSolar: solarTime.checked,
    byPlace, historicalBeijing: byPlace && $("zone-rule").value === "historical",
    longitude: byPlace ? selectedPlace?.longitude : $("longitude").valueAsNumber,
    offset: byPlace ? 8 : $("offset").valueAsNumber,
  };
}

function previewTime() {
  const preview = $("time-preview"), error = $("birth-error");
  $("zone-field").hidden = !solarTime.checked || birth.elements.locationMode.value !== "search";
  $("result").hidden = true;
  let c;
  try {
    c = birthTime(birthInput(), globalThis.iztro.astro);
  } catch (err) {
    preview.replaceChildren();
    preview.hidden = true;
    error.textContent = err.message;
    error.hidden = false;
    $("compute").disabled = true;
    return;
  }
  error.hidden = true;
  $("compute").disabled = false;
  preview.hidden = false;
  const seconds = Math.abs(c.correction);
  const delta = `${c.correction < 0 ? "−" : "+"}${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
  const notes = [];
  if (c.localDate !== c.civilDate) notes.push("校正后跨日");
  if (c.advances) notes.push("子初换日，按次日入盘");
  if (c.nearBoundary) notes.push(boundaryHint(c));
  if (c.zoneHint) notes.push(c.zoneHint);
  preview.innerHTML = `<dl>
    <div><dt>钟表时间（公历）</dt><dd>${c.civilDate} ${c.civilTime}</dd></div>
    ${c.trueSolar ? `<div><dt>校正量（${utcLabel(c.offset)}）</dt><dd>${delta}</dd></div>
    <div><dt>真太阳时</dt><dd>${c.localDate} ${c.localTime}</dd></div>` : ""}
    <div><dt>入盘日期与时辰</dt><dd>${c.chartDate} · ${c.branch}时</dd></div>
  </dl>${notes.length ? `<p>${notes.join(" · ")}</p>` : ""}`;
}

function calculate() {
  try {
    chart = buildChart(birthInput());
  } catch (err) {
    $("result").hidden = true;
    $("birth-error").textContent = err.message;
    $("birth-error").hidden = false;
    return;
  }
  const c = chart.clock;
  $("stamp").textContent = `入盘 ${c.chartDate} · ${c.branch}时`;
  const notes = [];
  if (c.trueSolar) {
    if (birth.elements.locationMode.value === "search") notes.push(selectedPlace.label);
    notes.push(`真太阳时 ${c.localDate} ${c.localTime}（${utcLabel(c.offset)}，经度差 ${c.longitudeMinutes.toFixed(1)} 分，均时差 ${c.equation.toFixed(1)} 分）`);
  } else notes.push(`钟表时间 ${c.civilDate} ${c.civilTime}`);
  if (c.advances) notes.push("子初换日，按次日入盘");
  $("calibration").textContent = notes.join(" · ");
  $("result").hidden = false;
  $("target-date").min = c.civilDate;
  showTab($("tab-chart"));
  renderBoard();
  $("flight-table").innerHTML = flightTable([chart.birth, ...chart.palaces]);
  updatePeriods();
}

birth.oninput = event => {
  $("leap-field").hidden = birth.elements.calendar.value !== "lunar";
  if (event.target.name === "locationMode") {
    const manual = birth.elements.locationMode.value === "manual";
    $("place-search").hidden = manual;
    $("manual-location").hidden = !manual;
    solarTime.checked = manual || Boolean(selectedPlace);
    closePlaces();
  }
  previewTime();
};
birth.onsubmit = event => { event.preventDefault(); calculate(); };
$("query").onsubmit = event => { event.preventDefault(); updatePeriods(); };
$("query").oninput = () => {
  $("period-table").replaceChildren();
  $("scope").textContent = "";
};
$("rules-open").onclick = () => $("rules").showModal();
$("rules-close").onclick = () => $("rules").close();
const now = new Date();
$("target-date").value = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
$("target-time").value = now.toTimeString().slice(0, 5);
previewTime();
