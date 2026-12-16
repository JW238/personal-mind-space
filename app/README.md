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

## 界面

只有一个主界面：

| 区域 | 用途 |
|---|---|
| ☰ 大纲（左上角抽屉） | 按角色拆解这个月的目标；把事情设为**任务**（一次性）或**习惯**（每周 N 次） |
| 还没排的事（左栏） | 这个月还没定日子的任务。拖到时间线某一天就排上；拖回来取消 |
| 时间线（中间，周 / 月） | 任务是一段线（可拖动、拖右端拉长），习惯是一串点（点格子打勾）。最右边是各角色的完成构成（堆叠条形图） |
| 日记（右侧面板） | 点时间线上的日期打开，可以边看统计边写；输入 @ 提到任务 |
| 收集箱 / 设置 / 月末回顾 | 弹窗。任何时候按 ⌥N 快速记一笔 |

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
