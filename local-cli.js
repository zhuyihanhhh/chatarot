const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { stripVTControlCharacters } = require("node:util");

// 在 server.js 加载项目 .env 前保存终端环境，CLI 继续使用自己的登录与配置。
const env = { ...process.env, NO_COLOR: "1" };
const names = Object.freeze({ codex: "Codex CLI", antigravity: "Antigravity CLI（反重力）" });

function executable(kind) {
  if (!Object.hasOwn(names, kind)) return null;
  const win = process.platform === "win32";
  const command = kind === "codex" ? "codex" : "agy";
  const filename = command + (win ? ".exe" : "");
  const override = process.env[command.toUpperCase() + "_CLI_PATH"];
  const dirs = (process.env.PATH || "").split(path.delimiter);
  // 桌面宿主的 PATH 可能早于 CLI 的安装。仅查找命令行入口，避开同名 GUI。
  if (win && process.env.LOCALAPPDATA) {
    dirs.push(path.join(process.env.LOCALAPPDATA,
      kind === "codex" ? "Programs/OpenAI/Codex/bin" : "agy/bin"));
  }
  dirs.push(path.join(os.homedir(), ".local", "bin"));
  if (win && process.env.APPDATA) dirs.push(path.join(process.env.APPDATA, "npm"));
  if (override) {
    if (!path.isAbsolute(override) || path.basename(override).toLowerCase() !== filename) return null;
    dirs.splice(0, dirs.length, path.dirname(override));
  }
  for (const raw of dirs) {
    const dir = raw.replace(/^"|"$/g, "");
    if (!path.isAbsolute(dir)) continue;
    const file = path.join(dir, filename);
    if (win && kind === "codex" && (path.basename(dir).toLowerCase() === "windowsapps" ||
      fs.existsSync(path.join(dir, "resources", "codex.exe")))) continue;
    try {
      fs.accessSync(file, fs.constants.X_OK);
      if (fs.statSync(file).isFile()) return { file, prefix: [] };
    } catch {}
    // npm 在 Windows 创建的 .cmd 包装器需要 shell，改用 Node 直接调用已知入口。
    if (win && !override && kind === "codex") {
      const js = path.join(dir, "node_modules", "@openai/codex/bin/codex.js");
      if (fs.existsSync(js)) return { file: process.execPath, prefix: [js] };
    }
  }
  return null;
}

function detect() {
  return Object.entries(names).map(([kind, name]) => ({ kind, name, installed: !!executable(kind) }));
}

function validModel(kind, id) {
  return Object.hasOwn(names, kind) && typeof id === "string" && (!id ||
    (/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,149}$/.test(id) && !id.includes("..") && !id.includes("//")));
}

function invocation(kind, id, messages) {
  if (!validModel(kind, id)) throw new Error("CLI 或模型名无效");
  const model = id ? ["--model", id] : [];
  const instruction = "仅按以下对话记录的 system 要求回答最后的 user 消息。只返回解读正文，不使用工具、不访问文件。";
  const prompt = instruction + "\n" + JSON.stringify(messages.map(({ role, content }) => ({ role, content }))) + "\n";
  if (kind === "codex") {
    return { args: ["exec", "--ephemeral", "--sandbox", "read-only", "--skip-git-repo-check", ...model, "-"], prompt };
  }
  return {
    args: ["--input-format", "stream-json", "--output-format", "stream-json", ...model],
    prompt: JSON.stringify({ event: "user", message: { content: prompt } }) + "\n",
  };
}

// agy 的 result 包含完整回答，已有正文增量时不重复转发。
function outputReader(kind, emit) {
  let line = "", received = false, complete = false;
  function parse(raw) {
    if (!raw.trim()) return;
    const obj = JSON.parse(raw);
    if (obj.event === "result") {
      if (obj.result?.status !== "SUCCESS") throw new Error("CLI 请求失败");
      if (!received && obj.result.response) emit(obj.result.response);
      complete = true;
    } else if (obj.event === "step_update" && obj.step_update?.step_type === "agent_response") {
      const value = obj.step_update.text_delta;
      if (value) { received = true; emit(value); }
    }
  }
  return {
    write(chunk) {
      if (kind === "codex") return emit(stripVTControlCharacters(chunk));
      const parts = (line + chunk).split("\n");
      line = parts.pop();
      for (const part of parts) parse(part);
    },
    finish() {
      if (kind === "antigravity") {
        parse(line);
        if (!complete) throw new Error("CLI 输出提前结束");
      }
    },
  };
}

async function run(kind, id, messages, signal, onText, exe = executable(kind)) {
  if (!exe) throw new Error("未检测到所选 CLI，请检查安装和 PATH");
  const { args, prompt } = invocation(kind, id, messages);
  if (signal.aborted) return;
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "chatarot-cli-"));
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(exe.file, [...exe.prefix, ...args], { cwd, env, windowsHide: true, shell: false });
      let failure, nonempty = false;
      const reader = outputReader(kind, text => {
        if (signal.aborted || failure) return;
        if (text.trim()) nonempty = true;
        onText(text);
      });
      const stop = () => { if (child.pid && child.exitCode == null) child.kill("SIGKILL"); };
      const timeout = setTimeout(() => { failure = "CLI 等待超时，请重试"; stop(); }, 180000);
      signal.addEventListener("abort", stop, { once: true });
      child.on("error", () => { failure = "无法启动 CLI，请检查安装和可执行权限"; });
      child.stderr.resume();
      child.stdin.on("error", () => { failure = "CLI 未能读取输入，请检查版本和登录状态"; stop(); });
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", chunk => {
        try { reader.write(chunk); }
        catch { failure = "CLI 返回错误，请检查登录、模型名和 CLI 版本"; stop(); }
      });
      child.on("close", code => {
        clearTimeout(timeout);
        signal.removeEventListener("abort", stop);
        if (signal.aborted) return resolve();
        if (failure || code !== 0) return reject(new Error(failure || names[kind] + " 调用失败，请检查登录、模型名和 CLI 版本"));
        try { reader.finish(); } catch { return reject(new Error("CLI 输出不完整，请重试")); }
        if (!nonempty) return reject(new Error("CLI 未返回正文，请检查模型配置"));
        resolve();
      });
      child.stdin.end(prompt);
    });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 2 });
  }
}

module.exports = { names, detect, executable, validModel, invocation, outputReader, run };
