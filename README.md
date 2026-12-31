# 塔罗之间 · Live2D AI 占卜

Rider–Waite–Smith（Pam-A 1909 扫描）78 张 Live2D 风格动态塔罗 + AI 占卜师（可接入多家大模型）。仅供本机自用。

## 启动

1. 安装 Node.js ≥ 18。
2. 双击 `start.bat`，会自动启动服务并打开浏览器；也可以在项目根目录手动运行 `node server.js`，再打开 <http://127.0.0.1:3090/app/>。

3. 打开「设置」，选择「本地 CLI」「LM Studio」或「API Key」。不配置也能抽牌、查看牌义和使用紫微斗数。

服务只监听 `127.0.0.1`。端口被占用时启动会退出，已有进程继续运行。可在 `.env` 中设置其他 `PORT`。服务仅提供应用、图鉴、紫微页面和所需静态资源。

## 在页面接入模型

- **Codex CLI**　打开「本地 CLI」，选择 Codex CLI，点「使用此 CLI」。留空模型名会沿用 Codex 自身的默认模型和服务配置。使用 `codex exec` 的只读、临时会话模式。
- **Antigravity CLI（反重力）**　在「本地 CLI」选择 Antigravity CLI。请使用独立的 `agy`，先在终端完成登录。编辑器启动命令 `antigravity` 不能代替 `agy`。需要支持 `--input-format stream-json` 和 `--output-format stream-json` 的版本。模型名可留空，或填写 `agy models` 列出的模型 ID。
- **LM Studio**　在 LM Studio 的开发者页面启动本地服务。打开「设置 → LM Studio」，默认读取 `http://127.0.0.1:1234`。如已修改端口或启用认证，填写本机地址和 API Token 后点「读取模型」。选择对话模型并点「使用此模型」。读取列表不会加载模型。若未开启按需加载，请先在 LM Studio 加载模型再解读。
- **已有厂商**　选择「设置 → API Key」，选中服务并粘贴密钥，点「保存并使用」。同一厂商、同一服务来源下的模型共用密钥，无需重启。点「清除页面密钥」会恢复原有的环境变量或文件配置。
- **自定义接口**　选择「＋ 自定义兼容接口」，填写 HTTPS Base URL（也支持本机 HTTP）、模型 ID 和密钥。无需密钥的服务可以勾选相应选项。支持以 `/chat/completions` 结尾的完整地址。再次保存同一地址和模型会更新密钥，修改地址或模型会创建另一条连接。
- **切换或删除**　顶部的「新解读使用的模型」可切换已保存的连接。选中自定义接口、CLI 或 LM Studio 模型后可点「删除连接」。已有对话继续绑定原目标，变更前会要求确认。保存时不会发起推理。

### 存储和运行方式

页面密钥以**明文**存放在模型清单旁的 `<清单文件名>.chatarot.local`（默认 `models.json.chatarot.local`）。Git 默认忽略这些文件，打包或分享整个项目目录前仍需排除它们及 `.env`。页面不会读回密钥，浏览器只保存选中的模型标识、界面偏好以及原有的记录和人设。也可复制 `.env.example` 为 `.env` 并填写厂商的密钥变量，已有页面密钥优先。

CLI 沿用本机账号和配置，可能将人设、牌阵与对话发送到云端并产生费用。若需要本地推理，请选择 LM Studio 中的本地模型。每轮 CLI 通过标准输入接收完整对话，独立执行，最长等待 180 秒。

Windows 除了搜索 PATH，还会检查 `%LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex.exe` 和 `%LOCALAPPDATA%\agy\bin\agy.exe`。找不到程序时，可在 `.env` 中用 `CODEX_CLI_PATH` 或 `AGY_CLI_PATH` 指定对应可执行文件的绝对路径，然后重启 Chatarot。「已检测到」仅表示找到了程序，登录状态和模型访问权限由 CLI 自身管理。

也可手工编辑配置。`models.json` 由 Git 跟踪，切勿在其中填写真实密钥、认证头或带密钥的地址。如需私有配置，可复制一份到已忽略的 `models.local.json`，并在 `.env` 中设置 `MODELS_FILE=models.local.json`，重启服务后生效。

## 模型配置（`models.json`）

HTTP 模型通过 **OpenAI 兼容的 `/chat/completions` 流式接口**调用。LM Studio 的本地连接使用 `/v1/chat/completions`。

```json
{
  "default": "deepseek/deepseek-flash",
  "providers": [
    {
      "id": "deepseek", "name": "DeepSeek",
      "baseUrl": "https://api.deepseek.com",
      "apiKeyEnv": "DEEPSEEK_API_KEY",
      "models": [ { "id": "deepseek-flash", "name": "DeepSeek Flash" } ]
    }
  ]
}
```

| 字段 | 说明 |
|---|---|
| `default` | 默认模型，格式为 `厂商id/模型id` |
| `providers[].baseUrl` | 接口地址（不含 `/chat/completions`），可用 `path` 改写路径 |
| `providers[].apiKeyEnv` | Key 所在的 `.env` 变量名 |
| `providers[].noKey` | 本地模型（如 LM Studio）无需 Key 时设为 `true` |
| `providers[].headers` / `params` | 附加请求头，以及请求体参数（如 `temperature`） |
| `models[].id` / `name` / `note` | 传给厂商的模型名、界面显示名、备注 |
| `models[].params` | 只作用于该模型的请求体参数 |
| `enabled: false` | 隐藏某个厂商或某个模型 |

- 启用其他厂商：先把对应条目的 `enabled` 改为 `true`，并按厂商文档核对模型名；再在 `.env` 中填写 Key。
- 在「设置」里按厂商分组切换模型。没有配置 Key 的模型显示为不可选。
- 修改 `models.json` 后，在设置里点「刷新」即可生效；修改 `.env` 需要重启服务。
- 新解读只选择可用模型。已有对话绑定原模型及服务来源（协议、主机、端口）。原目标失效或旧记录缺少来源时，界面会在发送前要求确认新目标。取消会保留追问草稿。模型配置在请求前发生变化时，服务端会拒绝不匹配的请求。
- 推理模型的思考过程（`reasoning_content` 或 `reasoning` 字段）会折叠显示。

## 功能

- 牌阵：17 种，参考 taluo.net，分为日常速查、综合运势、感情关系、决策事业、时间周期、灵性成长六类；每种都内置牌位含义、解读顺序和解读要点。
- 翻牌顺序：
  - 牌位由抽牌顺序决定，翻牌顺序不改变牌义。
  - 界面用金框提示建议的下一张，「全部翻开」按牌阵的解读顺序依次翻开。
  - 你亲手翻牌的顺序会传给 AI，作为你最先关注哪张牌的参考。
- 仪式：洗牌（可反复）→ 切牌（三叠选一）→ 从 78 张牌扇中凭直觉选牌 → 逐张/全部翻开。
- 随机：`crypto.getRandomValues` + Fisher–Yates，每张独立 50% 逆位（设置里可关闭）。抽牌结果不经过 AI。
- 解读：AI 流式输出，可以停止生成、追问；模型在设置中按厂商切换（见上方「模型配置」）。
- 点击顶栏的占卜师名字即可选人、查看示例对话或试聊。已经开始解读的对话保留原有角色和提示词。
  - 9 位内置角色包括伊莉娅（温柔疗愈）、凯德（直言）、奥瑞昂（象征学）、维瑞斯（心理探索）、布兰（行动规划）、薇丝珀（关系与边界）、梅芙（日常沟通）、奥德林（沉静反思）和皮普（俏皮黑猫）。
  - 点「复制为自定义」再点「编辑」，可调整身份、背景、性格、语言习惯、互动方式、解牌思路、禁用表达、示例对话和主题色。原有流派、逆位、语气、直接程度、篇幅、称呼、关注点、输出结构和 800 字补充仍可编辑。固定专业底线对所有角色生效。自定义角色支持 JSON 导入与导出。
  - 「预览提示词」可选择牌阵，查看当前草稿的完整系统提示词。首轮篇幅随牌数变化，追问按需引用原牌。示例对话和提示词预览均在本地生成，无需连接模型。
  - 「试聊」用固定的三张样牌（圣杯二逆位、隐士正位、宝剑王后正位）。点击「发送试聊」才会把人设、试聊问题和样牌交给所选模型，可能联网并产生费用。更换试聊模型会清空上下文，保留首个问题以便比较。试聊不改变正式解读的模型和人设，不写入占卜记录。
- 本地最多保存最近 200 条占卜记录，可回看、追问或导出为 JSON。导出文件含私人问题和对话，请妥善保管。空间不足时会提示未保存，保留已有记录。
- 只有末轮可以重试。流中断时保留已显示的文字并标记失败，后续追问跳过失败轮次。
- 在图鉴单牌页或牌桌放大页调节本牌动效。偏好按牌保存，默认跟随系统的减少动态效果设置。
- 从顶栏进入「紫微斗数」或访问 <http://127.0.0.1:3090/ziwei/>。出生资料、地名搜索和排盘均在浏览器本地处理。
  - 出生和运限都填写当地钟表时间。启用真太阳时后，按出生地经度和各自日期分别校时，再应用相同的子时换日规则。运限查询最早可选出生当分钟。
  - 选中出生地后默认固定 UTC+8。若出生记录使用历史北京时间，可将「北京时间规则」切换为「历史时区（含夏令时）」。历史数据来自浏览器的 `Asia/Shanghai` 时区库。遇到重复时刻或当地采用其他时区，请核对记录并用手动校正。手填偏移对出生和查询均生效。
  - 地名候选每页最多 30 条，可用上下方向键跨页选择，按回车确认。距时辰或换日分界不足 10 分钟时，预览和运限都会提示核对时间。
- 牌面图鉴：<http://127.0.0.1:3090/index.html>。单牌页也可直接双击 `cards/*.html` 打开。

## 目录

| 路径 | 说明 |
|---|---|
| `server.js` | 本地服务：静态托管 + `/api/status` + `/api/chat`（流式代理）+ `/api/bake/:stem` |
| `app/` | 占卜应用（原生 ES modules，无构建） |
| `engine/live2d-card.js` | Live2D 引擎：`mount()` 多实例 / `run()` 单牌页 |
| `engine/rigs/<stem>.js` | 每张牌的图层、骨骼与弹簧配置 |
| `assets/cards/` | 原始扫描（jpg / 单牌页用的 base64 js） |
| `assets/baked/` | 离线烘焙的图层（WebP + meta.json） |
| `data/` | 牌义 `deck.json`、牌阵 `spreads.json`、人设模板 `personas.json` |
| `tools/` | 烘焙、校验与自检脚本 |

## 维护

- 修改了某张牌的 rig（图层多边形、色键等）之后，重新烘焙：用 `node server.js --bake` 开启维护模式后打开 <http://127.0.0.1:3090/tools/bake.html>，点「烘焙全部」，未过期的会自动跳过；也可以在端口空闲时运行 `powershell -File tools/bake-all.ps1`。脚本会启动独立的维护进程，默认使用 3090，可通过 PowerShell 的 `$env:PORT` 修改。手动维护结束后请关闭该进程，正常启动会禁用烘焙页面和写入接口。烘焙过期时引擎会自动回退为运行时拆层，所以不会出错，只是加载变慢。
- 修改了 `data/deck/*.json` 之后，运行 `node tools/build-deck.mjs`，重新合并并校验 `deck.json`。
- `node --test tools/check-app.mjs tools/check-connections.mjs tools/check-personas.mjs tools/check-ziwei.mjs` 运行本地回归测试，使用模拟上游和临时目录，无需真实模型密钥。
- 自检：
  - `powershell -File tools/check-all.ps1`：78 个单牌页全部可加载。
  - `node tools/cdp-eval.mjs "http://127.0.0.1:3090/app/#demo=celtic" "document.getElementById('demoResult')?.textContent" 60000 --gpu`：凯尔特十字的就绪耗时与帧率。
  - 端到端测试：先运行 `node tools/mock-deepseek.mjs`，再以 `DEEPSEEK_API_KEY=sk-mock MODELS_FILE=tools/models.mock.json PORT=3091` 启动服务，然后在独立的空白浏览器配置中打开该应用，注入 `tools/e2e-app.js` 后执行 `await runE2E()`。可另外注入 `tools/check-layouts.js` 和 `tools/check-motion.js`，分别运行 `await checkLayouts()` 与 `await checkMotion({ render: true })`。

## 版权

1909 年 Pam-A 牌面本身已进入公有领域。扫描图来自 steve-p.org/cards，仅供个人使用。若要公开发布，请先联系站长征得许可。
