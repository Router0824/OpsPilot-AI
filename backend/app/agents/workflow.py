"""Operations workflow: Knowledge Agent → Operations Agent → Review Agent."""

import json
import time
from typing import List

from sqlalchemy.orm import Session

from .. import models
from ..context.builder import build_context
from ..schemas import AgentAnswer, MemoryCreate
from ..services.llm import LLMService
from ..services.repository import create_memory


def _demo_answer(query: str, citations: List[dict]) -> AgentAnswer:
    chinese = any("\u3400" <= character <= "\u9fff" for character in query)
    if not citations:
        gap = "未找到相关文档片段。" if chinese else "No relevant document passages were retrieved."
        action = "导入相关资料，或用文件中的关键词重新提问。" if chinese else "Add a relevant source or try a keyword used in the document."
        return AgentAnswer(answer=gap, findings=[], knowledge_gaps=[gap], recommended_actions=[action], groundedness="UNSUPPORTED")

    first, *other = citations[:3]
    source = first["source"]
    excerpt = first["excerpt"]
    answer = f"最相关的文档片段来自 {source}：{excerpt}" if chinese else f"The most relevant passage is from {source}: {excerpt}"
    return AgentAnswer(
        answer=answer,
        findings=[f"{item['source']}: {item['excerpt']}" for item in other],
        knowledge_gaps=[],
        recommended_actions=["查看引用原文以确认上下文。" if chinese else "Check the cited passage in context."],
        groundedness="SUPPORTED",
    )


def run_workspace_agent(db: Session, workspace_id: str, query: str, conversation: List[str] | None = None) -> dict:
    started = time.perf_counter()
    bundle = build_context(db, workspace_id, query, conversation)
    llm = LLMService()
    token_usage = None
    if llm.available:
        system = (
            "You are OpsPilot's Knowledge, Operations, and Review workflow. "
            "Use only supplied workspace context. Respect past decisions, identify missing evidence, and return the exact schema."
        )
        result, token_usage = llm.parse(system, f"Request:\n{query}\n\nWorkspace context:\n{bundle.text}", AgentAnswer)
        memory_content = result.findings[0] if result.findings else None
    else:
        result = _demo_answer(query, bundle.citations)
        memory_content = result.answer if bundle.citations else None

    latency_ms = int((time.perf_counter() - started) * 1000)
    tool_calls = ["get_workspace_status", "search_documents", "search_decisions", "search_memory", "get_tasks"]
    run = models.AgentRun(
        workspace_id=workspace_id,
        agent="Knowledge Agent → Operations Agent → Review Agent",
        workflow="knowledge_qa",
        input_type="question",
        input=query,
        output=result.model_dump_json(),
        latency_ms=latency_ms,
        token_usage=token_usage,
        context_size=bundle.token_estimate,
        tool_calls_json=json.dumps(tool_calls),
        retrieval_json=json.dumps(bundle.citations),
        groundedness=result.groundedness,
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    if memory_content:
        create_memory(
            db,
            workspace_id,
            MemoryCreate(type="episodic", content=memory_content, source=f"agent-run:{run.id}", importance=0.55),
        )
    return {
        "run_id": run.id,
        "result": result.model_dump(),
        "citations": bundle.citations,
        "metrics": {"latency_ms": latency_ms, "token_usage": token_usage, "context_size": bundle.token_estimate, "tool_calls": tool_calls},
    }
