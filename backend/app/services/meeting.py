"""Meeting intelligence with structured LLM output and a deterministic fallback."""

import re
from datetime import date, datetime, timedelta, timezone
from typing import List

from ..schemas import ActionItem, DecisionItem, MeetingAnalysis, RiskItem
from .llm import LLMService


OWNER_PATTERNS = [
    re.compile(r"(?P<owner>[A-Z][a-z]+)\s+(?:will|to|owns?|should)\s+(?P<task>[^.!\n]+)"),
    re.compile(r"(?P<task>[^.!\n]+)\s+(?:—|-)\s+(?P<owner>[A-Z][a-z]+)"),
    re.compile(r"^(?P<owner>[A-Z][a-z]+|[\u3400-\u9fff]{2,6})\s*(?:将)?负责\s*(?P<task>[^，,。；;！？\n]+)"),
]


def _deadline(sentence: str) -> str | None:
    lowered = sentence.lower()
    now = datetime.now(timezone.utc)
    match = re.search(r"(?<!\d)(20\d{2}-\d{2}-\d{2})(?!\d)", sentence)
    if match:
        try:
            return date.fromisoformat(match.group(1)).isoformat()
        except ValueError:
            return None
    if "下周五" in sentence:
        return (now + timedelta(days=11 - now.weekday())).date().isoformat()
    if "next friday" in lowered:
        days = (4 - now.weekday()) % 7 or 7
        return (now + timedelta(days=days)).date().isoformat()
    return None


def parse_meeting_demo(notes: str) -> MeetingAnalysis:
    sentences = [part.strip() for part in re.split(r"(?<=[.!?])\s+|(?<=[。！？；])|\n+", notes) if part.strip()]
    chinese = bool(re.search(r"[\u3400-\u9fff]", notes))
    shared_deadline = next(
        (deadline for sentence in sentences
         if re.match(r"^(?:the deadline\b|deadline\b|截止日期|统一截止)", sentence, flags=re.IGNORECASE)
         and (deadline := _deadline(sentence))),
        None,
    )
    decisions: List[DecisionItem] = []
    actions: List[ActionItem] = []
    risks: List[RiskItem] = []
    for sentence in sentences:
        lowered = sentence.lower()
        if any(marker in lowered for marker in ("decided", "decision", "will not use", "won't use", "我们决定", "团队决定", "会议决定", "达成共识")) or sentence.startswith("决定"):
            parts = re.split(r"\bbecause\b|因为", sentence, maxsplit=1, flags=re.IGNORECASE)
            reason = parts[1].strip(" .。") if len(parts) > 1 else ""
            decisions.append(DecisionItem(decision=sentence, reason=reason, evidence=sentence))
        if any(marker in lowered for marker in ("risk", "blocked", "uncertain", "concern", "风险", "受阻", "阻塞")):
            blocked = any(marker in lowered for marker in ("blocked", "受阻", "阻塞"))
            risks.append(RiskItem(risk=sentence, severity="high" if blocked else "medium", evidence=sentence, suggested_action="明确负责人和解决日期。" if chinese else "Assign an owner and resolution date.", source="meeting"))
        for pattern in OWNER_PATTERNS:
            match = pattern.search(sentence)
            if match:
                if match.group("owner").lower() in {"not", "we", "it", "deadline"}:
                    continue
                task = match.group("task").strip(" .。")
                deadline = _deadline(sentence) or shared_deadline
                actions.append(ActionItem(task=task, owner=match.group("owner").title(), deadline=deadline, priority="high" if "urgent" in lowered or "紧急" in sentence else "medium", evidence=sentence))
                break
    if not decisions:
        compare = next((sentence for sentence in sentences if "compare" in sentence.lower()), None)
        if compare:
            decisions.append(DecisionItem(decision=f"Proceed with {compare.lower().rstrip('.')}", evidence=compare, confidence=0.65))
    summary = " ".join(sentences[:2])[:420] or ("已记录会议纪要。" if chinese else "Meeting notes captured.")
    questions = []
    if any(action.deadline is None for action in actions):
        questions.append("未注明日期的行动项应何时完成？" if chinese else "What deadline should be assigned to the undated action items?")
    if any(action.owner == "Unassigned" for action in actions):
        questions.append("未分配的行动项由谁负责？" if chinese else "Who owns the unassigned action items?")
    if not risks:
        risks.append(RiskItem(risk="会议纪要未明确验收标准。" if chinese else "Success criteria and evaluation thresholds were not explicitly recorded.", severity="medium", evidence="纪要中未提取到明确的验收标准。" if chinese else "No explicit success threshold in the notes.", suggested_action="补充可衡量的验收标准。" if chinese else "Define a measurable acceptance threshold.", source="meeting"))
    default_question = "如何确认各项行动已完成？" if chinese else "What evidence will be used to close each action item?"
    return MeetingAnalysis(summary=summary, decisions=decisions, action_items=actions, risks=risks, follow_up_questions=questions or [default_question])


def analyze_meeting(notes: str) -> tuple[MeetingAnalysis, int | None]:
    llm = LLMService()
    if llm.available:
        return llm.parse(
            "Extract meeting intelligence. Do not invent owners or deadlines; use Unassigned or null. Return the exact schema.",
            notes,
            MeetingAnalysis,
        )
    return parse_meeting_demo(notes), None
