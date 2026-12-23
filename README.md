# apiwolf

apiwolf 是 `design/mockup.html` 的桌面实现：Electron + TypeScript + React，内置三栏 API 请求工作台、ENV 变量、请求历史，以及可编辑请求的 pi agent。

## 开发

```bash
npm install
npm run dev
```

`npm run dev` 会启动 Vite（`127.0.0.1:5173`），再打开 Electron 窗口。只预览渲染层也可以运行 `npm run preview`，此时使用浏览器内的本地回退桥接。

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

版本标签由 `scripts/prepare-release.cjs` 在构建时从 Git `HEAD` 和本地日期生成，并写入 `release-info.json`。应用左下角会显示当前发布标签。

## pi agent

在「全局设置 → pi agent → 系统提示词」中填写自定义角色并保存。下一次调用 pi CLI 时，应用使用 `--system-prompt` 替换默认角色，仍会提供当前请求上下文。清空并保存即可恢复默认行为。提示词保存在本机，不适用于本地规则回复，请勿填写密钥。

主进程会按以下顺序查找 pi CLI：

1. `PI_BIN` 环境变量
2. 系统 `PATH` 中的 `pi`
3. macOS Homebrew / `~/.local/bin` / `~/.pi/bin` 等常见位置，或 Windows 的常见安装位置

找到后通过 `pi --print --no-session --no-tools ...` 调用，不授予文件或命令工具，仅让模型解释当前请求。若未安装 pi、未登录模型，或 CLI 超时/失败，则自动使用 `shared/agent-rules.ts` 中的本地确定性 agent，保证请求解释、Idempotency-Key 建议和发送流程仍可用。

本机当前 pi 1.5.0 没有模型凭据，因此发布包会使用本地回退。配置 pi 登录后，同一界面会自动走真实 pi CLI。

## 测试

```bash
npm run test:unit     # UI、agent、请求执行器
npm run build:all     # 先构建发布文件
npm test              # 构建后再运行全部测试，包括发布产物校验
```

发布产物测试会检查：

- `release-info.json` 的版本标签符合 `YYMMDD-短哈希`，且短哈希等于当前 Git `HEAD`
- macOS arm64 与 Windows x64 发布文件存在且包含版本标签
- 文件体积和主进程/渲染层构建入口存在

## 说明

- 请求执行器当前输出设计稿中的模拟响应；这是为了保持演示环境可运行，不会访问 `api.atlas.dev`。
- macOS 包未签名/未公证，Windows 包未签名。首次打开需要在系统设置中允许。
- 界面为暗色主题，主色 `#ff6a3d`；API、聊天和 ENV 场景切换使用 React 重挂载 + CSS 动画。
