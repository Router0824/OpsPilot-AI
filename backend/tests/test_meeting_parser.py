from app.services.meeting import parse_meeting_demo


def test_meeting_parser_extracts_actions_decisions_and_deadlines():
    notes = "Alice will implement baseline A. Bob will evaluate retrieval. We decided not to use baseline X because recall was poor. Deadline is next Friday."
    result = parse_meeting_demo(notes)

    assert {item.owner for item in result.action_items} == {"Alice", "Bob"}
    assert all(item.deadline for item in result.action_items)
    assert result.decisions
    assert "recall was poor" in result.decisions[0].reason
    assert result.risks[0].suggested_action


def test_adds_only_explicit_deadlines_in_chinese_notes():
    notes = "会议决定启动试点，因为要收集反馈。林晓负责整理资料，截止日期2026-12-12。陈宇负责开通测试账户。"
    result = parse_meeting_demo(notes)
    assert [(item.task, item.deadline) for item in result.action_items] == [
        ("整理资料", "2026-12-12"),
        ("开通测试账户", None),
    ]
    assert result.decisions[0].reason == "要收集反馈"
