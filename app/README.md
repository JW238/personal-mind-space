# Personal Mind Space

基于《高效能人士的七个习惯》的个人规划工具 + 每晚日记。产品说明见 [../PRODUCT.md](../PRODUCT.md)。

## 运行

```bash
npm install        # 第一次运行前
npm run dev        # 开发模式：http://localhost:5173/personal-mind-space/
npm run build      # 打包到 dist/
npm run preview    # 预览打包结果（含 PWA）：http://localhost:4173/personal-mind-space/
```

> 线上地址：https://jw238.github.io/personal-mind-space/ （推送到 main 后自动部署，见 .github/workflows/deploy.yml）
>
> ⚠️ 浏览器数据按"网址"隔离：5173、4173 和以后部署的网址，各自是一份独立的数据。
> 换网址时，先在旧网址"设置 → 导出 JSON"，再到新网址导入。

## 页面
| 页面 | 用途 |
|---|---|
| 📅 今天 | 早上从本周清单挑 ≤3 件；晚上勾选 + 写日记（输入 @ 提到任务） |
| 📆 本周 | 周日为每个角色选大石头 🪨；显示上周未完成和推迟次数 |
| 🧠 本月 | 大纲 / 分屏 / 四象限；底部"本月已完成"彩色方块 |
| 📔 日记 | 日历 + 历史日记，可补写 |
| 📥 收集箱 | 随手记，之后放进某个角色。任何页面按 ⌥N 快速记录 |
| 🔁 月末回顾 | 有未完成的旧月份任务时，"今天"顶部会出现入口 |

## 大纲快捷键
编辑模式：Enter 新建 · Tab / ⇧Tab 缩进 · ⌘Enter 完成 · Esc 退出编辑 · ↑↓ 上下行 · ⌥↑↓ 移动
选中模式：U 紧急 · I 重要 · T 想法↔任务 · 空格 完成 · D 截止日期 · ←→ 折叠 · Delete 删除

## 代码结构
```
src/
├── data/          数据层：类型、数据库、查询、派生计算（象限 / 进度 / 树）
├── ops/           操作层：所有写入都在这里（节点、月份、周、日、收集箱、回顾、备份）
├── components/    大纲、四象限、日记编辑器、任务行……
├── pages/         各个页面
└── dev/seed.ts    开发用示例数据（控制台：await (await import('/src/dev/seed.ts')).seed()）
```
