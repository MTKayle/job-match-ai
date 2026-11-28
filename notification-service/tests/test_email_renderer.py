"""Tests for HTML-escaped bilingual email rendering."""

from __future__ import annotations

from app.templates.email_renderer import (
    render_application_status_email,
    render_job_alert_digest_email,
    render_password_reset_otp_email,
    render_payment_succeeded_email,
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


def test_render_payment_succeeded_receipt_escapes_and_formats_vnd() -> None:
    subject, html_body, text_body = render_payment_succeeded_email(
        recipient_name="Minh <VIP>",
        order_code=100042,
        plan_name="Candidate Pro",
        plan_tier="PRO",
        billing_cycle="MONTHLY",
        amount_vnd=99000,
        gateway="PAYOS",
        paid_at="2026-11-28T17:00:00Z",
        expires_at="2026-12-28T17:00:00Z",
        locale="vi",
    )
    assert "Thanh toán thành công gói Candidate Pro (#100042)" in subject
    assert "<VIP>" not in html_body
    assert "Minh &lt;VIP&gt;" in html_body
    assert "99.000 VND" in html_body
    assert "29/11/2026 00:00" in html_body
    assert "/pricing" in html_body
    assert "99.000 VND" in text_body


def test_render_password_reset_otp_email_escapes_and_highlights_code() -> None:
    subject, html_body, text_body = render_password_reset_otp_email(
        recipient_name="Lan <Admin>",
        otp="482910",
        expiry_minutes=5,
        locale="vi",
    )
    assert "482910" in subject
    assert "482910" in html_body
    assert "Lan &lt;Admin&gt;" in html_body
    assert "<Admin>" not in html_body
    assert "5 phút" in html_body
    assert "482910" in text_body
