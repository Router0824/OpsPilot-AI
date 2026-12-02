"use client";

import { useState } from "react";
import { taskPriorities, taskStatuses, type TaskBulkChanges } from "@/lib/task-board";
import { useApp } from "./AppProvider";

export const taskBulkLimit = 100;
type BulkField = NonNullable<keyof TaskBulkChanges>;

export function TaskBulkBar({ count, visibleCount, busy, onSelectVisible, onClear, onApply }: {
  count: number;
  visibleCount: number;
  busy: boolean;
  onSelectVisible: () => void;
  onClear: () => void;
  onApply: (changes: TaskBulkChanges) => Promise<void>;
}) {
  const { text } = useApp();
  const [field, setField] = useState<BulkField>("status");
  const [value, setValue] = useState("");
  const [clearDeadline, setClearDeadline] = useState(false);
  const target = value.trim();

  function apply() {
    if (field === "status") {
      const status = taskStatuses.find(([key]) => key === target)?.[0];
      if (status) void onApply({ status });
    } else if (field === "priority") {
      const priority = taskPriorities.find(([key]) => key === target)?.[0];
      if (priority) void onApply({ priority });
    } else if (field === "owner") {
      void onApply({ owner: target });
    } else {
      void onApply({ deadline: clearDeadline ? null : target });
    }
  }

  return <form className="task-bulk-bar" aria-label={text("Batch edit tasks", "批量编辑任务")} onSubmit={event => { event.preventDefault(); apply(); }}>
    <div className="task-bulk-selection">
      <strong aria-live="polite">{text(`${count} selected`, `已选 ${count} 项`)}</strong>
      <button className="button small" type="button" disabled={busy || count === Math.min(visibleCount, taskBulkLimit)} onClick={onSelectVisible}>
        {visibleCount > taskBulkLimit ? text("Select first 100", "选择前 100 项") : text("Select all visible", "选择当前结果")}
      </button>
      <button className="button small ghost" type="button" disabled={busy || count === 0} onClick={onClear}>{text("Clear selection", "取消选择")}</button>
    </div>
    <fieldset disabled={busy || count === 0} className="task-bulk-fields">
      <select aria-label={text("Field to update", "要修改的字段")} value={field} onChange={event => { setField(event.target.value as BulkField); setValue(""); setClearDeadline(false); }}>
        <option value="status">{text("Change status", "修改状态")}</option>
        <option value="owner">{text("Assign owner", "分配负责人")}</option>
        <option value="priority">{text("Change priority", "修改优先级")}</option>
        <option value="deadline">{text("Change deadline", "修改截止日期")}</option>
      </select>
      {field === "status" && <select aria-label={text("New status", "新状态")} value={value} onChange={event => setValue(event.target.value)}>
        <option value="">{text("Choose status", "选择状态")}</option>
        {taskStatuses.map(([key, en, zh]) => <option key={key} value={key}>{text(en, zh)}</option>)}
      </select>}
      {field === "priority" && <select aria-label={text("New priority", "新优先级")} value={value} onChange={event => setValue(event.target.value)}>
        <option value="">{text("Choose priority", "选择优先级")}</option>
        {taskPriorities.map(([key, en, zh]) => <option key={key} value={key}>{text(en, zh)}</option>)}
      </select>}
      {field === "owner" && <input aria-label={text("New owner", "新负责人")} placeholder={text("Owner name", "输入负责人姓名")} maxLength={100} value={value} onChange={event => setValue(event.target.value)} />}
      {field === "deadline" && <>
        <input aria-label={text("New deadline", "新截止日期")} type="date" disabled={clearDeadline} value={value} onInput={event => setValue(event.currentTarget.value)} />
        <label><input type="checkbox" checked={clearDeadline} onChange={event => setClearDeadline(event.target.checked)} />{text("Clear deadline", "清空截止日期")}</label>
      </>}
      <button className="button small accent" type="submit" disabled={!target && !clearDeadline}>{busy ? text("Applying…", "更新中…") : text("Apply changes", "应用修改")}</button>
    </fieldset>
  </form>;
}
