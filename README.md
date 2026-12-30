# dsh-mp-publisher

**微信公众号排版粘贴插件（DeepSeek Harness 专属）**

在 DSH 面板里选择你的 Markdown 文章 → 本地引擎转换为公众号内联样式 HTML（5 套主题）→ 面板内预览、改标题/摘要 → 一键交给当前会话的 agent，由它驱动浏览器把正文粘贴进 mp.weixin.qq.com 编辑器并保存草稿。**封面选择与发表由你手动完成**（by design）。

省掉的是：mdnice 网页转换 → 手动复制 → 后台粘贴 → 手动调格式，这四步。

## 特性

- **面板选文**：自动扫描文章库（`YYYY-MM-DD-*` 目录，每目录一篇同名主 `.md`），按日期倒序列出
- **本地转换引擎**：markdown-it + juice，与 mdnice 同款管线——Markdown → 每个标签带内联样式的 HTML，公众号编辑器直接可用，不依赖任何第三方网站
- **5 套主题**：科技蓝 / 极客黑 / 橙心 / 微信绿 / 凝夜紫，面板下拉即时切换；主题就是一个 CSS 文件，可改可加
- **代码高亮**：highlight.js，技术文章友好
- **图片零手工**：本地图片以 base64 嵌入，粘贴时公众号编辑器自动转存为微信托管 URL（实测通过）
- **标题/摘要/作者**面板可编辑（发布标题不必等于 md 的 H1，时间戳、编号等可去掉）
- **范围收口**：agent 只做到「保存草稿」；封面（含微信自带 AI 生成封面）与发表/群发由你手动，避免不可撤回的误操作

## 环境要求

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) `>=0.4.0-rc.1 <0.5.0`（`engines.dsh` 已声明）
- Windows + Edge（浏览器自动化实测环境；其他平台未测）
- 一个微信公众号账号（个人未认证号可用——发表 API 已被微信回收，所以本插件走浏览器粘贴）

## 安装

```bash
git clone https://github.com/lookout1992/dsh-mp-publisher.git
```

然后二选一：

- **DSH 界面**：Plugins → Add plugin → 选择 `dsh-mp-publisher` 本地目录安装
- **会话内**：让 agent 执行 `plugin_manager` 的 `install_bundle`，target 为仓库绝对路径

安装后刷新页面，左侧边栏出现「公众号」面板。

**配套技能（必装）**：把 `skills/mp-publish/` 复制到你的项目 `.dsh\skills\` 目录（或全局技能目录）。面板点「粘贴到公众号」后，agent 按这个技能驱动浏览器完成粘贴；技能里沉淀了完整的 UIA 踩坑经验（元素定位、滚动、真实点击、登录态处理）。

## 配置

编辑 `cordis.patch.yml`：

```yaml
config:
  articlesRoot: 'D:\your\article\library'   # 必填：文章库根目录（只读）
  outDir: ''                                 # 可选：转换结果输出目录，空 = 包内 out\
  theme: techblue                            # 默认主题：techblue|geekblack|orangeheart|normal|nightpurple
```

文章库约定：根目录下每个 `YYYY-MM-DD-标题` 子目录是一篇文章，目录内放同名主文 `YYYY-MM-DD-标题.md`，配图（png/jpg/webp/svg 同名导出图）放同目录，引擎按相对路径自动嵌入。

## 使用流程

1. 写完文章（你的写作流程照旧，AI 味检查在写作阶段完成）
2. DSH 左侧「公众号」面板 → 选文章 → 预览确认（可切主题、改标题/摘要）
3. 点「**粘贴到公众号**」→ 请求排队进当前会话
4. agent 自动：打开公众号后台（登录态过期会请你扫码）→ 新建图文 → 填标题/摘要 → 粘贴正文 → 保存草稿
5. 你手动：选封面（可用微信自带「一键生成封面」）→ 发表（静默/群发）

## 工作原理

```
文章库 (md) ──面板选择──▶ host 引擎：markdown-it + juice 内联化（图片 base64）
     ▲                                    │
 面板预览/编辑标题摘要 ◀── REST 路由 ──────┘
     │ 点「粘贴到公众号」
     ▼ 排队用户消息交给会话 agent
agent 驱动 Edge（CUA/UIA 通道）→ mp.weixin.qq.com 编辑器
     → 填标题/摘要 → win.paste(html) → 字数校验 → 保存草稿 → 停
```

- 面板与 host 通过本机 REST 路由通信（loopback + 同源 + 自定义头信任模型，越界路径 403）
- 发布请求以排队用户消息的形式交给当前会话（进 session log，天然可追溯）
- 浏览器自动化用 DSH 的 computer-use（CUA）通道操作 Edge，不装任何浏览器插件

## 自定义主题

主题 = `engine/theme-<name>.css` 一个文件。新增 `theme-mysky.css` 即自动出现在面板下拉框；样式建议参考现有主题（注意：`table` 不要设 `width:100%`，会触发公众号编辑器「溢出风险」警告）。

预览全部主题：`node engine/compare-themes.js <某篇文章.md> preview.html`

## 开发

```bash
cd engine && npm install
node --test convert.test.js     # 引擎单测（5 用例）
```

## 已知限制

- 只做到保存草稿（封面/发表手动——2026-12 使用决策，避免群发误操作）
- Windows + Edge 实测；macOS/Linux 的浏览器自动化未验证
- 修改 host 代码后重新应用若报 `duplicate exact route`，是 DSH host 热重载不释放旧路由注册所致——换路由路径（如 v2→v3）或重启 DSH
- 公众号后台改版可能导致流程选择器失效，按 `skills/mp-publish` 中的定位策略更新

## License

[MIT](LICENSE)

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
