"""Tests for HTML-escaped bilingual email rendering."""

from __future__ import annotations

from app.templates.email_renderer import (
    render_application_status_email,
    render_job_alert_digest_email,
)


def test_render_application_status_escapes_html_injection() -> None:
    subject, html_body, _ = render_application_status_email(
        candidate_name='<script>alert(1)</script>',
        job_title="Backend <Engineer>",
        company_name="Acme & Co",
        new_status="INTERVIEW",
        application_id="app-1",
        locale="vi",
        unsubscribe_url="https://example.com/unsub?t=1",
    )
    assert "Mời phỏng vấn" in subject
    assert "<script>" not in html_body
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html_body
    assert "Acme &amp; Co" in html_body
    assert "Hủy đăng ký nhận email thông báo này" in html_body


def test_render_job_alert_digest_bilingual_en() -> None:
    subject, html_body, text_body = render_job_alert_digest_email(
        candidate_name="Alice",
        jobs=[
            {"job_id": "job-1", "title": "Java Developer", "company_name": "TechCorp", "location": "HCM", "score": 0.87}
        ],
        locale="en",
        unsubscribe_url="https://example.com/unsub?t=2",
    )
    assert "1 Top Matching Jobs" in subject
    assert "87% Match" in html_body
    assert "Java Developer" in text_body
