# 示例文章（用于试用面板与主题预览）

# 每日进化·示例篇：示例标题——描述性副标题

> 这是引用块：用于场景 hook 或要点提示。

## 一级小节标题

正文段落，示例文字。**加粗**、*斜体*、`set_clock_uncertainty` 行内代码。

## 代码块示例

```tcl
create_clock -name CLK_MAIN -period 400
set_clock_uncertainty -setup 0.75 [get_clocks CLK_MAIN]
report_clock_timing -type skew
```

## 表格示例

| 命令 | 作用 | 出处 |
|---|---|---|
| report_clock_qor | 时钟树 QoR | Innovus TCR |
| report_ccopt_pin_insertion_delays | sink 插入延迟 | Innovus TCR |

- 列表项一
- 列表项二

配图放同目录，用相对路径引用：`![图片说明](demo-figure.png)`
