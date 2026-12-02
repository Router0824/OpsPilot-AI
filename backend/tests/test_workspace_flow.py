import json
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app


@pytest.fixture()
def workspace_client(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'workspace.db'}")
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def get_test_db():
        with sessions() as db:
            yield db

    monkeypatch.setitem(app.dependency_overrides, get_db, get_test_db)
    client = TestClient(app)
    try:
        yield client
    finally:
        client.close()
        engine.dispose()


def test_workspace_flow_from_document_and_meeting_to_weekly_report(workspace_client):
    client = workspace_client

    def request(method, path, expected=200, **kwargs):
        response = client.request(method, path, **kwargs)
        assert response.status_code == expected, response.text
        return response.json()

    workspace = request("POST", "/api/workspaces", 201, json={
        "name": "Pilot onboarding",
        "goal": "Prepare and run a small customer onboarding pilot.",
    })
    scope = f"/api/workspaces/{workspace['id']}"
    document = request("POST", f"{scope}/documents", 201, files={
        "file": ("pilot-notes.txt", b"Customer onboarding uses a guided pilot checklist and separate sandbox accounts.", "text/plain"),
    })
    assert document["chunk_count"] == 1
    assert request("GET", f"{scope}/documents")[0]["id"] == document["id"]
    answer = request("POST", f"{scope}/chat", json={"query": "What is in the customer onboarding pilot checklist?"})
    assert {citation["source"] for citation in answer["citations"]} == {"pilot-notes.txt"}
    assert "guided pilot checklist" in answer["result"]["answer"]

    notes = "我们决定先开展小范围客户试点，因为需要收集反馈。林晓负责准备入门清单。陈宇负责确认试点账号。主要风险是测试账号开通延迟。"
    proposal = request("POST", f"{scope}/meetings/analyze", json={"notes": notes})
    analysis = proposal["analysis"]
    assert len(analysis["decisions"]) == len(analysis["risks"]) == 1
    assert {item["owner"] for item in analysis["action_items"]} == {"林晓", "陈宇"}
    assert request("GET", f"{scope}/tasks") == []
    assert request("GET", f"{scope}/decisions") == []
    assert request("GET", f"{scope}/risks") == []
    assert request("GET", f"{scope}/activity", params={"status": "pending_review"})["runs"][0]["id"] == proposal["run_id"]

    analysis["action_items"][0]["owner"] = "王宁"
    meeting_save = {"analysis": analysis, "run_id": proposal["run_id"]}
    saved = request("POST", f"{scope}/meetings/save", json=meeting_save)
    assert saved == {"saved": True, "decisions": 1, "tasks": 2, "risks": 1}
    request("POST", f"{scope}/meetings/save", 409, json=meeting_save)
    tasks = {task["title"]: task for task in request("GET", f"{scope}/tasks")}
    assert tasks["准备入门清单"]["owner"] == "王宁"
    assert len(tasks) == 2
    assert request("GET", f"{scope}/decisions")[0]["reason"] == "需要收集反馈"

    rejected = request("POST", f"{scope}/meetings/analyze", json={"notes": notes})
    request("POST", f"/api/agent-runs/{rejected['run_id']}/review", json={"value": "rejected"})
    request("POST", f"{scope}/meetings/save", 409, json={"run_id": rejected["run_id"], "analysis": rejected["analysis"]})
    assert len(request("GET", f"{scope}/tasks")) == 2

    updated = request("PATCH", f"{scope}/tasks/bulk", json={
        "task_ids": [task["id"] for task in tasks.values()],
        "changes": {"deadline": (date.today() - timedelta(days=1)).isoformat(), "priority": "high"},
    })
    assert all(task["priority"] == "high" for task in updated)
    request("PATCH", f"/api/tasks/{tasks['准备入门清单']['id']}", json={"status": "done"})
    overdue = request("POST", f"{scope}/copilot", json={"query": "哪些任务已经逾期？"})["result"]
    assert overdue["kind"] == "overdue"
    assert [item["task"] for item in overdue["items"]] == ["确认试点账号"]
    changes = request("POST", f"{scope}/copilot", json={"query": "本周有哪些变化？"})["result"]
    assert changes["kind"] == "changes" and any(item["type"] == "Decision" for item in changes["items"])

    risk_review = request("POST", f"{scope}/automations/risk-detection")
    assert any("确认试点账号" in item["risk"] for item in risk_review["risks"])
    assert len(request("GET", f"{scope}/risks")) == 1
    approved = request("POST", f"{scope}/automations/risk-detection/approve", json={
        "run_id": risk_review["run_id"], "risks": risk_review["risks"],
    })
    assert approved["created"] >= 1
    report = request("POST", f"{scope}/automations/weekly-report")["report"]
    assert report["completed"] == ["准备入门清单"]
    assert report["next_week_priorities"] == ["确认试点账号"]
    assert report["key_decisions"] and report["risks"]

    request("POST", f"/api/agent-runs/{answer['run_id']}/feedback", json={"value": "helpful"})
    evaluation = request("GET", f"{scope}/evaluation")
    assert evaluation["summary"]["helpful"] == 1
    assert next(run for run in evaluation["runs"] if run["id"] == answer["run_id"])["retrieval"]
    analytics = request("GET", f"{scope}/analytics")
    assert analytics["impact"]["documents_indexed"] == 1
    assert analytics["impact"]["tasks_auto_generated"] == 2
    assert analytics["operations"]["pending_reviews"] == 0
    audit = request("GET", f"{scope}/activity")
    by_id = {run["id"]: run for run in audit["runs"]}
    assert by_id[proposal["run_id"]]["human_approved"] is True
    assert json.loads(by_id[proposal["run_id"]]["output"])["action_items"][0]["owner"] == "王宁"
    assert by_id[rejected["run_id"]]["status"] == "rejected"
    assert by_id[risk_review["run_id"]]["human_approved"] is True
