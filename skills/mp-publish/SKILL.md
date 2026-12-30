---
name: mp-publish
description: 公众号粘贴插件配套的浏览器粘贴流程技能。触发词：粘贴到公众号、贴进公众号编辑器。由 mp-publisher 插件面板触发或用户直接说「粘贴到公众号」时使用。前提：文章已由引擎转换为带内联样式的 HTML（mp-publisher\out\*.html）。⚠️ 范围：只做到「保存为草稿」为止；封面选择与发表/群发一律由用户手动，agent 不得代操作。
---

# 公众号浏览器粘贴流程（agent 驱动 Edge）

> 实测日期：2026-12-30（Windows + Edge + 个人未认证订阅号）。个人未认证号的发表 API（freepublish）已被微信回收，故走浏览器复制粘贴；本流程全链路当日真实后台验证通过。

## 输入

- `htmlPath`：转换好的 HTML 文件（mp-publisher\out\ 下）
- `title` / `digest` / `author`（面板或用户提供）
- 无 mode：流程到「保存为草稿」结束

## 前置检查

1. **登录态**：打开 https://mp.weixin.qq.com/（新窗口见下）。若出现二维码 → 告知用户扫码，轮询页面树直到后台首页（含「新的创作」区域）出现。
2. **窗口策略**：不要动用户已开的 Edge 窗口/页签。用 `win.pressKey('n', ['ctrl'])` 在用户主窗口后台新开窗口（Level 4 实测可行）；地址栏导航见下。

## UIA 操作要点（实测踩坑，务必遵守）

1. **每个 cua_run_code 程序必须先 `getAccessibilityTree` 才能使用元素 id**（跨程序 id 不自动有效）。
2. **元素 id 会变**（页面重渲染后 RuntimeId 变化）：每次操作前重新读树、按文本/helpText/automationId 匹配行，正则提取 `[id]`。
3. **可点击的 div 是 `Group patterns=["Invoke"]`**；链接是 Hyperlink；按钮是 Button。优先 `invoke(elementId)`，不用坐标点击。
4. **组合键 PostMessage 不稳**：Ctrl+N 可行，但 Ctrl+T / Ctrl+L 常失效。地址栏导航用：读树找 `view_1017`（地址和搜索栏 Edit）→ `click(地址栏id)` → `typeText(url)` → `pressKey('Enter')`。
5. **USER_ACTIVE（用户正在用电脑）会暂停 typeText/paste/scroll**：等待 20-25 秒重试；急用 `setValue(地址栏id, url)`（不需要输入静默期）+ Enter。
6. **被遮挡窗口截图会白屏**（Chromium 挂起绘制），但 accessibility tree 完全可用——先读树，截图仅用于需要看视觉样式时（可 `window.show()` 恢复）。
7. **不要直连带 token 的 cgi-bin URL**（白屏）；从根地址 https://mp.weixin.qq.com/ 进，靠 cookie 登录态。
8. 中文文本匹配注意全角引号「」和 \u00A0 不间断空格。
9. **视口外元素点击会报 INVALID_ARGUMENT**：先滚动（需截图后在窗口中部坐标滚）；contenteditable 输入框是 Edit 控件时可用 `setValue` 绕过滚动（Level 4）。
10. **封面等 UIA 不暴露可点容器的元素**：需激活窗口后真实鼠标点击（`useSystemInput: true`，先 `mouseMove` 送 hover 事件）。

## 粘贴流程（逐步）

### A. 进编辑器
1. 后台首页 → 树里找「新的创作」区域 → 其后第一个 `Group patterns=["Invoke"]`（含 Text「文章」）→ invoke。等待编辑器出现「请在这里输入标题」。
2. 编辑器关键字段（按 automationId/占位文本定位）：
   - 标题：Group「请在这里输入标题」
   - 作者：Edit automationId="author"
   - 摘要：Edit automationId="js_description"（占位「选填，不填写则默认抓取正文开头…」）
   - 正文：Group「从这里开始写正文」（contenteditable）

### B. 填写与粘贴
3. click(标题 Group) → `typeText(title)`；作者/摘要同理（click + typeText；摘要在视口外时用 `setValue`）。
4. **粘贴正文**：click(正文 Group) → 读 HTML 文件内容（`await import('node:fs')`）→ `win.paste(html, { format: 'html' })`。等待 5-8 秒（大文件更久）。
5. 若弹「内容结构检测」对话框 → 找 Button「继续插入」→ invoke（这是粘贴完成的暂停确认）。
6. **完整性校验**：读树找「正文字数」后的数字，与面板显示的字数核对；正文 iframe Document 应含文章 H1 文本。
7. 弹窗风险提示（如「第 N 段存在溢出问题」）→ 截图给用户看，如实报告，不隐瞒。
8. **图片自动转存**：粘贴时本地 base64 图片会被公众号编辑器自动上传为微信托管 URL（mmbiz.qpic.cn），无需手动传图（实测 2/2 张转存成功）。

### C. 封面 —— 不做（用户手动）
9. 封面选择（含「一键生成封面」AI 生成）由用户在后台手动完成，agent 不代操作。

### D. 保存与交接
10. 点「保存为草稿」Button → 等待「已保存」。
11. 明确告知用户：「粘贴完成，已保存草稿。封面与发表请手动操作」，并简报字数/标题/摘要核对结果。

### E. 发表 —— 不做（用户手动）
12. 发表（静默/群发）由用户在后台手动完成，agent 不代点「发表」。

## 异常处理

| 现象 | 处理 |
|---|---|
| 出现登录二维码 | 告知用户扫码，轮询树（每 5s，最多 12 次）直到后台首页出现 |
| 粘贴后正文空/字数 0 | 检查是否停在「继续插入」弹窗；否则重试粘贴；仍失败报告用户 |
| 找不到元素 | 重读树（id 已变）；按占位文本/automationId 搜索；仍找不到截图报告 |
| FOREGROUND_DENIED | 请用户点一下目标编辑器窗口让它到前台，等 15-30 秒后重试 |
| 页面改版 | 按 UIA 要点重新定位；更新本技能的选择器说明 |
| 用户中途操作浏览器 | 出现 activity notice 后先读当前状态再继续；冲突时停下来问 |

## 测试清理

测试草稿在公众号后台「草稿箱」手动删除即可。
