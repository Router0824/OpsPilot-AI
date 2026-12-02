import type { Task } from "./types";

export const taskStatuses = [
  ["todo", "Todo", "待办"],
  ["in_progress", "In progress", "进行中"],
  ["blocked", "Blocked", "受阻"],
  ["done", "Done", "完成"],
] as const;

export const taskPriorities = [
  ["critical", "Critical", "紧急"],
  ["high", "High", "高"],
  ["medium", "Medium", "中"],
  ["low", "Low", "低"],
] as const;

type TaskPriority = typeof taskPriorities[number][0];
export type TaskBulkChanges = Partial<{
  status: Task["status"];
  owner: string;
  priority: TaskPriority;
  deadline: string | null;
}>;

export type TaskSort = "" | "deadline" | "priority" | "title";

export function sortBoardTasks(tasks: Task[], sort: TaskSort, locale: string) {
  const byDeadline = (a: Task, b: Task) => (a.deadline || "9999").localeCompare(b.deadline || "9999");
  const rank = (task: Task) => {
    const index = taskPriorities.findIndex(([value]) => value === task.priority);
    return index === -1 ? taskPriorities.length : index;
  };
  switch (sort) {
    case "deadline": return tasks.toSorted((a, b) => byDeadline(a, b) || rank(a) - rank(b));
    case "priority": return tasks.toSorted((a, b) => rank(a) - rank(b) || byDeadline(a, b));
    case "title": return tasks.toSorted((a, b) => a.title.localeCompare(b.title, locale));
    default: return tasks;
  }
}
