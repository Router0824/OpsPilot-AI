import type { Task } from "./types";

export type TaskFocus = "open" | "attention" | "blocked" | "overdue" | "due-soon" | "unassigned";

export const taskFocusOptions: [TaskFocus, string, string][] = [
  ["open", "Open tasks", "未完成任务"],
  ["attention", "Needs attention", "需要关注"],
  ["blocked", "Blocked", "受阻"],
  ["overdue", "Overdue", "已逾期"],
  ["due-soon", "Due in 7 days", "近 7 天到期"],
  ["unassigned", "Needs an owner", "缺少负责人"],
];

export function localDateKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function formatTaskDate(value: string, locale: "en" | "zh") {
  return new Date(`${value}T12:00:00`).toLocaleDateString(locale === "zh" ? "zh-CN" : "en", { month: "short", day: "numeric" });
}

export function taskSignals(task: Task, now = new Date()) {
  const today = localDateKey(now);
  const end = new Date(now);
  end.setDate(end.getDate() + 6);
  const active = task.status !== "done";
  return {
    blocked: task.status === "blocked",
    overdue: active && !!task.deadline && task.deadline < today,
    dueSoon: active && !!task.deadline && task.deadline >= today && task.deadline <= localDateKey(end),
    unassigned: !task.owner.trim() || task.owner === "Unassigned",
  };
}

export function matchesTaskFocus(task: Task, focus: TaskFocus, now = new Date()) {
  if (task.status === "done") return false;
  const { blocked, overdue, dueSoon, unassigned } = taskSignals(task, now);
  switch (focus) {
    case "open": return true;
    case "attention": return blocked || overdue || unassigned;
    case "blocked": return blocked;
    case "overdue": return overdue;
    case "due-soon": return dueSoon;
    case "unassigned": return unassigned;
  }
}

const priorityRank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export function sortAttentionTasks(tasks: Task[], now: Date) {
  function rank(task: Task) {
    const { overdue, blocked } = taskSignals(task, now);
    return overdue ? 0 : blocked ? 1 : 2;
  }

  return tasks.filter((task) => matchesTaskFocus(task, "attention", now)).sort((a, b) =>
    rank(a) - rank(b)
    || (priorityRank[a.priority] ?? 4) - (priorityRank[b.priority] ?? 4)
    || (a.deadline || "9999").localeCompare(b.deadline || "9999")
  );
}
