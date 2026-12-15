import { useState } from "react";
import { BackupReminder } from "../components/BackupReminder";
import { JournalEditor } from "../components/JournalEditor";
import { TaskItem } from "../components/TaskItem";
import {
  currentYearMonth,
  formatDayCN,
  todayString,
  weekStartOf,
} from "../data/dates";
import { quadrantOf } from "../data/derive";
import { useDay, useMonth, useWeekPlan } from "../data/queries";
import type { ID, MindNode } from "../data/types";
import {
  byPriority,
  mentionItemsFor,
  type TaskContext,
  useTaskContext,
} from "../data/useTaskContext";
import { MAX_FOCUS, setFocus } from "../ops/days";
import { ReviewBanner } from "./ReviewPage";

/**
 * 📅 今天（首页）
 * 早上：从本周清单挑最多 3 件 → 晚上：勾选完成情况 + 写日记。
 */
export function TodayPage() {
  const today = todayString();
  const ctx = useTaskContext();
  const day = useDay(today);
  const week = useWeekPlan(weekStartOf(today));
  const month = useMonth(currentYearMonth());
  const [picking, setPicking] = useState(false);

  if (!ctx || day === undefined || week === undefined || month === undefined)
    return null;

  const focus = (day?.focusIds ?? [])
    .map(ctx.resolve)
    .filter((n): n is MindNode => !!n && !n.deletedAt);
  const doneCount = focus.filter((n) => n.status === "done").length;
  const showPicker = picking || focus.length === 0;
  const hour = new Date().getHours();
  const greeting =
    hour < 11
      ? "早上好。今天先做哪几件？"
      : hour >= 18
        ? "今天辛苦了，写写总结吧。"
        : "专注眼前这几件事。";

  return (
    <div className="mx-auto max-w-2xl px-8 py-10">
      <ReviewBanner />
      <BackupReminder weekly={false} />
      <header className="mb-8">
        <h1 className="text-2xl font-semibold">{formatDayCN(today)}</h1>
        <p className="mt-1 text-sm text-neutral-500">{greeting}</p>
      </header>

      <section className="mb-10">
        {showPicker ? (
          <FocusPicker
            ctx={ctx}
            weekIds={
              week ? { rocks: week.rockIds, others: week.otherIds } : null
            }
            monthId={month?.id}
            initial={focus.map((n) => n.id)}
            onDone={(ids) => {
              setFocus(today, ids);
              setPicking(false);
            }}
            onCancel={focus.length > 0 ? () => setPicking(false) : undefined}
          />
        ) : (
          <>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-sm font-medium">今日聚焦</h2>
              <button
                onClick={() => setPicking(true)}
                className="text-xs text-neutral-400 hover:text-neutral-700"
              >
                调整
              </button>
            </div>
            <div className="rounded-xl border border-neutral-200 px-4 py-2">
              {focus.map((n) => (
                <TaskItem
                  key={n.id}
                  node={n}
                  role={ctx.roleOf(n.id)}
                  className="py-1"
                />
              ))}
            </div>
          </>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between border-t border-neutral-100 pt-6">
          <h2 className="text-sm font-medium">今日总结</h2>
          {focus.length > 0 && (
            <span
              className={`text-xs ${doneCount === focus.length ? "text-emerald-600" : "text-neutral-400"}`}
            >
              完成 {doneCount} / {focus.length}
            </span>
          )}
        </div>
        <JournalEditor
          key={today}
          date={today}
          initialContent={day?.journal}
          mentionItems={mentionItemsFor(ctx, month?.id)}
        />
      </section>
    </div>
  );
}

/**
 * 挑选今日聚焦：默认从本周清单里选；本周没有计划时，从本月 ① ② 象限里选。
 * 最多 3 件；如果一件 ② 都没选，会提醒一下（保护长期目标）。
 */
function FocusPicker({
  ctx,
  weekIds,
  monthId,
  initial,
  onDone,
  onCancel,
}: {
  ctx: TaskContext;
  weekIds: { rocks: ID[]; others: ID[] } | null;
  monthId: ID | undefined;
  initial: ID[];
  onDone: (ids: ID[]) => void;
  onCancel?: () => void;
}) {
  const [selected, setSelected] = useState<ID[]>(initial);
  const [showAll, setShowAll] = useState(false);

  const isOpenTask = (n: MindNode | undefined): n is MindNode =>
    !!n && n.isTask && n.status === "open" && !n.deletedAt;
  const rockIds = new Set(
    (weekIds?.rocks ?? []).map((id) => ctx.resolve(id)?.id),
  );
  const weekTasks = weekIds
    ? [...weekIds.rocks, ...weekIds.others].map(ctx.resolve).filter(isOpenTask)
    : [];
  const monthTasks = ctx.nodes.filter(
    (n) => n.monthId === monthId && !n.inInbox && isOpenTask(n),
  );

  let candidates: MindNode[];
  let source: string;
  if (weekTasks.length > 0 && !showAll) {
    candidates = weekTasks;
    source = "来自本周清单";
  } else if (weekTasks.length > 0 || showAll) {
    candidates = monthTasks;
    source = "本月所有未完成任务";
  } else {
    candidates = monthTasks.filter((n) => quadrantOf(n) <= 2);
    source = "本周还没有计划，先从本月 ① ② 象限里选";
  }
  candidates = [...new Map(candidates.map((n) => [n.id, n])).values()].sort(
    byPriority(ctx),
  );
  // 已选但不在候选里的（比如昨天选的）也要显示，否则没法取消
  for (const id of selected) {
    const n = ctx.tree.byId.get(id);
    if (n && !candidates.some((c) => c.id === id)) candidates.unshift(n);
  }

  const toggle = (id: ID) =>
    setSelected((s) =>
      s.includes(id)
        ? s.filter((x) => x !== id)
        : s.length < MAX_FOCUS
          ? [...s, id]
          : s,
    );
  const hasQ2 = selected.some((id) => {
    const n = ctx.tree.byId.get(id);
    return n && quadrantOf(n) === 2;
  });

  return (
    <div className="rounded-xl border border-neutral-200 p-5">
      <div className="mb-1 flex items-baseline justify-between">
        <h2 className="text-base font-medium">今天做什么？</h2>
        <span className="text-xs text-neutral-400">
          {selected.length} / {MAX_FOCUS}
        </span>
      </div>
      <p className="mb-4 text-xs text-neutral-400">{source}</p>

      {candidates.length === 0 ? (
        <div className="py-2">
          <p className="mb-4 text-sm text-neutral-500">
            {monthId
              ? '本月的任务都完成了，或者还没有标成"任务"。'
              : "这个月还没有计划。"}
            先去"本月"按角色写下这个月想做的事，再回来挑今天的。
          </p>
          <a
            href="#/month"
            className="inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
          >
            去本月做计划 →
          </a>
        </div>
      ) : (
        <div className="space-y-0.5">
          {candidates.map((n) => {
            const on = selected.includes(n.id);
            const full = !on && selected.length >= MAX_FOCUS;
            return (
              <button
                key={n.id}
                onClick={() => toggle(n.id)}
                disabled={full}
                className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left ${on ? "bg-neutral-100" : "hover:bg-neutral-50"} disabled:opacity-40`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${on ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"}`}
                >
                  {on ? selected.indexOf(n.id) + 1 : ""}
                </span>
                <span className="min-w-0 flex-1">
                  <TaskItem node={n} role={ctx.roleOf(n.id)} readOnly />
                </span>
                {rockIds.has(n.id) && <span title="本周大石头">🪨</span>}
              </button>
            );
          })}
        </div>
      )}

      {selected.length > 0 && !hasQ2 && (
        <p className="mt-3 text-xs text-amber-700">
          💡 建议至少选 1 件 ② 象限（重要但不紧急）的事，长期目标才会推进。
        </p>
      )}

      {candidates.length > 0 && (
        <div className="mt-5 flex items-center gap-3">
          <button
            onClick={() => onDone(selected)}
            disabled={selected.length === 0}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-30"
          >
            开始今天
          </button>
          {selected.length === 0 && (
            <span className="text-xs text-neutral-400">
              先点上面的任务，选 1–3 件
            </span>
          )}
          {onCancel && (
            <button
              onClick={onCancel}
              className="text-sm text-neutral-500 hover:text-neutral-800"
            >
              取消
            </button>
          )}
          {weekTasks.length > 0 && (
            <button
              onClick={() => setShowAll((v) => !v)}
              className="ml-auto text-xs text-neutral-400 hover:text-neutral-700"
            >
              {showAll ? "只看本周清单" : "显示本月其他任务"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
