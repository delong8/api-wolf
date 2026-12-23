# apiwolf

apiwolf 是基于 Electron、TypeScript 和 React 的桌面 API 工作台。你可以用内置的支付、认证和 Webhook 示例练习组织请求、切换环境、查看响应，也可以让 pi agent 解释当前请求。

> **当前版本只模拟 HTTP 请求。** 点击「发送」不会访问目标服务器，即使选中 Production 也不会产生真实交易。状态码、响应内容和耗时均为演示数据，不能用于验证服务可用性、鉴权或性能。pi CLI 是独立功能，可能调用外部模型。

## 快速开始

已有桌面应用的用户可以直接打开应用。从源码启动需要 Node.js 22.19 或更高版本和 npm。在仓库根目录运行：

```bash
npm ci
npm run dev
```

开发脚本会先编译 Electron 主进程，再启动 Vite（`127.0.0.1:5173`）并打开桌面窗口。体验预置请求不需要安装 pi 或填写 API 密钥。

### 发送第一条请求

1. 在左侧集合中选择 **Create charge**，确认中间显示 `POST /v1/charges`，右侧环境为 **Sandbox**。
2. 点击地址旁的复制按钮。粘贴到文本编辑器中，应得到 `https://api.sandbox.atlas.dev/v1/charges`。复制的是当前环境的 `base_url` 与路径的拼接结果，不包含参数表里的查询参数。
3. 在请求头中查看 `Authorization`，在请求体中查看示例 JSON。点击「发送」，或在聊天输入框外按 **⌘ Enter**（macOS）或 **Ctrl Enter**（Windows）。
4. 等待状态更新为 **200 OK**，点击「查看响应」。在响应体中找到 `"status": "succeeded"` 和 `"livemode": false`。
5. 关闭响应窗口，在右侧历史中筛选当前 API。点击最新记录可再次查看结果，不会重新发送。

想对比失败响应？切回全部历史，打开预置的 **Refund payment · 402** 记录，查看 `error.code`（`card_declined`）。重新发送 Refund payment 会得到预设的 **200**，不会复现历史中的失败。

## 管理请求和环境

### 新建或复用 API

- **新建**：右键单击左侧分组标题，选择「添加 API」（Add API）。例如将方法设为 `GET`，名称填为 `List orders`，路径填为 `/v1/orders`。填写描述后点击「完成」（Done）。路径前不需要再写域名。
- **修改或复制**：右键单击 API，选择 Edit 修改原项，或选择 Duplicate 在同组创建副本。要保留原示例，先复制再改。新建 API 没有专属响应模板，发送后会得到包含 `"ok": true` 的通用模拟响应。
- **收藏或删除**：点击请求标题旁的星标切换收藏状态。要删除请求，右键选择 Delete 并确认。

### 检查请求内容

| 区域 | 可以做什么 |
| --- | --- |
| 参数（Params）和请求头（Headers） | 点击行首勾选框启用或禁用，点击垃圾桶删除。新增按钮会插入预设行，当前不支持直接编辑行内键值。 |
| 请求体（Body） | 查看并复制 JSON。只有配置了请求体的示例才显示此标签。 |
| 认证（Auth） | 查看当前请求的认证说明，对照环境中的变量检查占位符。 |

### 切换环境并检查地址

在右侧 ENV 面板打开环境下拉菜单，将 Create charge 从 Sandbox 切到 Production，再复制地址。此时结果为 `https://api.atlas.dev/v1/charges`，路径保持不变。切回 Sandbox 即可恢复原地址。工作台会分别记住每个 API 在本次会话中选择的环境。

### 保存范围与界面设置

- **仅当前会话**：集合改动、环境选择、对话和新增历史记录在重新加载后会重置。全局设置中的历史开关决定是否记录后续发送，不会把历史写入磁盘。
- **保存在本机**：语言、主题、缩放及自定义系统提示词等偏好设置。拖动左右分隔线可以分别调整侧栏宽度，双击对应分隔线可恢复默认宽度。

## 使用 pi agent

在中间的聊天框中输入以下示例。切换 API 时，对话也会随之切换。

| 输入 | 预期结果 |
| --- | --- |
| `解释当前请求` | 根据当前 API 和环境给出说明。 |
| `添加 Idempotency-Key` | 工作台在当前请求头中加入幂等键；已有该键时不会重复添加。 |
| `发送当前请求` | 工作台执行一次模拟请求，并在聊天中报告结果。 |

添加幂等键和发送由工作台按关键词处理，不依赖模型。请分两条消息操作：同一句话同时包含「幂等」和「发送」时，只处理幂等键。即使是提问，包含这些关键词也可能触发操作。

### 连接本机 pi CLI（可选）

1. 在终端确认 `pi --version` 可用，并在 pi 中完成模型登录。
2. 重新启动桌面应用，查看聊天区的 CLI 状态。应用依次查找 `PI_BIN`、系统 `PATH`、平台常见安装目录和项目的 `node_modules/.bin`。若终端能找到 pi 而桌面应用找不到，可在 macOS 终端运行 `PI_BIN="$(command -v pi)" npm run dev`。
3. 在「全局设置 → pi agent → 系统提示词」中填写角色并保存，例如「用中文回答，先说明接口用途，再列出需要检查的字段」。下次调用时通过 `--system-prompt` 替换默认角色。清空并保存即可恢复默认值。

应用通过 `pi --print --no-session --no-tools` 调用 CLI。未安装、模型未登录、超时或调用失败时，工作台使用[本地规则](shared/agent-rules.ts)回复。自定义系统提示词不影响本地规则。

**请只使用演示数据。** CLI 会收到环境名、API 名称、方法、路径、描述、已启用的请求头和参数值，以及当前消息。不要在这些字段或系统提示词中填入真实凭证。请求体和响应正文不会自动附给模型；如需分析，请在消息中提供脱敏片段。

## 开发

```bash
npm run build:renderer
npm run preview
```

以上命令只预览渲染层，浏览器使用本地回退桥接。要验证桌面端 pi CLI 集成，请使用 `npm run dev`。要运行编译后的桌面应用，先执行 `npm run build`，再执行 `npm start`。

## 构建

```bash
# 两个平台一起
npm run build:all

# 单独构建
npm run build:mac   # macOS arm64: dmg + zip
npm run build:win   # Windows x64: NSIS exe
```

如果 Electron 二进制下载较慢，可指定镜像后重试：

```bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm run build:all
```

构建产物输出到 `release/`，文件名格式为：

```
apiwolf-YYMMDD-{COMMIT_SHORT_HASH}-{os}-{arch}.{ext}
```

构建时，`scripts/prepare-release.cjs` 根据本地日期和 Git `HEAD` 生成版本标签并写入 `release-info.json`。打开「关于」可查看版本信息。macOS 包未签名、未公证，Windows 包未签名，首次打开时系统可能提示安全警告。

## 测试

```bash
npm run typecheck     # 检查渲染层和 Electron 的类型
npm run test:unit     # UI、agent、请求执行器
npm run build:all     # 先构建发布文件
npm test              # 构建后再运行全部测试，包括发布产物校验
```

发布产物测试会检查：

- `release-info.json` 的版本标签符合 `YYMMDD-短哈希`，且短哈希等于当前 Git `HEAD`
- macOS arm64 与 Windows x64 发布文件存在且包含版本标签
- 文件体积和主进程/渲染层构建入口存在

只检查现有发布产物时，运行 `npm run test:release`。切换提交后请先重新构建，以免版本标签与当前提交不一致。
