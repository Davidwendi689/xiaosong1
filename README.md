# 小松 · Xiaosong Voice Agent

小松是一款面向 Windows 和 macOS 的中文桌面语音助手。按住快捷键说话，松开后，小松会识别语音、执行指令或生成回答，并用中文播报结果。

![小松桌面语音助手](assets/readme/xiaosong-hero.png)

[快速开始](#快速开始) · [演示文稿](deck.pdf) · [展演脚本](exhibition-script.md) · [Windows 移植说明](WINDOWS-PORT.md) · [MIT 许可证](LICENSE)

## 使用示例

| 你可以说 | 小松会做什么 |
| --- | --- |
| “打开浏览器” | 通过本地命令打开默认浏览器 |
| “在小红书搜索深圳周末徒步” | 打开对应的站内搜索页 |
| “今天去深圳穿什么，要带伞吗？” | 根据体感温度、风速和降雨概率给出建议 |
| “宫保鸡丁怎么做？” | 搜索菜谱和做法 |
| “100 美元能换多少人民币？” | 查询汇率并换算金额 |
| “北京上午九点，伦敦是几点？” | 按指定时区换算时间 |

小松还支持调节音量、控制媒体播放和管理窗口。部分系统操作依赖平台和授权，详见 [Windows 与 macOS 功能对照](WINDOWS-PARITY-AUDIT.md)。

## 快速开始

准备 Git、Node.js 22 或更高版本、npm 和可用的麦克风。以下步骤适用于从源码启动。

### 1. 获取项目

~~~sh
git clone https://github.com/Davidwendi689/xiaosong1.git
cd xiaosong1
npm install
~~~

### 2. 配置语音识别和大模型

首次运行时，在项目根目录将 [.env.example](.env.example) 复制为 `xiaosong.env`。已有配置时请直接编辑原文件。

**Windows PowerShell**

~~~powershell
Copy-Item .env.example xiaosong.env
~~~

**macOS 终端**

~~~sh
cp .env.example xiaosong.env
~~~

用文本编辑器打开 `xiaosong.env`，按所用服务填写以下字段。

| 配置项 | 用途 |
| --- | --- |
| `VOLCENGINE_APP_ID`、`VOLCENGINE_ACCESS_TOKEN` | 火山引擎语音识别的应用 ID 和访问令牌 |
| `VOLCENGINE_RESOURCE_ID`、`VOLCENGINE_ASR_WS_URL` | 与已开通的语音识别服务匹配的资源 ID 和 WebSocket 地址 |
| `DEEPSEEK_API_KEY` | 大模型服务密钥 |
| `DEEPSEEK_BASE_URL`、`DEEPSEEK_MODEL` | 模型服务地址和模型名称 |

### 3. 启动并试用

~~~sh
npm run dev
~~~

首次启动时允许麦克风访问。macOS 执行部分桌面操作还需要在「系统设置 → 隐私与安全性」中授予辅助功能或自动化权限。

Windows 默认按住 **F8**，macOS 默认按住 **右侧 Option**。说“打开浏览器”，然后松开按键。再试试“今天去深圳穿什么”，检查联网查询和语音播报。

## 构建与打包

| 命令 | 用途 |
| --- | --- |
| `npm run build` | 构建原生组件、主进程和渲染页面 |
| `npm start` | 启动已构建的 Electron 应用 |
| `npm run dist:win` | 构建 Windows 安装包 |
| `npm run dist:mac` | 构建 macOS 安装包 |

打包产物位于 `releases/`。建议在目标操作系统上打包。Windows 开发环境说明见 [WINDOWS-PORT.md](WINDOWS-PORT.md)。

## 源码导航

| 目录 | 内容 |
| --- | --- |
| [src/main](src/main) | Electron 主进程、语音识别、模型调用和语音合成 |
| [src/main/control](src/main/control) | 系统控制、网页搜索和生活服务工具 |
| [src/preload](src/preload) | 主进程与渲染页面之间的通信接口 |
| [src/renderer](src/renderer) | 录音页面与悬浮窗 |
| [src/renderer-settings](src/renderer-settings) | 设置界面 |
| [native](native) | 平台原生组件 |
| [scripts](scripts) | 构建和测试脚本 |

## 常见问题

- **按快捷键没有反应**。在设置中核对快捷键，检查系统麦克风权限和其他应用的快捷键占用。
- **能录音但没有识别结果**。检查语音服务的应用 ID、令牌和资源 ID 是否配套，并确认网络可以连接服务地址。
- **能识别但没有回答**。检查模型名称、接口地址和密钥。修改配置后重新启动应用。

## 隐私与安全

在线语音识别会将音频发送至配置的识别服务。模型对话、语音播报和联网查询也可能向相应服务发送文本。请避免口述密码、令牌或敏感资料，按需授予系统权限。

`xiaosong.env` 已加入 Git 忽略规则。提交代码或反馈问题前，请检查日志、截图和配置文件，移除个人信息及服务密钥。

## 项目来源与许可

小松基于 [Daisy-Voice-Agent](https://github.com/forestai123456/Daisy-Voice-Agent) 二次开发，在原有桌面语音交互基础上扩展了穿衣建议、菜谱搜索、设备控制、汇率和时区换算等功能。

本项目采用 [MIT 许可证](LICENSE)，保留上游版权声明。Electron、whisper.cpp、yt-dlp 等第三方组件适用各自的许可证。
