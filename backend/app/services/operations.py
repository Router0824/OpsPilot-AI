"""Operations Copilot responses grounded in live workspace state."""

from datetime import date, datetime, timedelta, timezone

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from .. import models
from ..schemas import WeeklyReport
from .llm import LLMService


def weekly_report(db: Session, workspace_id: str) -> tuple[WeeklyReport, int | None]:
    workspace = db.get(models.Workspace, workspace_id)
    tasks = db.scalars(select(models.Task).where(models.Task.workspace_id == workspace_id)).all()
    decisions = db.scalars(select(models.Memory).where(models.Memory.workspace_id == workspace_id, models.Memory.type == "decision").order_by(desc(models.Memory.created_at)).limit(5)).all()
    risks = db.scalars(select(models.Risk).where(models.Risk.workspace_id == workspace_id, models.Risk.status != "resolved").order_by(desc(models.Risk.created_at)).limit(5)).all()
    state = {
        "goal": workspace.goal if workspace else "",
        "tasks": [{"title": task.title, "status": task.status, "owner": task.owner, "deadline": task.deadline} for task in tasks],
        "decisions": [item.content for item in decisions],
        "risks": [item.risk for item in risks],
    }
    llm = LLMService()
    if llm.available:
        return llm.parse("Create an evidence-grounded weekly operations report from the supplied state. Return the exact schema.", str(state), WeeklyReport)
    completed = [task.title for task in tasks if task.status == "done"]
    in_progress = [task.title for task in tasks if task.status == "in_progress"]
    blocked = [task.title for task in tasks if task.status == "blocked"]
    todo = sum(task.status == "todo" for task in tasks)
    priority = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    upcoming = sorted(
        (task for task in tasks if task.status != "done"),
        key=lambda task: (task.status != "blocked", priority.get(task.priority, 4), task.deadline or "9999", task.title),
    )
    report = WeeklyReport(
        headline=f"{len(completed)} completed, {len(in_progress)} in progress, {len(blocked)} blocked, {todo} to do.",
        completed=completed,
        in_progress=in_progress,
        blocked=blocked,
        key_decisions=[item.content for item in decisions],
        risks=[item.risk for item in risks],
        next_week_priorities=[task.title for task in upcoming[:5]],
    )
    return report, None


def operations_query(db: Session, workspace_id: str, query: str) -> dict:
    lowered = query.lower()
    tasks = db.scalars(select(models.Task).where(models.Task.workspace_id == workspace_id)).all()
    if "overdue" in lowered or any(term in query for term in ("逾期", "超期", "过期", "過期")):
        today = date.today().isoformat()
        overdue = [task for task in tasks if task.deadline and task.deadline < today and task.status != "done"]
        return {"kind": "overdue", "title": "Overdue tasks", "items": [{"task": item.title, "owner": item.owner, "deadline": item.deadline, "status": item.status} for item in overdue]}
    if any(term in lowered for term in ("changed", "changes", "变化", "變化", "变动", "變動")):
        decisions_query = select(models.Memory).where(models.Memory.workspace_id == workspace_id, models.Memory.type == "decision")
        risks_query = select(models.Risk).where(models.Risk.workspace_id == workspace_id)
        if "this week" in lowered or "本周" in query or "本週" in query:
            today = datetime.now(timezone.utc).date()
            week_start = datetime.combine(today - timedelta(days=today.weekday()), datetime.min.time())
            decisions_query = decisions_query.where(models.Memory.created_at >= week_start)
            risks_query = risks_query.where(models.Risk.created_at >= week_start)
        decisions = db.scalars(decisions_query.order_by(desc(models.Memory.created_at)).limit(5)).all()
        risks = db.scalars(risks_query.order_by(desc(models.Risk.created_at)).limit(5)).all()
        return {"kind": "changes", "title": "What changed", "items": [{"type": "Decision", "value": item.content} for item in decisions] + [{"type": "Risk", "value": item.risk} for item in risks]}
    report, usage = weekly_report(db, workspace_id)
    return {"kind": "weekly_report", "title": "Weekly operations report", "report": report.model_dump(), "token_usage": usage}

