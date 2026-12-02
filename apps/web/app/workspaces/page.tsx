"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FolderOpen, Plus } from "lucide-react";
import { LocaleToggle, useApp } from "@/components/AppProvider";
import { Logo } from "@/components/Logo";
import { api } from "@/lib/api";
import type { Workspace } from "@/lib/types";

export default function WorkspacesPage() {
  const { text, notify } = useApp();
  const [items, setItems] = useState<Workspace[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", goal: "" });
  const valid = form.name.trim().length >= 2 && form.goal.trim().length >= 5;
  async function create() {
    if (!valid || saving) return;
    setSaving(true);
    try {
      const item = await api<Workspace>("/api/workspaces", { method: "POST", body: JSON.stringify({ name: form.name.trim(), goal: form.goal.trim() }) });
      setItems(current => [item, ...current]); setOpen(false); setForm({ name: "", goal: "" });
      notify(text("Workspace created.", "工作区已创建。"));
    } catch (error) {
      notify(error instanceof Error ? error.message : text("Unable to create workspace.", "无法创建工作区。"), "error");
    } finally { setSaving(false); }
  }
  useEffect(() => {
    const controller = new AbortController();
    api<Workspace[]>("/api/workspaces", { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setItems(result); })
      .catch(() => { if (!controller.signal.aborted) setLoadFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  return <div className="workspaces-page">
    <header className="workspace-page-top"><Link href="/" aria-label="OpsPilot AI"><Logo /></Link><LocaleToggle /></header>
    <main>
      <div className="page-title workspace-directory-title">
        <div><h1 className="display">{text("Your workspaces", "你的工作区")}</h1><p>{text("Choose a project or create a workspace for new work.", "选择一个项目，或为新项目创建工作区。")}</p></div>
        <button className="button primary" aria-expanded={open} aria-controls={open ? "workspace-create-form" : undefined} disabled={saving || loading} onClick={() => setOpen(!open)}><Plus size={16} aria-hidden="true" />{text("New workspace", "添加工作区")}</button>
      </div>
      {open && <form id="workspace-create-form" className="card workspace-create form-reveal" onSubmit={event => { event.preventDefault(); void create(); }}>
        <div className="field"><label htmlFor="workspace-name">{text("Workspace name", "工作区名称")}</label><input id="workspace-name" autoFocus required maxLength={160} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} placeholder={text("Product launch", "产品发布")} /></div>
        <div className="field"><label htmlFor="workspace-goal">{text("Project goal", "项目目标")}</label><textarea id="workspace-goal" required value={form.goal} onChange={event => setForm({ ...form, goal: event.target.value })} placeholder={text("What should the team accomplish?", "团队要完成什么？")} /></div>
        <button className="button accent" disabled={saving || !valid} type="submit">{saving ? text("Creating…", "创建中…") : text("Create workspace", "创建工作区")}</button>
      </form>}
      {loading ? <p className="overview-message" role="status">{text("Loading workspaces…", "加载工作区…")}</p> : <>
        {loadFailed && <div className="overview-message" role="alert">
          <p>{text("Unable to load the workspace list.", "无法加载工作区列表。")}</p>
          <button className="button small" onClick={() => { setLoadFailed(false); setLoading(true); setAttempt(value => value + 1); }}>{text("Retry", "重试")}</button>
        </div>}
        {!loadFailed && items.length === 0 && <p className="overview-message">{text("You have no workspaces yet.", "还没有工作区。")}</p>}
        <div className="workspace-directory">
          {items.map(item => <Link className="workspace-card" href={`/workspace/${item.id}`} key={item.id}>
            <span className="workspace-card-icon"><FolderOpen size={20} aria-hidden="true" /></span>
            <div><h2>{item.name}</h2><p>{item.goal}</p></div>
          </Link>)}
        </div>
      </>}
    </main>
  </div>;
}
