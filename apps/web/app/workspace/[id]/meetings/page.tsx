"use client";

import { use, useRef, useState } from "react";
import Link from "next/link";
import { Check, ClipboardList, FileText, Gavel, ShieldAlert, Sparkles } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { PageTitle } from "@/components/PageTitle";
import { useApp } from "@/components/AppProvider";
import { api } from "@/lib/api";
import type { MeetingAnalysis } from "@/lib/types";

const sample = "We decided to run a small customer onboarding pilot because the team needs feedback before launch. Alice will prepare the onboarding checklist. Bob will confirm the pilot accounts. The main risk is delayed access to test accounts.";
type Review = { runId: string; analysis: MeetingAnalysis; saved: boolean };

export default function MeetingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <WorkspaceShell id={id} title="Meeting Intelligence"><MeetingReview key={id} id={id} /></WorkspaceShell>;
}

function MeetingReview({ id }: { id: string }) {
  const { text, notify } = useApp();
  const [notes, setNotes] = useState("");
  const notesField = useRef<HTMLTextAreaElement>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState<"analyze" | "save" | "reject" | null>(null);
  const [error, setError] = useState("");
  const pending = Boolean(review && !review.saved);
  const editableNotes = !busy && !pending;
  const analysis = review?.analysis;
  const valid = Boolean(analysis && analysis.decisions.every(item => item.decision.trim()) && analysis.action_items.every(item => item.task.trim()));

  function updateAnalysis(update: (current: MeetingAnalysis) => MeetingAnalysis) {
    setReview(current => current ? { ...current, analysis: update(current.analysis) } : null);
  }

  async function analyze() {
    if (!editableNotes || notes.trim().length < 10) return;
    setBusy("analyze");
    setError("");
    try {
      const result = await api<{ run_id: string; analysis: MeetingAnalysis }>(`/api/workspaces/${id}/meetings/analyze`, {
        method: "POST", body: JSON.stringify({ notes: notes.trim() }),
      });
      setReview({ runId: result.run_id, analysis: result.analysis, saved: false });
      notify(text("Meeting analysis is ready for review.", "会议分析已完成，请审核结果。"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : text("Meeting analysis failed.", "会议分析失败。"));
    } finally { setBusy(null); }
  }

  async function save() {
    if (!review || !analysis || review.saved || !valid || busy) return;
    setBusy("save");
    setError("");
    const confirmed = {
      ...analysis,
      decisions: analysis.decisions.map(item => ({ ...item, decision: item.decision.trim() })),
      action_items: analysis.action_items.map(item => ({ ...item, task: item.task.trim(), owner: item.owner.trim() || "Unassigned" })),
    };
    try {
      await api(`/api/workspaces/${id}/meetings/save`, {
        method: "POST", body: JSON.stringify({ analysis: confirmed, run_id: review.runId }),
      });
      setReview({ ...review, analysis: confirmed, saved: true });
      notify(text("Meeting outcomes saved to the workspace.", "会议结果已保存至工作区。"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : text("Unable to save meeting outcomes.", "无法保存会议结果。"));
    } finally { setBusy(null); }
  }

  async function reject() {
    if (!review || review.saved || busy) return;
    setBusy("reject");
    setError("");
    try {
      await api(`/api/agent-runs/${review.runId}/review`, { method: "POST", body: JSON.stringify({ value: "rejected" }) });
      setReview(null);
      notify(text("Meeting proposal rejected.", "会议结果已拒绝。"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : text("Unable to reject the proposal.", "无法拒绝会议结果。"));
    } finally { setBusy(null); }
  }

  return <div className="page meeting-page">
    <PageTitle title={text("Meeting Intelligence", "会议智能")}
      description={text("Turn meeting notes into decisions, tasks, and risks that your team can review and save.", "从会议纪要提取决策、任务和风险，核对后保存到工作区。")} />
    {error && <p className="error meeting-error" role="alert">{error}</p>}

    <div className="meeting-layout">
      <form className="card meeting-panel" onSubmit={event => { event.preventDefault(); void analyze(); }}>
        <div className="meeting-panel-head">
          <h2><label htmlFor="meeting-notes">{text("Meeting notes", "会议纪要")}</label></h2>
          <button type="button" className="button small" disabled={!editableNotes} onClick={() => { setNotes(text(sample, "我们决定先开展小范围客户试点，因为需要在全面上线前收集反馈。林晓负责准备入门清单。陈宇负责确认试点账号。主要风险是测试账号开通延迟。")); notesField.current?.focus(); }}>{text("Use sample", "使用示例")}</button>
        </div>
        <div className="meeting-notes-body">
          <textarea id="meeting-notes" ref={notesField} value={notes} readOnly={!editableNotes}
            placeholder={text("Paste your meeting notes here…", "在这里粘贴会议纪要…")}
            onChange={event => setNotes(event.target.value)} />
          <div className="meeting-actions">
            <button className="button primary" type="submit" disabled={!editableNotes || notes.trim().length < 10}><Sparkles size={16} aria-hidden="true" />{busy === "analyze" ? text("Analyzing…", "分析中…") : text("Analyze meeting", "分析会议")}</button>
            {pending && <p>{text("Save or reject the current proposal to analyze again.", "保存或拒绝当前结果后，可以重新分析。")}</p>}
          </div>
        </div>
      </form>

      <section className="card meeting-panel" aria-labelledby="meeting-review-title">
        <div className="meeting-panel-head">
          <h2 id="meeting-review-title">{text("Review results", "审核结果")}</h2>
          {review && <span className={`pill ${review.saved ? "green" : "amber"}`}>{review.saved ? text("Saved", "已保存") : text("Pending review", "待审核")}</span>}
        </div>
        {!analysis ? <div className="meeting-empty" role="status">
          <span><FileText size={22} aria-hidden="true" /></span>
          <strong>{busy === "analyze" ? text("Analyzing your notes…", "正在分析纪要…") : text("Ready when you are", "等待会议分析")}</strong>
          <p>{text("Decisions, action items, and risks will appear here after analysis.", "分析后，可在这里核对决策、行动项和风险。")}</p>
        </div> : <div className="meeting-review-body">
          <p className="meeting-summary">{analysis.summary}</p>
          <fieldset className="meeting-fields" disabled={Boolean(busy || review?.saved)}>
            <section className="meeting-group">
              <h3><Gavel size={16} aria-hidden="true" />{text("Decisions", "决策")} <span>{analysis.decisions.length}</span></h3>
              {analysis.decisions.length === 0 && <p>{text("No decisions extracted.", "未提取到决策。")}</p>}
              {analysis.decisions.map((item, index) => <div className="meeting-entry" key={index}>
                <textarea rows={2} aria-label={text(`Decision ${index + 1}`, `决策 ${index + 1}`)} value={item.decision}
                  onChange={event => { const decision = event.target.value; updateAnalysis(current => ({ ...current, decisions: current.decisions.map((value, i) => i === index ? { ...value, decision } : value) })); }} />
                {item.reason && <p>{item.reason}</p>}
              </div>)}
            </section>

            <section className="meeting-group">
              <h3><ClipboardList size={16} aria-hidden="true" />{text("Action items", "行动项")} <span>{analysis.action_items.length}</span></h3>
              {analysis.action_items.length === 0 && <p>{text("No action items extracted.", "未提取到行动项。")}</p>}
              {analysis.action_items.map((item, index) => {
                const updateItem = (fields: Partial<typeof item>) => updateAnalysis(current => ({
                  ...current, action_items: current.action_items.map((value, i) => i === index ? { ...value, ...fields } : value),
                }));
                return <div className="meeting-entry" key={index}>
                  <input aria-label={text(`Action item ${index + 1}`, `行动项 ${index + 1}`)} maxLength={255} value={item.task} onChange={event => updateItem({ task: event.target.value })} />
                  <div className="meeting-entry-fields">
                    <label>{text("Owner", "负责人")}<input aria-label={text(`Owner for action ${index + 1}`, `行动项 ${index + 1} 的负责人`)} maxLength={100} placeholder={text("Unassigned", "未分配")} value={item.owner === "Unassigned" ? "" : item.owner} onChange={event => updateItem({ owner: event.target.value })} /></label>
                    <label>{text("Deadline", "截止日期")}<input aria-label={text(`Deadline for action ${index + 1}`, `行动项 ${index + 1} 的截止日期`)} type="date" value={item.deadline ?? ""} onInput={event => updateItem({ deadline: event.currentTarget.value || undefined })} /></label>
                  </div>
                </div>;
              })}
            </section>
          </fieldset>

          <section className="meeting-group">
            <h3><ShieldAlert size={16} aria-hidden="true" />{text("Risks", "风险")} <span>{analysis.risks.length}</span></h3>
            {analysis.risks.map((item, index) => <div className="meeting-entry" key={index}><strong>{item.risk}</strong><p>{item.suggested_action}</p></div>)}
            {analysis.risks.length === 0 && <p>{text("No risks extracted.", "未提取到风险。")}</p>}
          </section>
          {analysis.follow_up_questions.length > 0 && <details className="meeting-questions">
            <summary>{text("Follow-up questions", "后续待确认问题")} ({analysis.follow_up_questions.length})</summary>
            <ul>{analysis.follow_up_questions.map((item, index) => <li key={index}>{item}</li>)}</ul>
          </details>}
        </div>}
        {review && <div className="meeting-review-footer">
          {review.saved ? <>
            <span className="meeting-saved" role="status"><Check size={17} aria-hidden="true" />{text("Saved to workspace", "已保存至工作区")}</span>
            <Link className="button small" href={`/workspace/${id}/tasks`}>{text("Open task board", "打开任务看板")}</Link>
            <Link className="button small" href={`/workspace/${id}/decisions`}>{text("View decisions", "查看决策")}</Link>
          </> : <>
            <button className="button accent" type="button" onClick={() => void save()} disabled={Boolean(busy || !valid)}>{busy === "save" ? text("Saving…", "保存中…") : text("Approve & save", "确认并保存")}</button>
            <button className="button" type="button" onClick={() => void reject()} disabled={Boolean(busy)}>{busy === "reject" ? text("Rejecting…", "拒绝中…") : text("Reject", "拒绝")}</button>
          </>}
        </div>}
      </section>
    </div>
  </div>;
}
