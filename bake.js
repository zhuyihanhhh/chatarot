const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function check(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { statusCode: 400 });
}

// 仅执行仓库内的引擎和已校验牌名对应的 rig，不执行上传内容。
function checkRig(stem, meta) {
  const ctx = vm.createContext({ innerWidth: 0, innerHeight: 0, addEventListener() {} });
  ctx.window = ctx;
  for (const file of ["live2d-card.js", "rigs/" + stem + ".js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "engine", file), "utf8"), ctx, { filename: file });
  }
  const cfg = ctx.Live2DCard.rig(stem);
  check(meta.hash === ctx.Live2DCard.rigHash(cfg) && meta.layers.length === cfg.layers.length + 1 &&
    cfg.layers.every((layer, i) => layer.name === meta.layers[i + 1]?.name), "图层与当前牌面配置不一致，请刷新烘焙页");
}

// 检查 WebP 容器、图像块和像素尺寸，拒绝截断或与图层范围不符的数据。
function validImage(buf, width, height) {
  if (buf.length < 25 || buf.toString("latin1", 0, 4) !== "RIFF" ||
      buf.readUInt32LE(4) + 8 !== buf.length || buf.toString("latin1", 8, 12) !== "WEBP") return false;
  let found = false, at = 12;
  while (at + 8 <= buf.length) {
    const kind = buf.toString("latin1", at, at + 4), size = buf.readUInt32LE(at + 4);
    at += 8;
    if (at + size > buf.length) return false;
    if (kind === "VP8X") {
      if (size !== 10 || buf.readUIntLE(at + 4, 3) + 1 !== width || buf.readUIntLE(at + 7, 3) + 1 !== height) return false;
    } else if (kind === "VP8 ") {
      if (found || size <= 10 || buf.readUIntBE(at + 3, 3) !== 0x9d012a ||
          (buf.readUInt16LE(at + 6) & 16383) !== width || (buf.readUInt16LE(at + 8) & 16383) !== height) return false;
      found = true;
    } else if (kind === "VP8L") {
      if (found || size <= 5 || buf[at] !== 47) return false;
      const bits = buf.readUInt32LE(at + 1);
      if ((bits & 16383) + 1 !== width || ((bits >>> 14) & 16383) + 1 !== height) return false;
      found = true;
    }
    at += size + (size % 2);
  }
  return found && at === buf.length;
}

function decodeBake(stem, files) {
  check(typeof stem === "string" && /^RWSa-[TWCSP]-[0-9A-Z]{2}$/.test(stem), "无效的牌名");
  let meta = files?.["meta.json"];
  if (typeof meta === "string") {
    try { meta = JSON.parse(meta); } catch { check(false, "无效的图层清单"); }
  }
  check(meta?.stem === stem && meta.w === 1086 && meta.h === 1810 && /^[a-f0-9]{8}$/.test(meta.hash) &&
    Array.isArray(meta.layers) && meta.layers.length > 0 && meta.layers.length + 1 === Object.keys(files).length,
    "图层清单缺失或不完整");
  checkRig(stem, meta);
  const result = new Map(), names = new Set();
  for (const [i, layer] of meta.layers.entries()) {
    const file = i ? "l" + i + ".webp" : "plate.webp";
    check(layer?.file === file && typeof layer.name === "string" && /^[\w-]+$/.test(layer.name) && !names.has(layer.name) &&
      Array.isArray(layer.box) && layer.box.length === 4 && layer.box.every(Number.isInteger), "无效的图层信息");
    names.add(layer.name);
    const [x, y, right, bottom] = layer.box;
    check(x >= 0 && y >= 0 && right > x && bottom > y && right <= meta.w && bottom <= meta.h &&
      (i || (layer.name === "plate" && !x && !y && right === meta.w && bottom === meta.h)), "图层边界错误");
    const src = files[file];
    const prefix = "data:image/webp;base64,";
    check(typeof src === "string" && src.startsWith(prefix), "缺少图层 " + file);
    const buf = Buffer.from(src.slice(prefix.length), "base64");
    check(validImage(buf, right - x, bottom - y), "图层数据错误 " + file);
    result.set(file, buf);
  }
  result.set("meta.json", Buffer.from(JSON.stringify(meta)));
  return result;
}

function saveBake(root, stem, files, io = fs) {
  const decoded = decodeBake(stem, files);
  io.mkdirSync(root, { recursive: true });
  const dest = path.join(root, stem);
  const temp = io.mkdtempSync(path.join(root, ".bake-"));
  const staged = path.join(temp, "new"), old = path.join(temp, "old");
  let bytes = 0, keepBackup = false;
  try {
    io.mkdirSync(staged);
    for (const [name, buf] of decoded) {
      io.writeFileSync(path.join(staged, name), buf);
      bytes += buf.length;
    }
    const replace = io.existsSync(dest);
    if (replace) io.renameSync(dest, old);
    try { io.renameSync(staged, dest); }
    catch (e) {
      if (replace) {
        keepBackup = true;
        io.renameSync(old, dest);
        keepBackup = false;
      }
      throw e;
    }
    return { files: decoded.size, bytes };
  } finally {
    if (keepBackup) console.error("烘焙回滚失败，原文件已保留在", old);
    else {
      try { io.rmSync(temp, { recursive: true, force: true }); }
      catch { console.warn("烘焙临时目录未清理", temp); }
    }
  }
}

module.exports = { saveBake, decodeBake };
