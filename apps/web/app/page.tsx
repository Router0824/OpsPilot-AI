"use client";

import Link from "next/link";
import { CheckCircle2, ClipboardList, FileText, Gavel, Github, Presentation } from "lucide-react";
import { LocaleToggle, useApp } from "@/components/AppProvider";
import { Logo } from "@/components/Logo";
import { demoWorkspaceId } from "@/lib/api";

const repository = "https://github.com/Router0824/OpsPilot-AI";
const demo = `/workspace/${demoWorkspaceId}`;

export default function Landing() {
  const { text } = useApp();
  const capabilities = [
    [Presentation, text("Meeting intelligence", "会议智能"), text("Review decisions and action items together before saving them.", "在写入工作区前，一起核对会议决策和行动项。")],
    [FileText, text("Knowledge with sources", "带引用的知识问答"), text("Ask questions about indexed documents and check the source for each result.", "查询已索引的项目资料，并查看答案引用的原文。")],
    [ClipboardList, text("Task execution", "任务执行"), text("Track owners and deadlines in a board or list, and update multiple tasks together.", "用看板和列表跟进负责人和截止日期，也能批量更新。")],
    [Gavel, text("Decisions and risks", "决策与风险"), text("Keep the reasoning behind decisions and review risks before they enter the tracker.", "保留决策依据，审核风险后再登记和跟进。")],
  ] as const;
  const preview = [
    [Presentation, text("Capture the discussion", "整理会议纪要"), text("Extract decisions and follow-up items.", "提取决定与后续事项。"), `${demo}/meetings`],
    [CheckCircle2, text("Review key decisions", "查看关键决策"), text("See what the team agreed to and why.", "查看团队达成的决定和依据。"), `${demo}/decisions`],
    [ClipboardList, text("Follow through on tasks", "跟进任务进展"), text("See who owns the next step and what is due.", "查看谁负责下一步，以及何时交付。"), `${demo}/tasks`],
  ] as const;

  return (
    <>
      <header className="landing-header">
        <nav className="top-nav" aria-label={text("Main navigation", "主导航")}>
          <Link href="/" aria-label="OpsPilot AI"><Logo /></Link>
          <div className="nav-links">
            <a className="landing-nav-link" href="#capabilities">{text("Features", "核心功能")}</a>
            <a className="landing-nav-link" href={repository}>{text("GitHub", "GitHub")}</a>
            <LocaleToggle />
            <Link className="button small primary" href="/workspaces">{text("Workspaces", "工作区")}</Link>
          </div>
        </nav>
      </header>
      <main>
        <div className="landing-hero">
          <section className="hero">
            <div className="hero-main">
              <p className="eyebrow">{text("Team operations workspace", "团队运营工作区")}</p>
              <h1 className="display">{text("Turn team decisions into", "把团队的决定变成")} <span>{text("shared action.", "下一步行动。")}</span></h1>
              <p className="hero-copy">{text("Review meeting outcomes, assign follow-up work, and track decisions and risks in one workspace.", "在一个工作区审核会议结果、分配任务，跟进决策和风险。")}</p>
              <div className="hero-actions">
                <Link className="button primary" href={demo}>{text("Explore the demo", "体验演示")}</Link>
                <Link className="button" href="/workspaces">{text("Open workspaces", "打开工作区")}</Link>
              </div>
              <p className="hero-note">{text("Sample data included. No API key needed for the demo.", "演示包含示例数据，无需 API Key。")}</p>
            </div>
            <section className="landing-preview" aria-labelledby="landing-preview-title">
              <div className="landing-preview-title">
                <span>{text("Example workflow", "流程示例")}</span>
                <h2 id="landing-preview-title">{text("After the kickoff meeting", "项目启动会之后")}</h2>
              </div>
              <ul>
                {preview.map(([Icon, label, detail, href]) => <li key={href}>
                  <Link href={href} className="landing-preview-step">
                    <span className="landing-preview-icon"><Icon size={19} aria-hidden="true" /></span>
                    <span><strong>{label}</strong><small>{detail}</small></span>
                  </Link>
                </li>)}
              </ul>
            </section>
          </section>
        </div>
        <section className="capabilities" id="capabilities" aria-labelledby="capability-title">
          <div className="section-heading">
            <h2 className="display" id="capability-title">{text("The tools behind each follow-up", "跟进项目所需的工具")}</h2>
          </div>
          <div className="cap-grid">{capabilities.map(([Icon, name, copy]) => <article className="cap-card" key={name}>
            <div className="cap-icon"><Icon size={20} aria-hidden="true" /></div><h3>{name}</h3><p>{copy}</p>
          </article>)}</div>
        </section>
      </main>
      <footer className="footer">
        <Link href="/" aria-label="OpsPilot AI"><Logo /></Link>
        <a href={repository}><Github size={16} aria-hidden="true" />{text("Source code on GitHub", "在 GitHub 查看源码")}</a>
      </footer>
    </>
  );
}
