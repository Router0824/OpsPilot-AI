"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, ClipboardList, Clock3, FileText, Presentation, ShieldAlert, Workflow } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { PageTitle } from "@/components/PageTitle";
import { useApp } from "@/components/AppProvider";
import { api } from "@/lib/api";
import { formatTaskDate, matchesTaskFocus, sortAttentionTasks, taskSignals } from "@/lib/task-focus";
import type { Dashboard } from "@/lib/types";

export default function DashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { locale, text } = useApp();
  const [data, setData] = useState<Dashboard | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<Dashboard>(`/api/workspaces/${id}/dashboard`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [id, attempt]);

  const workspace = `/workspace/${id}`;
  const board = `${workspace}/tasks`;
  const now = new Date();
  const tasks = data?.tasks ?? [];
  const attention = sortAttentionTasks(tasks, now);
  const summary = [
    { label: text("Open tasks", "未完成任务"), count: tasks.filter(task => matchesTaskFocus(task, "open", now)).length, href: `${board}?focus=open`, icon: ClipboardList, tone: "normal" },
    { label: text("Overdue", "已逾期"), count: tasks.filter(task => matchesTaskFocus(task, "overdue", now)).length, href: `${board}?focus=overdue`, icon: Clock3, tone: "urgent" },
    { label: text("Due in 7 days", "近 7 天到期"), count: tasks.filter(task => matchesTaskFocus(task, "due-soon", now)).length, href: `${board}?focus=due-soon`, icon: CalendarDays, tone: "upcoming" },
    { label: text("Open risks", "未解决风险"), count: data?.counts.open_risks ?? 0, href: `${workspace}/risks`, icon: ShieldAlert, tone: "upcoming" },
  ];
  const actions = [
    { label: text("Process meeting notes", "整理会议纪要"), detail: text("Extract decisions and follow-up tasks", "提取会议决策和后续任务"), href: `${workspace}/meetings`, icon: Presentation },
    { label: text("Prepare a weekly report", "整理项目周报"), detail: text("Summarize progress, blockers, and next steps", "汇总进展、阻塞与下一步"), href: `${workspace}/automation#weekly-report`, icon: Workflow },
    { label: text("Open the knowledge hub", "查看项目资料"), detail: text("Find or upload project documents", "查看或上传项目文档"), href: `${workspace}/knowledge`, icon: FileText },
  ];

  return (
    <WorkspaceShell id={id} title="Overview">
      <div className="page overview-page">
        <PageTitle
          eyebrow={text("Workspace overview", "工作区总览")}
          title={data?.workspace.name ?? text("Project overview", "项目总览")}
          description={data?.workspace.goal ?? ""}
          action={data && <Link className="button primary" href={board}><ClipboardList size={16} />{text("Open task board", "打开任务看板")}</Link>}
        />

        {failed ? (
          <div className="overview-message" role="alert">
            <p>{text("The workspace could not be loaded.", "加载工作区失败。")}</p>
            <button className="button" onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>{text("Retry", "重试")}</button>
          </div>
        ) : !data ? (
          <p className="overview-message" role="status">{text("Loading project overview…", "正在加载项目总览…")}</p>
        ) : <>
          <div className="overview-summary">
            {summary.map(({ label, count, href, icon: Icon, tone }) => (
              <Link className={`overview-stat ${count > 0 ? tone : ""}`} key={label} href={href}>
                <span><Icon size={17} aria-hidden="true" />{label}</span>
                <strong>{count}</strong>
              </Link>
            ))}
          </div>

          <div className="overview-grid">
            <section className="card overview-panel" aria-labelledby="attention-heading">
              <div className="overview-panel-head">
                <div><h2 id="attention-heading">{text("Needs attention", "需要关注")}</h2><p>{text("Overdue work, blockers, and tasks without an owner", "集中处理逾期、受阻和缺少负责人的任务")}</p></div>
                <Link href={`${board}?focus=attention`}>{text("View all", "查看全部")} ({attention.length})</Link>
              </div>
              {attention.length > 0 ? <ul className="overview-list">
                {attention.slice(0, 6).map(task => {
                  const { overdue, blocked, unassigned } = taskSignals(task, now);
                  return <li key={task.id}>
                    <Link className="overview-task" href={`${board}?task=${encodeURIComponent(task.id)}`}>
                      <div className="overview-task-title"><strong>{task.title}</strong>
                        <span>{unassigned ? text("Unassigned", "未分配") : task.owner}{task.deadline && ` · ${formatTaskDate(task.deadline, locale)}`}</span>
                      </div>
                      <div className="overview-tags">
                        {overdue && <span className="pill red">{text("Overdue", "已逾期")}</span>}
                        {blocked && <span className="pill red">{text("Blocked", "受阻")}</span>}
                        {unassigned && <span className="pill amber">{text("Needs an owner", "缺少负责人")}</span>}
                      </div>
                    </Link>
                  </li>;
                })}
              </ul> : <p className="overview-message">{text("No tasks need attention right now.", "当前没有需要关注的任务。")}</p>}
            </section>

            <section className="card overview-panel" aria-labelledby="shortcuts-heading">
              <div className="overview-panel-head"><h2 id="shortcuts-heading">{text("Common actions", "常用操作")}</h2></div>
              <ul className="overview-list">
                {actions.map(({ label, detail, href, icon: Icon }) => (
                  <li key={href}><Link className="overview-action" href={href}>
                    <span className="overview-action-icon"><Icon size={17} aria-hidden="true" /></span>
                    <span><strong>{label}</strong><small>{detail}</small></span>
                  </Link></li>
                ))}
              </ul>
            </section>

            <section className="card overview-panel overview-decisions" aria-labelledby="decisions-heading">
              <div className="overview-panel-head">
                <h2 id="decisions-heading">{text("Recent decisions", "近期决策")}</h2>
                <Link href={`${workspace}/decisions`}>{text("Decision log", "查看决策记录")}</Link>
              </div>
              {data.decisions.length > 0 ? <ul className="overview-list">
                {data.decisions.slice(0, 3).map(item => <li className="overview-decision" key={item.id}><strong>{item.content}</strong>{(item.reason || item.source) && <p>{item.reason || item.source}</p>}</li>)}
              </ul> : <p className="overview-message">{text("No decisions have been recorded yet.", "还没有记录决策。")}</p>}
            </section>
          </div>
        </>}
      </div>
    </WorkspaceShell>
  );
}
