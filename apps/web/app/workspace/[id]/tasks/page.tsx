"use client";

import { use, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  LayoutGrid,
  List,
  Network,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  SquareCheck,
  X,
} from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { PageTitle } from "@/components/PageTitle";
import { useApp } from "@/components/AppProvider";
import { TaskBulkBar, taskBulkLimit } from "@/components/TaskBulkBar";
import { api } from "@/lib/api";
import { sortBoardTasks, taskPriorities, taskStatuses as columns, type TaskBulkChanges, type TaskSort } from "@/lib/task-board";
import { formatTaskDate, matchesTaskFocus, taskFocusOptions, taskSignals, type TaskFocus } from "@/lib/task-focus";
import type { Task } from "@/lib/types";

const statusFlow = columns.map(([status]) => status);
const taskDragType = "application/x-opspilot-task";
type TaskDraft = { title: string; owner: string; deadline: string; priority: string };
type TaskEdit = { title: string; description: string; owner: string; deadline: string; priority: string; status: Task["status"]; milestone: string; dependencies: string; expected_output: string };
const emptyDraft: TaskDraft = { title: "", owner: "", deadline: "", priority: "medium" };

function taskEditFields(task: Task): TaskEdit {
  return {
    title: task.title,
    description: task.description || "",
    owner: taskSignals(task).unassigned ? "" : task.owner,
    deadline: task.deadline || "",
    priority: task.priority,
    status: task.status,
    milestone: task.milestone || "Backlog",
    dependencies: task.dependencies.join(", "),
    expected_output: task.expected_output || "",
  };
}

export default function TasksPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ focus?: string | string[]; task?: string | string[] }>;
}) {
  const { id } = use(params);
  const search = use(searchParams);
  const focus = taskFocusOptions.find(([value]) => value === search.focus)?.[0] ?? "";
  const taskId = typeof search.task === "string" ? search.task : "";
  return <TaskBoard key={JSON.stringify([id, focus, taskId])} id={id} initialFocus={focus} initialTaskId={taskId} />;
}

function TaskBoard({ id, initialFocus, initialTaskId }: { id: string; initialFocus: TaskFocus | ""; initialTaskId: string }) {
  const { locale, text, notify } = useApp();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadStatus, setLoadStatus] = useState<"loading" | "ready" | "failed" | "missing-task">("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [prompt, setPrompt] = useState("帮助我们在两周内完成这个项目。");
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [milestoneFilter, setMilestoneFilter] = useState("");
  const [focusFilter, setFocusFilter] = useState<TaskFocus | "">(initialFocus);
  const [view, setView] = useState<"board" | "list">("board");
  const [sort, setSort] = useState<TaskSort>("");
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [movingId, setMovingId] = useState("");
  const [draggedId, setDraggedId] = useState("");
  const [dropStatus, setDropStatus] = useState<Task["status"] | "">("");
  const [expandedId, setExpandedId] = useState("");
  const [addingStatus, setAddingStatus] = useState<Task["status"] | "">("");
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<TaskDraft>(emptyDraft);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editForm, setEditForm] = useState<TaskEdit | null>(null);
  const [savingTask, setSavingTask] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api<Task[]>(`/api/workspaces/${id}/tasks`, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setTasks(result);
      const requestedTask = result.find(task => task.id === initialTaskId);
      if (requestedTask) {
        setEditingTask(requestedTask);
        setEditForm(taskEditFields(requestedTask));
      }
      setLoadStatus(initialTaskId && !requestedTask ? "missing-task" : "ready");
    }).catch(() => {
      if (!controller.signal.aborted) setLoadStatus("failed");
    });
    return () => controller.abort();
  }, [id, initialTaskId, loadAttempt]);

  const owners = useMemo(() => Array.from(new Set(tasks.filter((task) => !taskSignals(task).unassigned).map((task) => task.owner))).sort(), [tasks]);
  const milestones = useMemo(() => Array.from(new Set(tasks.map(task => task.milestone).filter(Boolean))).sort(), [tasks]);
  const now = new Date();
  const visibleTasks = sortBoardTasks(tasks.filter((task) => {
    const matchesQuery = `${task.title} ${task.owner} ${task.description} ${task.expected_output} ${task.milestone}`.toLowerCase().includes(query.trim().toLowerCase());
    const matchesOwner = !ownerFilter || (ownerFilter === ":unassigned" ? taskSignals(task, now).unassigned : task.owner === ownerFilter);
    const matchesFocus = !focusFilter || matchesTaskFocus(task, focusFilter, now);
    return matchesQuery && matchesOwner && matchesFocus && (!priority || task.priority === priority) && (!milestoneFilter || task.milestone === milestoneFilter);
  }), sort, locale === "zh" ? "zh-CN" : "en");
  const hasFilters = Boolean(query || priority || ownerFilter || focusFilter || milestoneFilter);
  const busy = Boolean(movingId || creating || planning || savingTask || bulkSaving);
  const visibleIds = new Set(visibleTasks.map(task => task.id));
  const selection = selectedIds.filter(taskId => visibleIds.has(taskId));
  const selected = new Set(selection);

  function priorityLabel(value: string) {
    const priority = taskPriorities.find(([key]) => key === value);
    return priority ? text(priority[1], priority[2]) : value;
  }

  function toggleSelected(taskId: string) {
    setSelectedIds(current => current.includes(taskId)
      ? current.filter(id => id !== taskId)
      : current.length < taskBulkLimit ? [...current, taskId] : current);
  }

  function taskCheckbox(task: Task) {
    const checked = selected.has(task.id);
    return <input type="checkbox" className="task-select" aria-label={text(`Select ${task.title}`, `选择「${task.title}」`)}
      checked={checked} disabled={busy || (!checked && selection.length >= taskBulkLimit)} onChange={() => toggleSelected(task.id)} />;
  }

  function clearFilters() {
    setQuery("");
    setPriority("");
    setOwnerFilter("");
    setMilestoneFilter("");
    setFocusFilter("");
    setSelectedIds([]);
  }

  async function applyBulkChanges(changes: TaskBulkChanges) {
    if (busy || !selection.length) return;
    setBulkSaving(true);
    setError("");
    try {
      const changed = await api<Task[]>(`/api/workspaces/${id}/tasks/bulk`, {
        method: "PATCH",
        body: JSON.stringify({ task_ids: selection, changes }),
      });
      const byId = new Map(changed.map(task => [task.id, task]));
      setTasks(current => current.map(task => byId.get(task.id) ?? task));
      setSelectedIds([]);
      notify(text(`${changed.length} tasks updated.`, `已更新 ${changed.length} 项任务。`));
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : text("Unable to update the selected tasks.", "无法批量更新所选任务。");
      setError(message);
      notify(message, "error");
    } finally {
      setBulkSaving(false);
    }
  }

  async function moveTask(task: Task, status: Task["status"]) {
    if (task.status === status || busy) return;
    const previousStatus = task.status;
    setMovingId(task.id);
    setError("");
    setTasks((current) => current.map((item) => item.id === task.id ? { ...item, status } : item));
    try {
      const changed = await api<Task>(`/api/tasks/${task.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setTasks((current) => current.map((item) => item.id === changed.id ? changed : item));
      const [, en, zh] = columns.find(([value]) => value === status)!;
      notify(text(`“${task.title}” moved to ${en}.`, `「${task.title}」已移至${zh}。`));
    } catch (requestError) {
      setTasks((current) => current.map((item) => item.id === task.id ? { ...item, status: previousStatus } : item));
      setError(requestError instanceof Error ? requestError.message : text("Task move failed and was rolled back.", "任务移动失败，已自动还原。"));
    } finally {
      setMovingId("");
    }
  }

  async function generatePlan() {
    if (busy || !prompt.trim()) return;
    setPlanning(true);
    setError("");
    try {
      await api(`/api/workspaces/${id}/plans`, { method: "POST", body: JSON.stringify({ prompt }) });
      const result = await api<Task[]>(`/api/workspaces/${id}/tasks`);
      setTasks(result);
      setPlannerOpen(false);
      notify(text("AI plan created and added to the board.", "AI 执行计划已创建并加入看板。"));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : text("Unable to generate a plan.", "无法生成执行计划。"));
    } finally {
      setPlanning(false);
    }
  }

  async function createTask(status: Task["status"]) {
    const title = draft.title.trim();
    if (!title || busy) return;
    setCreating(true);
    setError("");
    try {
      const created = await api<Task>(`/api/workspaces/${id}/tasks`, {
        method: "POST",
        body: JSON.stringify({ title, status, priority: draft.priority, owner: draft.owner.trim() || "Unassigned", deadline: draft.deadline || null, milestone: "Backlog", evidence: "Human created" }),
      });
      setTasks((current) => [created, ...current]);
      clearFilters();
      setAddingStatus("");
      setDraft(emptyDraft);
      notify(text(`“${created.title}” added to the board.`, `「${created.title}」已加入看板。`));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : text("Unable to create the task.", "无法创建任务。"));
    } finally {
      setCreating(false);
    }
  }

  function openCreator(status: Task["status"]) {
    if (!addingStatus) setDraft(emptyDraft);
    setPlannerOpen(false);
    setAddingStatus(status);
  }

  function openEditor(task: Task) {
    setEditingTask(task);
    setEditForm(taskEditFields(task));
  }

  async function saveTask() {
    if (!editingTask || !editForm?.title.trim() || busy) return;
    setSavingTask(true);
    setError("");
    try {
      const changed = await api<Task>(`/api/tasks/${editingTask.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...editForm,
          title: editForm.title.trim(),
          owner: editForm.owner.trim() || "Unassigned",
          deadline: editForm.deadline || null,
          milestone: editForm.milestone.trim() || "Backlog",
          dependencies: editForm.dependencies.split(",").map((item) => item.trim()).filter(Boolean),
        }),
      });
      setTasks((current) => current.map((item) => item.id === changed.id ? changed : item));
      setEditingTask(null);
      setEditForm(null);
      notify(text(`“${changed.title}” updated.`, `「${changed.title}」已更新。`));
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : text("Unable to update the task.", "无法更新任务。");
      setError(message);
      notify(message, "error");
    } finally {
      setSavingTask(false);
    }
  }

  return (
    <WorkspaceShell id={id} title="Task Board">
      <div className="page task-page">
        <PageTitle title={text("Task Board", "任务看板")} description={text("Track progress, deadlines, and who owns each task.", "跟踪任务进度、截止日期和负责人。")}
          action={loadStatus !== "loading" && loadStatus !== "failed" && <div className="task-heading-actions">
            <button className="button" disabled={busy} aria-expanded={plannerOpen} aria-controls={plannerOpen ? "task-planner" : undefined} onClick={() => { setAddingStatus(""); setPlannerOpen(open => !open); }}><Sparkles size={15} />{text("Plan with AI", "使用 AI 规划")}</button>
            <button className="button primary" disabled={busy} aria-expanded={Boolean(addingStatus)} onClick={() => openCreator("todo")}><Plus size={16} />{text("New task", "新建任务")}</button>
          </div>}/>

        {error && <div className="error task-error">{error}<button onClick={() => setError("")} aria-label={text("Dismiss error", "关闭错误消息")}><X size={13} /></button></div>}

        {loadStatus === "failed" ? <div className="overview-message" role="alert">
          <p>{text("Unable to load tasks.", "无法加载任务。")}</p>
          <button className="button" onClick={() => { setLoadStatus("loading"); setLoadAttempt(value => value + 1); }}>{text("Retry", "重试")}</button>
        </div> : loadStatus === "loading" ? <p className="overview-message" role="status">{text("Loading tasks…", "正在加载任务…")}</p> : <>
        {loadStatus === "missing-task" && <p className="error task-error" role="status">{text("This task is unavailable in the current workspace.", "当前工作区中找不到此任务。")}</p>}
        {plannerOpen && <section className="plan-composer" id="task-planner">
          <div className="plan-copy"><span className="plan-icon"><Sparkles size={15} /></span><div><strong>{text("Generate an execution plan", "生成执行计划")}</strong><p>{text("OpsPilot turns a goal into milestone-based tasks. Review the result on this board.", "OpsPilot 会把目标拆解为里程碑任务，结果会加入此看板供你确认。")}</p></div></div>
          <div className="plan-actions"><input autoFocus aria-label={text("Planning prompt", "计划提示词")} value={prompt} onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) generatePlan(); if (event.key === "Escape") setPlannerOpen(false); }} /><button className="button primary" onClick={generatePlan} disabled={busy || !prompt.trim()}><Sparkles size={14} />{planning ? text("Planning…", "规划中…") : text("Generate plan", "生成计划")}</button><button className="plan-close" onClick={() => setPlannerOpen(false)} aria-label={text("Close AI planner", "关闭 AI 规划器")}><X size={14} /></button></div>
        </section>}

        {addingStatus && <form className="task-quick-create" aria-label={text("New task", "新建任务")} onSubmit={event => { event.preventDefault(); if (addingStatus) void createTask(addingStatus); }}
          onKeyDown={event => { if (event.key === "Escape" && !creating && !event.nativeEvent.isComposing) setAddingStatus(""); }}>
          <fieldset disabled={busy} className="task-create-fields">
            <label>{text("Task title", "任务标题")}<input autoFocus required maxLength={255} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
            <label>{text("Owner", "负责人")}<input maxLength={100} value={draft.owner} onChange={event => setDraft({ ...draft, owner: event.target.value })} /></label>
            <label>{text("Deadline", "截止日期")}<input type="date" value={draft.deadline} onInput={event => setDraft({ ...draft, deadline: event.currentTarget.value })} /></label>
            <label>{text("Priority", "优先级")}<select value={draft.priority} onChange={event => setDraft({ ...draft, priority: event.target.value })}>
              {taskPriorities.map(([value, en, zh]) => <option key={value} value={value}>{text(en, zh)}</option>)}
            </select></label>
            <label>{text("Status", "状态")}<select value={addingStatus} onChange={event => setAddingStatus(event.target.value as Task["status"])}>
              {columns.map(([value, en, zh]) => <option key={value} value={value}>{text(en, zh)}</option>)}
            </select></label>
          </fieldset>
          <div className="task-heading-actions">
            <button className="button small" type="button" disabled={creating} onClick={() => setAddingStatus("")}>{text("Cancel", "取消")}</button>
            <button className="button small accent" type="submit" disabled={busy || !draft.title.trim()}>{creating ? text("Creating…", "创建中…") : text("Create task", "创建任务")}</button>
          </div>
        </form>}

        <div className="task-view-toolbar">
          <div className="task-view-switch" role="group" aria-label={text("Task view", "任务视图")}>
            <button type="button" aria-pressed={view === "board"} onClick={() => setView("board")}><LayoutGrid size={15} />{text("Board", "看板")}</button>
            <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}><List size={16} />{text("List", "列表")}</button>
          </div>
          <button className="button small" type="button" aria-pressed={selecting} disabled={busy} onClick={() => { setSelecting(!selecting); setSelectedIds([]); }}>
            <SquareCheck size={15} />{selecting ? text("Exit batch edit", "退出批量编辑") : text("Batch edit", "批量编辑")}
          </button>
        </div>

        <fieldset className="board-toolbar" aria-label={text("Task filters and sorting", "任务筛选与排序")} disabled={busy}
          onChange={() => setSelectedIds([])}>
          <div className="board-search"><Search size={16} /><input type="search" aria-label={text("Search tasks", "搜索任务")} placeholder={text("Search tasks…", "搜索任务…")} value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          <select aria-label={text("Filter by priority", "按优先级筛选")} value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option value="">{text("All priorities", "所有优先级")}</option>
            {taskPriorities.map(([value, en, zh]) => <option key={value} value={value}>{text(en, zh)}</option>)}
          </select>
          <select aria-label={text("Filter by owner", "按负责人筛选")} value={ownerFilter} onChange={(event) => setOwnerFilter(event.target.value)}>
            <option value="">{text("All owners", "所有负责人")}</option>
            <option value=":unassigned">{text("Unassigned", "未分配")}</option>
            {owners.map((owner) => <option value={owner} key={owner}>{owner}</option>)}
          </select>
          <select aria-label={text("Focus tasks", "聚焦任务")} value={focusFilter} onChange={(event) => setFocusFilter(event.target.value as TaskFocus | "")}>
            <option value="">{text("All tasks", "所有任务")}</option>
            {taskFocusOptions.map(([value, en, zh]) => <option value={value} key={value}>{text(en, zh)}</option>)}
          </select>
          <select aria-label={text("Filter by milestone", "按里程碑筛选")} value={milestoneFilter} onChange={event => setMilestoneFilter(event.target.value)}>
            <option value="">{text("All milestones", "所有里程碑")}</option>
            {milestones.map(milestone => <option key={milestone} value={milestone}>{milestone}</option>)}
          </select>
          <select aria-label={text("Sort tasks", "任务排序")} value={sort} onChange={event => setSort(event.target.value as TaskSort)}>
            <option value="">{text("Recently added", "最近创建")}</option>
            <option value="deadline">{text("Earliest deadline", "截止日期优先")}</option>
            <option value="priority">{text("Highest priority", "高优先级在前")}</option>
            <option value="title">{text("Task title", "按任务标题")}</option>
          </select>
          {hasFilters && <button className="button small board-clear" onClick={clearFilters}><RotateCcw size={11}/>{text("Clear filters", "清除筛选")}</button>}
        </fieldset>
        <p className="board-result-count" role="status">{hasFilters
          ? text(`Showing ${visibleTasks.length} of ${tasks.length} tasks`, `显示 ${visibleTasks.length} / ${tasks.length} 项任务`)
          : text(`${tasks.length} tasks`, `共 ${tasks.length} 项任务`)}</p>

        {selecting && <TaskBulkBar count={selection.length} visibleCount={visibleTasks.length} busy={busy}
          onSelectVisible={() => setSelectedIds(visibleTasks.slice(0, taskBulkLimit).map(task => task.id))}
          onClear={() => setSelectedIds([])} onApply={applyBulkChanges} />}

        {!visibleTasks.length && (hasFilters || view === "list") ? <p className="card task-results-empty">
          {hasFilters ? text("No tasks match these filters.", "没有符合筛选条件的任务。") : text("Create a task to get started.", "新建任务后即可在此查看。")}
        </p> : view === "list" ? <div className="card task-list-wrap" tabIndex={0} role="region" aria-label={text("Task list", "任务列表")}>
          <table className="task-list">
            <caption className="task-sr-only">{text("Workspace tasks", "工作区任务")}</caption>
            <thead><tr>
              {selecting && <th scope="col"><span className="task-sr-only">{text("Selection", "选择")}</span></th>}
              <th scope="col">{text("Task", "任务")}</th>
              <th scope="col">{text("Status", "状态")}</th>
              <th scope="col">{text("Owner", "负责人")}</th>
              <th scope="col">{text("Deadline", "截止日期")}</th>
              <th scope="col">{text("Priority", "优先级")}</th>
              <th scope="col">{text("Milestone", "里程碑")}</th>
            </tr></thead>
            <tbody>{visibleTasks.map(task => {
              const { overdue, unassigned } = taskSignals(task, now);
              return <tr key={task.id} className={selected.has(task.id) ? "task-row-selected" : undefined}>
                {selecting && <td>{taskCheckbox(task)}</td>}
                <th scope="row"><button className="task-title-button" disabled={busy} onClick={() => selecting ? toggleSelected(task.id) : openEditor(task)}>{task.title}</button></th>
                <td><select className={`task-list-status status-${task.status}`} aria-label={text(`Status of ${task.title}`, `「${task.title}」的状态`)}
                  value={task.status} disabled={busy || selecting} onChange={event => void moveTask(task, event.target.value as Task["status"])}>
                  {columns.map(([value, en, zh]) => <option key={value} value={value}>{text(en, zh)}</option>)}
                </select></td>
                <td>{unassigned ? text("Unassigned", "未分配") : task.owner}</td>
                <td className={overdue ? "task-list-overdue" : undefined}>{task.deadline ? formatTaskDate(task.deadline, locale) : "—"}</td>
                <td><span className={`pill priority-${task.priority}`}>{priorityLabel(task.priority)}</span></td>
                <td>{task.milestone || "—"}</td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <div className="board">
          {columns.map(([status, en, zh]) => {
            const displayLabel = text(en, zh);
            const columnTasks = visibleTasks.filter((task) => task.status === status);
            const isTarget = dropStatus === status && draggedId;
            return <section
              className={`column column-${status} ${isTarget ? "drop-target" : ""}`}
              key={status}
              onDragOver={(event) => {
                if (!busy && event.dataTransfer.types.includes(taskDragType)) {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  setDropStatus(status);
                }
              }}
              onDragLeave={(event) => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropStatus(""); }}
              onDrop={(event) => {
                event.preventDefault();
                const taskId = event.dataTransfer.getData(taskDragType);
                const task = tasks.find((item) => item.id === taskId);
                setDropStatus("");
                setDraggedId("");
                if (task) moveTask(task, status);
              }}
            >
              <div className="column-head">
                <div><span className="column-dot" /><h2>{displayLabel}</h2><span className="column-count">{columnTasks.length}</span></div>
                <button className="icon-button" type="button" aria-label={text(`Add task to ${en}`, `在「${zh}」新建任务`)} disabled={busy} onClick={() => openCreator(status)}><Plus size={15} /></button>
              </div>
              <div className="column-stack">
                {columnTasks.map((task) => {
                  const index = statusFlow.indexOf(task.status);
                  const { overdue, unassigned: needsOwner } = taskSignals(task, now);
                  const expanded = expandedId === task.id;
                  return <article
                    className={`task-card task-${task.status} ${draggedId === task.id ? "dragging" : ""} ${movingId === task.id ? "moving" : ""} ${selected.has(task.id) ? "task-card-selected" : ""}`}
                    key={task.id}
                    draggable={!busy && !selecting}
                    onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData(taskDragType, task.id); setDraggedId(task.id); }}
                    onDragEnd={() => { setDraggedId(""); setDropStatus(""); }}
                  >
                    <div className="task-card-top">
                      {selecting ? taskCheckbox(task) : <span className="drag-handle" title={text("Drag to move", "拖拽移动")}><GripVertical size={14} /></span>}
                      <span className={`pill priority-${task.priority}`}>{priorityLabel(task.priority)}</span>
                      {task.evidence === "Generated from Meeting" && <span className="ai-task-mark" title={text("Generated from Meeting", "由会议自动生成")}><Sparkles size={11} />AI</span>}
                    </div>
                    <h3><button className="task-title-button" disabled={busy} onClick={() => selecting ? toggleSelected(task.id) : openEditor(task)}>{task.title}</button></h3>
                    {(task.expected_output || task.description) && <p className="task-outcome">{task.expected_output || task.description}</p>}

                    {task.status !== "done" && (task.status === "blocked" || overdue || needsOwner) && <div className={`task-alert ${task.status === "blocked" || overdue ? "danger" : ""}`}><AlertTriangle size={12} /><span>{task.status === "blocked" ? text("Blocked", "任务受阻") : overdue ? text("Overdue", "已逾期") : text("Needs owner", "缺少负责人")}{needsOwner && task.status === "blocked" ? text(" · assign an owner", " · 请分配负责人") : ""}</span></div>}

                    <div className="task-metadata">
                      <span title={task.owner}><span className="avatar">{needsOwner ? "?" : task.owner.slice(0, 2).toUpperCase()}</span>{needsOwner ? text("Unassigned", "未分配") : task.owner}</span>
                      <span className={overdue ? "overdue" : ""}><CalendarDays size={12} />{task.deadline ? formatTaskDate(task.deadline, locale) : task.milestone}</span>
                    </div>

                    {expanded && <div className="task-details">
                      {task.description && <div><span>{text("Description", "说明")}</span><p>{task.description}</p></div>}
                      <div><span>{text("Expected output", "预期产出")}</span><p>{task.expected_output || text("Not defined", "未定义")}</p></div>
                      {task.dependencies.length > 0 && <div><span>{text("Dependencies", "依赖任务")}</span><p><Network size={11} />{task.dependencies.join(", ")}</p></div>}
                      <div><span>{text("Source", "来源")}</span><p>{task.evidence || text("Human created", "人工创建")}</p></div>
                    </div>}

                    <div className="task-card-actions">
                      <button className="icon-button" aria-label={text(`Move ${task.title} backward`, `将「${task.title}」往前移动`)} title={text("Move backward", "往前移动")} disabled={index === 0 || busy || selecting} onClick={() => moveTask(task, statusFlow[index - 1])}><ChevronLeft size={14} /></button>
                      <button className="task-expand" aria-expanded={expanded} onClick={() => setExpandedId(expanded ? "" : task.id)}>{text("Details", "详情")} <ChevronDown size={13} /></button>
                      <button className="icon-button" aria-label={text(`Edit ${task.title}`, `编辑「${task.title}」`)} title={text("Edit task", "编辑任务")} disabled={busy || selecting} onClick={() => openEditor(task)}><Pencil size={12} /></button>
                      <button className="icon-button" aria-label={text(`Move ${task.title} forward`, `将「${task.title}」往后移动`)} title={text("Move forward", "往后移动")} disabled={index === statusFlow.length - 1 || busy || selecting} onClick={() => moveTask(task, statusFlow[index + 1])}>{index === statusFlow.length - 2 ? <Check size={14} /> : <ChevronRight size={14} />}</button>
                    </div>
                  </article>;
                })}

                {!columnTasks.length && <div className="column-empty"><strong>{hasFilters ? text("No matching tasks", "没有符合筛选的任务") : text("No tasks here", "此栏没有任务")}</strong></div>}
              </div>
            </section>;
          })}
        </div>}
        </>}

        {editingTask && editForm && <div className="task-drawer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingTask) { setEditingTask(null); setEditForm(null); } }}>
          <aside className="task-drawer" role="dialog" aria-modal="true" aria-labelledby="task-editor-title" onKeyDown={event => {
            if (event.key === "Escape" && !savingTask && !event.nativeEvent.isComposing) {
              setEditingTask(null);
              setEditForm(null);
            }
          }}>
            <div className="task-drawer-head"><div><span className="eyebrow">{text("Work details", "工作详情")}</span><h2 id="task-editor-title" className="display">{text("Edit task", "编辑任务")}</h2></div><button className="icon-button" aria-label={text("Close editor", "关闭编辑器")} onClick={() => { setEditingTask(null); setEditForm(null); }} disabled={savingTask}><X size={15}/></button></div>
            <div className="task-editor-form">
              <div className="field"><label htmlFor="task-edit-title">{text("Task title", "任务标题")}</label><input id="task-edit-title" autoFocus value={editForm.title} onChange={(event) => setEditForm({ ...editForm, title: event.target.value })}/></div>
              <div className="field"><label>{text("Description", "说明")}</label><textarea value={editForm.description} onChange={(event) => setEditForm({ ...editForm, description: event.target.value })} placeholder={text("Add context, scope, or acceptance notes…", "补充背景、范围或验收说明…")}/></div>
              <div className="task-editor-grid"><div className="field"><label htmlFor="task-edit-owner">{text("Owner", "负责人")}</label><input id="task-edit-owner" value={editForm.owner} onChange={(event) => setEditForm({ ...editForm, owner: event.target.value })} placeholder={text("Unassigned", "未分配")}/></div><div className="field"><label htmlFor="task-edit-deadline">{text("Deadline", "截止日期")}</label><input id="task-edit-deadline" type="date" value={editForm.deadline} onInput={(event) => setEditForm({ ...editForm, deadline: event.currentTarget.value })}/></div></div>
              <div className="task-editor-grid"><div className="field"><label htmlFor="task-edit-priority">{text("Priority", "优先级")}</label><select id="task-edit-priority" value={editForm.priority} onChange={(event) => setEditForm({ ...editForm, priority: event.target.value })}>{taskPriorities.map(([value, en, zh]) => <option key={value} value={value}>{text(en, zh)}</option>)}</select></div><div className="field"><label htmlFor="task-edit-status">{text("Status", "状态")}</label><select id="task-edit-status" value={editForm.status} onChange={(event) => setEditForm({ ...editForm, status: event.target.value as Task["status"] })}>{columns.map(([value, en, zh]) => <option value={value} key={value}>{text(en, zh)}</option>)}</select></div></div>
              <div className="field"><label>{text("Milestone", "里程碑")}</label><input value={editForm.milestone} onChange={(event) => setEditForm({ ...editForm, milestone: event.target.value })}/></div>
              <div className="field"><label>{text("Expected output", "预期产出")}</label><textarea value={editForm.expected_output} onChange={(event) => setEditForm({ ...editForm, expected_output: event.target.value })} placeholder={text("What proves this task is complete?", "什么结果能证明任务已经完成？")}/></div>
              <div className="field"><label>{text("Dependencies", "依赖任务")}</label><input value={editForm.dependencies} onChange={(event) => setEditForm({ ...editForm, dependencies: event.target.value })} placeholder={text("Comma-separated task titles", "使用逗号分隔任务标题")}/></div>
            </div>
            <div className="task-drawer-actions"><button className="button" onClick={() => { setEditingTask(null); setEditForm(null); }} disabled={savingTask}>{text("Cancel", "取消")}</button><button className="button accent" onClick={saveTask} disabled={savingTask || !editForm.title.trim()}>{savingTask ? text("Saving…", "保存中…") : text("Save changes", "保存修改")}</button></div>
          </aside>
        </div>}

      </div>
    </WorkspaceShell>
  );
}
