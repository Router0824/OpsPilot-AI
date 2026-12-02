import json

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app import models
from app.api.routes import bulk_update_tasks, update_task
from app.schemas import TaskBulkUpdate, TaskUpdate


def test_task_partial_update_preserves_unspecified_fields(db):
    workspace = models.Workspace(name="Operations", goal="Ship useful work")
    db.add(workspace)
    db.commit()
    task = models.Task(
        workspace_id=workspace.id,
        title="Draft launch plan",
        description="Original description",
        owner="Unassigned",
        priority="medium",
        status="todo",
        milestone="Week 1",
        dependencies_json="[]",
    )
    db.add(task)
    db.commit()

    result = update_task(
        task.id,
        TaskUpdate(owner="Maya", deadline="2026-10-10", priority="high", dependencies=["Confirm scope"]),
        db,
    )

    assert result["title"] == "Draft launch plan"
    assert result["description"] == "Original description"
    assert result["owner"] == "Maya"
    assert result["deadline"] == "2026-10-10"
    assert result["priority"] == "high"
    assert result["dependencies"] == ["Confirm scope"]
    assert json.loads(task.dependencies_json) == ["Confirm scope"]


def test_status_only_update_remains_supported(db):
    workspace = models.Workspace(name="Operations", goal="Ship useful work")
    db.add(workspace)
    db.commit()
    task = models.Task(workspace_id=workspace.id, title="Review launch", status="todo")
    db.add(task)
    db.commit()

    result = update_task(task.id, TaskUpdate(status="in_progress"), db)

    assert result["status"] == "in_progress"


def test_batch_updates_only_selected_tasks_and_preserves_other_fields(db):
    workspace = models.Workspace(name="Operations", goal="Ship useful work")
    db.add(workspace)
    db.flush()
    first = models.Task(workspace_id=workspace.id, title="Review budget", owner="Maya", deadline="2026-12-11")
    second = models.Task(workspace_id=workspace.id, title="Confirm supplier", deadline="2026-12-12")
    untouched = models.Task(workspace_id=workspace.id, title="Prepare launch", deadline="2026-12-13")
    db.add_all([first, second, untouched])
    db.commit()

    result = bulk_update_tasks(workspace.id, TaskBulkUpdate(
        task_ids=[second.id, first.id, second.id],
        changes={"status": "blocked", "deadline": None},
    ), db)

    assert [row["id"] for row in result] == [second.id, first.id]
    assert [row["owner"] for row in result] == ["Unassigned", "Maya"]
    assert all(row["status"] == "blocked" and row["deadline"] is None for row in result)
    assert untouched.status == "todo" and untouched.deadline == "2026-12-13"
    risks = db.scalars(select(models.Risk)).all()
    assert len(risks) == 1 and "Confirm supplier" in risks[0].evidence


def test_batch_with_out_of_workspace_task_applies_no_changes(db):
    workspace = models.Workspace(name="Operations", goal="Ship useful work")
    other = models.Workspace(name="Another team", goal="Ship other work")
    db.add_all([workspace, other])
    db.flush()
    first = models.Task(workspace_id=workspace.id, title="Review budget")
    second = models.Task(workspace_id=other.id, title="Confirm supplier")
    db.add_all([first, second])
    db.commit()

    with pytest.raises(HTTPException) as exc:
        bulk_update_tasks(workspace.id, TaskBulkUpdate(
            task_ids=[first.id, second.id],
            changes={"owner": "Maya"},
        ), db)

    assert exc.value.status_code == 404
    db.refresh(first)
    db.refresh(second)
    assert first.owner == second.owner == "Unassigned"
