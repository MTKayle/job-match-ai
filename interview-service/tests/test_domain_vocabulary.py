"""Unit tests for domain vocabulary and dynamic STT adaptation."""

from __future__ import annotations

import pytest

from app.voice.domain_vocabulary import (
    detect_domain,
    extract_acronyms_and_jargons,
    extract_domain_vocabulary,
)


def test_detect_domain_various_industries() -> None:
    # Marketing
    assert detect_domain("Digital Marketing Specialist", ["SEO", "Google Ads"]) == "MARKETING"
    assert detect_domain("Chuyên viên Truyền thông & Quảng cáo") == "MARKETING"

    # Finance / Accounting
    assert detect_domain("Kế toán trưởng", ["Báo cáo tài chính", "Thuế"]) == "FINANCE"
    assert detect_domain("Senior Financial Analyst", ["P&L", "Cash Flow"]) == "FINANCE"

    # HR
    assert detect_domain("Trưởng phòng Nhân sự", ["Tuyển dụng", "C&B"]) == "HR"
    assert detect_domain("Talent Acquisition Specialist") == "HR"

    # Sales
    assert detect_domain("B2B Sales Representative", ["CRM", "Pipeline"]) == "SALES"

    # Design
    assert detect_domain("UI/UX Designer", ["Figma", "Design System"]) == "DESIGN"

    # IT
    assert detect_domain("Backend Engineer", ["Java", "Spring Boot", "Kafka"]) == "IT"
    assert detect_domain("Lập trình viên React Native") == "IT"

    # General fallback
    assert detect_domain("Nhân viên hành chính tổng hợp") == "GENERAL"


def test_extract_acronyms_from_text() -> None:
    text = "Yêu cầu ứng viên nắm vững SEO, SEM, tối ưu hóa ROI và ROAS cho các chiến dịch Google Ads, hiểu biết về GA4 và CRM."
    acronyms = extract_acronyms_and_jargons(text)
    assert "SEO" in acronyms
    assert "SEM" in acronyms
    assert "ROI" in acronyms
    assert "ROAS" in acronyms
    assert "GA4" in acronyms
    assert "CRM" in acronyms
    assert "VÀ" not in acronyms  # Filtered stopword


def test_extract_domain_vocabulary_marketing_vietnamese() -> None:
    snapshot = {
        "job": {
            "title": "Chuyên viên Digital Marketing",
            "required_skills": ["Facebook Ads", "Google Ads", "Content Planning", "SEO"],
            "description": "Quản lý chiến dịch quảng cáo, tối ưu CPC, CTR, CPA và nâng cao ROI.",
        },
        "candidate": {
            "name": "Nguyễn Văn A",
            "skills": ["Canva", "CapCut", "TikTok Ads"],
        },
    }
    result = extract_domain_vocabulary(snapshot, language="vi")

    assert result["domain"] == "MARKETING"
    assert result["job_title"] == "Chuyên viên Digital Marketing"
    vocab = result["custom_vocabulary"]
    adapt = result["adaptation_phrases"]

    # Verify Tier 3 extracted skills
    assert "Facebook Ads" in vocab
    assert "Google Ads" in vocab
    assert "Canva" in vocab

    # Verify acronyms from description
    assert any("ROI" in v for v in vocab)
    assert any("CPC" in v for v in vocab)

    # Verify Tier 2 baseline marketing terms are included
    assert "Conversion Rate" in vocab
    assert "KOL" in vocab

    # Verify Tier 1 core terms
    assert "KPI" in vocab
    assert "Deadline" in vocab

    # Verify STT System Instruction is tailored in Vietnamese
    si = result["system_instruction"]
    assert "Chuyên viên Digital Marketing" in si
    assert "Nhiệm vụ: Chuyển đổi chính xác" in si
    assert "thuật ngữ chuyên môn" in si


def test_extract_domain_vocabulary_finance_english() -> None:
    snapshot = {
        "job": {
            "title": "Senior Accountant",
            "required_skills": ["Balance Sheet", "General Ledger", "Tax Auditing"],
            "description": "Responsible for monthly P&L reporting, EBITDA tracking, and IFRS compliance.",
        },
        "candidate": {
            "name": "John Doe",
            "skills": ["SAP ERP", "Excel Advanced"],
        },
    }
    result = extract_domain_vocabulary(snapshot, language="en")

    assert result["domain"] == "FINANCE"
    assert result["job_title"] == "Senior Accountant"
    vocab = result["custom_vocabulary"]

    assert "Balance Sheet" in vocab
    assert "General Ledger" in vocab
    assert "SAP ERP" in vocab
    assert "P&L" in vocab or "P" in vocab or any("P&L" in v for v in vocab)
    assert "EBITDA" in vocab

    # Verify English STT System Instruction
    si = result["system_instruction"]
    assert "Senior Accountant" in si
    assert "You are a professional real-time Speech-to-Text (STT) engine" in si
    assert "accurately transcribe candidate speech in English" in si


def test_extract_domain_vocabulary_fallback_with_none_snapshot() -> None:
    result = extract_domain_vocabulary(None, language="vi")
    assert result["domain"] == "IT" or result["domain"] == "GENERAL"
    assert "CV" in result["custom_vocabulary"]
    assert "KPI" in result["custom_vocabulary"]
    assert len(result["custom_vocabulary"]) > 10
