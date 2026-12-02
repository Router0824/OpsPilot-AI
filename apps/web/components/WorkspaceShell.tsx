"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Activity, BarChart3, Bot, ChevronsUpDown, ClipboardList, FileText, Gavel, LayoutDashboard, Menu, Presentation, ShieldAlert, Workflow } from "lucide-react";
import { api } from "@/lib/api";
import type { Workspace } from "@/lib/types";
import { LocaleToggle, useApp } from "./AppProvider";
import { Logo } from "./Logo";

const navGroups = [
  ["Project work", "项目执行", [
    ["", "Overview", "总览", LayoutDashboard],
    ["tasks", "Task Board", "任务看板", ClipboardList],
    ["risks", "Risk Tracker", "风险跟踪", ShieldAlert],
  ]],
  ["Team knowledge", "团队知识", [
    ["meetings", "Meetings", "会议智能", Presentation],
    ["knowledge", "Knowledge Hub", "知识中心", FileText],
    ["decisions", "Decisions", "决策记忆", Gavel],
  ]],
  ["Operations", "运营与分析", [
    ["copilot", "Operations Copilot", "运营助理", Bot],
    ["automation", "Automation", "工作流自动化", Workflow],
    ["activity", "AI Activity", "AI 活动记录", Activity],
    ["analytics", "Operations Analytics", "运营分析", BarChart3],
  ]],
] as const;

const titleZh: Record<string, string> = { Overview: "总览", "Meeting Intelligence": "会议智能", "Knowledge Hub": "知识中心", "Operations Copilot": "运营助理", "Task Board": "任务看板", "Decision Memory": "决策记忆", "Risk Tracker": "风险跟踪", Automation: "工作流自动化", "AI Activity": "AI 活动记录", "Operations Analytics": "运营分析", Evaluation: "评估与可观测性", Memory: "项目记忆", Chat: "知识问答" };

function WorkspaceNav({ id, pathname }: { id: string; pathname: string }) {
  const { text } = useApp();
  return <nav className="side-nav" aria-label={text("Workspace navigation", "工作区导航")}>
    {navGroups.map(([name, nameZh, links]) => <div key={name}>
      <p className="side-label">{text(name, nameZh)}</p>
      {links.map(([slug, label, zhLabel, Icon]) => {
        const href = `/workspace/${id}${slug ? `/${slug}` : ""}`;
        const active = pathname === href;
        return <Link key={slug} href={href} aria-current={active ? "page" : undefined}
          className={`side-link ${active ? "active" : ""}`}
          onClick={event => event.currentTarget.closest("details")?.removeAttribute("open")}>
          <Icon size={16} aria-hidden="true" />{text(label, zhLabel)}
        </Link>;
      })}
    </div>)}
  </nav>;
}

export function WorkspaceShell({ id, children, title }: { id: string; children: React.ReactNode; title: string }) {
  const pathname = usePathname();
  const { locale, text } = useApp();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    api<Workspace>(`/api/workspaces/${id}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setWorkspace(result); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [id]);
  const workspaceName = workspace?.id === id ? workspace.name : "";
  const currentTitle = locale === "zh" ? titleZh[title] || title : title;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="sidebar-brand" href="/" aria-label="OpsPilot AI"><Logo /></Link>
        <Link href="/workspaces" className="workspace-switcher">
          <span><small>{text("Switch workspace", "切换工作区")}</small><strong title={workspaceName}>{workspaceName || text("All workspaces", "所有工作区")}</strong></span>
          <ChevronsUpDown size={15} aria-hidden="true" />
        </Link>
        <WorkspaceNav id={id} pathname={pathname} />
      </aside>
      <main className="main">
        <header className="app-header">
          <div className="header-location">
            <details className="mobile-workspace-nav" onKeyDown={event => {
              if (event.key === "Escape" && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}>
              <summary aria-label={text("Workspace menu", "工作区菜单")}><Menu size={19} aria-hidden="true" /></summary>
              <div className="mobile-workspace-panel">
                <Link className="mobile-brand" href="/" aria-label="OpsPilot AI"><Logo /></Link>
                <WorkspaceNav id={id} pathname={pathname} />
              </div>
            </details>
            <div className="breadcrumbs"><span title={workspaceName}>{workspaceName || text("Workspace", "工作区")}</span><span className="breadcrumb-divider" aria-hidden="true">/</span><strong>{currentTitle}</strong></div>
          </div>
          <div className="header-actions"><LocaleToggle compact /><Link className="button small" href="/workspaces">{text("All workspaces", "所有工作区")}</Link></div>
        </header>
        {children}
      </main>
    </div>
  );
}
