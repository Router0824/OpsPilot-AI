"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { PageTitle } from "@/components/PageTitle";
import { useApp } from "@/components/AppProvider";
import { api } from "@/lib/api";

type Analytics = { impact: Record<string, number>; operations: { workflow_runs: number; successful_runs: number; pending_reviews: number; average_latency_ms: number | null; human_approval_rate: number | null }; assumptions: { meeting_minutes_saved: number; label: string } };

export default function AnalyticsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { text } = useApp();
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Analytics>(`/api/workspaces/${id}/analytics`).then(setData).catch(error => setError(error instanceof Error ? error.message : text("Unable to load analytics.", "无法加载分析数据。"))); }, [id, text]);
  const labels: Record<string, string> = {
    meetings_processed: text("Meetings analyzed", "已分析会议"), tasks_auto_generated: text("Tasks from meetings", "会议生成的任务"), decisions_captured: text("Decisions recorded", "已记录决策"), documents_indexed: text("Indexed documents", "已索引文档"), estimated_minutes_saved: text("Estimated minutes saved", "预估节省分钟数"),
    workflow_runs: text("Workflow runs", "工作流运行次数"), successful_runs: text("Successful runs", "成功运行"), pending_reviews: text("Pending reviews", "待审核"), average_latency_ms: text("Average latency", "平均延迟"), human_approval_rate: text("Human approval rate", "人工批准率"),
  };
  return <WorkspaceShell id={id} title="Operations Analytics"><div className="page">
    <PageTitle title={text("Operations Analytics", "运营分析")} description={text("Track workflow volume, approvals, and performance.", "查看工作流运行量、审核情况和性能。")}
      action={<Link className="button" href={`/workspace/${id}/evaluation`}>{text("View run diagnostics", "查看运行诊断")}</Link>} />
    {error ? <div className="error">{error}</div> : !data ? <div className="loading">{text("Loading operations metrics…", "正在加载运营指标…")}</div> : <><div className="stats-grid">{Object.entries(data.impact).map(([key, value]) => <div className="stat-card interactive-card" key={key}><div className="stat-label">{labels[key] || key.replaceAll("_", " ")}</div><div className="stat-value">{value}</div></div>)}</div><div className="content-grid"><div className="card"><div className="card-header"><h2>{text("Workflow health", "工作流健康状态")}</h2><BarChart3 size={14}/></div><div className="card-body">{Object.entries(data.operations).map(([key, value]) => <div className="list-row" key={key}><h3>{labels[key] || key.replaceAll("_", " ")}</h3><p>{value ?? text("Not available", "尚无数据")}{key === "human_approval_rate" && value !== null ? "%" : key === "average_latency_ms" && value !== null ? " ms" : ""}</p></div>)}</div></div><div className="card"><div className="card-header"><h2>{text("Estimation policy", "估算政策")}</h2><span>{text("transparent", "透明标示")}</span></div><div className="card-body"><div className="stat-value">{data.assumptions.meeting_minutes_saved} {text("min", "分钟")}</div><p className="muted">{text("Estimated time saved per approved Meeting Intelligence workflow.", "每次批准「会议智能」工作流后的预估节省时间。")}</p><div className="demo-badge">{data.assumptions.label}</div></div></div></div></>}
  </div></WorkspaceShell>;
}
