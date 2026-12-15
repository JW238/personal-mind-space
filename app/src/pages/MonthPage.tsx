import { useMemo, useState } from "react";
import { Outline } from "../components/Outline";
import { CompletedStrip, QuadrantBoard } from "../components/QuadrantBoard";
import { ROLE_COLORS } from "../data/colors";
import {
  currentYearMonth,
  formatYearMonth,
  shiftYearMonth,
} from "../data/dates";
import { buildTree, computeProgress, visibleRows } from "../data/derive";
import {
  useActiveRoles,
  useMonth,
  useMonthNodes,
  useRoleMap,
} from "../data/queries";
import type { Month } from "../data/types";
import { addRoleBranch, createMonth } from "../ops/months";
import { ReviewBanner } from "./ReviewPage";
import { useLocalStorage } from "../useLocalStorage";

/** 🧠 本月：按角色拆解头绪和任务（v1 用大纲，v2 加思维导图画布） */
export function MonthPage() {
  const [ym, setYm] = useState(currentYearMonth);
  const month = useMonth(ym);
  const thisMonth = currentYearMonth();

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <header className="mb-6 flex items-center gap-2">
        <button
          onClick={() => setYm(shiftYearMonth(ym, -1))}
          className="rounded px-2 py-1 text-neutral-400 hover:bg-neutral-100"
          title="上个月"
        >
          ‹
        </button>
        <h1 className="text-xl font-semibold">{formatYearMonth(ym)}</h1>
        <button
          onClick={() => setYm(shiftYearMonth(ym, 1))}
          className="rounded px-2 py-1 text-neutral-400 hover:bg-neutral-100"
          title="下个月"
        >
          ›
        </button>
        {ym !== thisMonth && (
          <button
            onClick={() => setYm(thisMonth)}
            className="ml-1 rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs text-neutral-600 hover:bg-neutral-200"
          >
            回到本月
          </button>
        )}
      </header>

      {ym === thisMonth && <ReviewBanner />}
      {month === undefined ? null : month === null ? (
        ym < thisMonth ? (
          <p className="text-sm text-neutral-400">这个月没有记录。</p>
        ) : (
          <div className="rounded-xl border border-dashed border-neutral-300 p-10 text-center">
            <p className="text-sm text-neutral-600">
              还没有{formatYearMonth(ym)}的计划。
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              会为每个角色建好一级分支，你只需要往下拆解。
            </p>
            <button
              onClick={() => createMonth(ym)}
              className="mt-5 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
            >
              创建{formatYearMonth(ym)}计划
            </button>
          </div>
        )
      ) : (
        <MonthOutline key={month.id} month={month} />
      )}
    </div>
  );
}

type MonthView = "outline" | "split" | "quadrant";

function MonthOutline({ month }: { month: Month }) {
  const allNodes = useMonthNodes(month.id);
  // 收集箱里的条目也挂在月份上，但还没分类，不在大纲里显示
  const nodes = useMemo(() => allNodes?.filter((n) => !n.inInbox), [allNodes]);
  const [view, setView] = useLocalStorage<MonthView>("pms.monthView", "split");
  const roleMap = useRoleMap();
  const activeRoles = useActiveRoles();
  const [hideDone, setHideDone] = useLocalStorage("pms.hideDone", false);
  const [collapsedList, setCollapsedList] = useLocalStorage<string[]>(
    "pms.collapsed",
    [],
  );
  const collapsed = useMemo(() => new Set(collapsedList), [collapsedList]);

  // useMemo：只有节点或角色变化时才重新计算，避免每次渲染都重建整棵树
  const tree = useMemo(() => {
    if (!nodes || !roleMap) return null;
    const roleOrder = new Map(
      [...roleMap.values()].map((r) => [r.id, r.order]),
    );
    return buildTree(nodes, roleOrder);
  }, [nodes, roleMap]);
  const progress = useMemo(
    () => (tree ? computeProgress(tree) : new Map()),
    [tree],
  );
  const rows = useMemo(
    () => (tree ? visibleRows(tree, collapsed, hideDone) : []),
    [tree, collapsed, hideDone],
  );

  if (!tree || !roleMap || !activeRoles) return null;

  const top = tree.children.get(null) ?? [];
  const total = top.reduce(
    (acc, n) => {
      const p = progress.get(n.id);
      return {
        done: acc.done + (p?.done ?? 0),
        total: acc.total + (p?.total ?? 0),
      };
    },
    { done: 0, total: 0 },
  );
  const missingRoles = activeRoles.filter(
    (r) => !top.some((n) => n.roleId === r.id),
  );

  function setCollapsed(id: string, value: boolean) {
    const next = new Set(collapsed);
    if (value) next.add(id);
    else next.delete(id);
    setCollapsedList([...next]);
  }

  // 除了角色分支，还一行都没写：显示上手提示
  const isEmpty = (nodes ?? []).every((n) => n.parentId === null);

  const outline = (
    <div>
      {isEmpty && (
        <div className="mb-5 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-neutral-700">
          <p className="mb-2 font-medium">怎么开始 👇</p>
          <ol className="list-decimal space-y-1 pl-5 text-[13px]">
            <li>
              点角色下面的 <span className="text-neutral-400">+ 写点什么…</span>
              ，写下这个月作为这个角色想做的事
            </li>
            <li>写完按 Enter 接着写下一条；按 Tab 变成上一条的子项</li>
            <li>
              把鼠标放到一行上，点 <b>设为任务</b>，再点 <b>重要</b> /{" "}
              <b>紧急</b>，它就会出现在右边的四象限里
            </li>
          </ol>
          <p className="mt-2 text-xs text-neutral-500">
            不是每条都要是任务：只是想法、方向的，保持原样就好。
          </p>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between text-xs text-neutral-500">
        <span>
          任务完成 {total.done} / {total.total}
        </span>
        <label className="flex cursor-pointer items-center gap-1.5 select-none">
          <input
            type="checkbox"
            checked={hideDone}
            onChange={(e) => setHideDone(e.currentTarget.checked)}
          />
          隐藏已完成
        </label>
      </div>

      <Outline
        tree={tree}
        rows={rows}
        progress={progress}
        roleMap={roleMap}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
      />

      {missingRoles.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-2">
          {missingRoles.map((r) => (
            <button
              key={r.id}
              onClick={() => addRoleBranch(month.id, r.id)}
              className="flex items-center gap-1.5 rounded-full border border-dashed border-neutral-300 px-3 py-1 text-xs text-neutral-500 hover:border-neutral-400"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: ROLE_COLORS[r.color].dot }}
              />
              添加「{r.name}」分支
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const board = <QuadrantBoard tree={tree} nodes={nodes!} roleMap={roleMap} />;

  return (
    <>
      <div className="mb-6 inline-flex rounded-lg bg-neutral-100 p-0.5 text-xs">
        {(
          [
            ["outline", "大纲"],
            ["split", "分屏"],
            ["quadrant", "四象限"],
          ] as Array<[MonthView, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setView(key)}
            className={`rounded-md px-3 py-1 ${view === key ? "bg-white font-medium shadow-sm" : "text-neutral-500 hover:text-neutral-800"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "outline" && <div className="max-w-3xl">{outline}</div>}
      {view === "quadrant" && board}
      {view === "split" && (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-8">
          {outline}
          <div className="sticky top-4 self-start">{board}</div>
        </div>
      )}

      <CompletedStrip tree={tree} nodes={nodes!} roleMap={roleMap} />

      <ShortcutHelp />
    </>
  );
}

function ShortcutHelp() {
  const items: Array<[string, string]> = [
    ["Enter", "新建 / 编辑"],
    ["Tab", "缩进"],
    ["⇧Tab", "反缩进"],
    ["Esc", "退出编辑"],
    ["U", "紧急"],
    ["I", "重要"],
    ["T", "想法↔任务"],
    ["空格", "完成"],
    ["D", "截止日期"],
    ["⌥↑↓", "移动"],
  ];
  return (
    <div className="mt-12 border-t border-neutral-100 pt-4">
      <p className="mb-2 text-xs text-neutral-400">
        快捷键（字母键在选中模式下使用：按 Esc 退出编辑）
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {items.map(([k, label]) => (
          <span key={k} className="text-xs text-neutral-500">
            <kbd className="mr-1 rounded border border-neutral-200 bg-neutral-50 px-1 font-sans text-[11px]">
              {k}
            </kbd>
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
