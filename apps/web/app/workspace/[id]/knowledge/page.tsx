"use client";

import { ChangeEvent, use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { File, FileText, MessageSquareText, UploadCloud } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { PageTitle } from "@/components/PageTitle";
import { useApp } from "@/components/AppProvider";
import { api } from "@/lib/api";
import type { Document } from "@/lib/types";

export default function KnowledgePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { text, notify } = useApp();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loadStatus, setLoadStatus] = useState<"loading" | "ready" | "failed">("loading");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    api<Document[]>(`/api/workspaces/${id}/documents`, { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      setDocuments(result);
      setLoadStatus("ready");
    }).catch(() => { if (!controller.signal.aborted) setLoadStatus("failed"); });
    return () => controller.abort();
  }, [id]);
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || uploading) return;
    setUploading(true); setMessage(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const document = await api<Document>(`/api/workspaces/${id}/documents`, { method: "POST", body: form });
      setDocuments(current => [document, ...current]);
      const success = text(`${document.name} indexed into ${document.chunk_count} chunks.`, `${document.name} 已索引为 ${document.chunk_count} 个片段。`);
      setMessage({ text: success, failed: false }); notify(success);
    } catch (error) {
      const failure = error instanceof Error ? error.message : text("Upload failed", "上传失败");
      setMessage({ text: failure, failed: true }); notify(failure, "error");
    } finally { setUploading(false); event.target.value = ""; }
  }
  const chunkCount = documents.reduce((sum, item) => sum + item.chunk_count, 0);
  return <WorkspaceShell id={id} title="Knowledge Hub"><div className="page knowledge-page">
    <PageTitle title={text("Knowledge Hub", "知识中心")} description={text("Index project documents and ask questions with source citations.", "导入项目资料，并在问答中查看答案引用的来源。")}
      action={<Link className="button" href={`/workspace/${id}/chat`}><MessageSquareText size={17} aria-hidden="true" />{text("Ask with citations", "带引用问答")}</Link>} />
    <section className={`upload-zone ${uploading ? "is-processing" : ""}`} aria-labelledby="knowledge-upload">
      <UploadCloud size={23} aria-hidden="true" />
      <div><h2 id="knowledge-upload">{text("Add project knowledge", "导入项目资料")}</h2><p>{text("PDF, TXT, or Markdown · up to 10 MB per file", "支持 PDF、TXT 和 Markdown，单个文件最大 10 MB")}</p></div>
      <button className="button primary" type="button" disabled={uploading || loadStatus === "loading"} onClick={() => input.current?.click()}>{uploading ? text("Indexing…", "索引中…") : text("Choose a file", "选择文件")}</button>
      <input ref={input} type="file" accept=".pdf,.txt,.md,.markdown" hidden onChange={upload} />
      {message && <p className={message.failed ? "error upload-message" : "upload-message"} role={message.failed ? "alert" : "status"}>{message.text}</p>}
    </section>
    <div className="knowledge-collection">
      <h2>{text("Indexed documents", "已索引文档")}</h2>
      {loadStatus === "loading" ? <p role="status">{text("Loading documents…", "正在加载文档…")}</p>
        : loadStatus === "failed" ? <p className="error" role="alert">{text("Unable to load the existing documents.", "无法加载已有文档。")}</p>
        : <p>{text(`${chunkCount} retrievable chunks across ${documents.length} sources.`, `${documents.length} 个来源，共 ${chunkCount} 个可检索片段。`)}</p>}
    </div>
    {documents.length ? <div className="doc-grid">{documents.map(document => <article className="doc-card" key={document.id}><FileText size={18} aria-hidden="true" /><h3>{document.name}</h3><p>{document.kind.toUpperCase()} · {document.chunk_count} {text("chunks", "个片段")}</p><div className="meta-row"><span className="pill green">{text("Indexed", "已索引")}</span></div></article>)}</div>
      : loadStatus === "ready" && <div className="card empty"><File size={18} aria-hidden="true" /> {text("No documents yet.", "尚未导入文档。")}</div>}
  </div></WorkspaceShell>;
}
