"""HTML-escaped bilingual (vi/en) transactional and digest email templates."""

from __future__ import annotations

import html
from datetime import datetime, timedelta, timezone
from typing import Any

from app.core.config import settings

_VN_TZ = timezone(timedelta(hours=7))

_STATUS_LABELS: dict[str, dict[str, tuple[str, str]]] = {
    "vi": {
        "APPLIED": ("Đã tiếp nhận hồ sơ", "#2563eb"),
        "SCREENING": ("Đang sàng lọc hồ sơ", "#7c3aed"),
        "SHORTLISTED": ("Vào danh sách rút gọn", "#0284c7"),
        "INTERVIEW": ("Mời phỏng vấn", "#059669"),
        "ACCEPTED": ("Chúc mừng trúng tuyển", "#16a34a"),
        "REJECTED": ("Cập nhật kết quả ứng tuyển", "#64748b"),
    },
    "en": {
        "APPLIED": ("Application Received", "#2563eb"),
        "SCREENING": ("Under Screening", "#7c3aed"),
        "SHORTLISTED": ("Shortlisted", "#0284c7"),
        "INTERVIEW": ("Interview Invitation", "#059669"),
        "ACCEPTED": ("Offer / Accepted", "#16a34a"),
        "REJECTED": ("Application Update", "#64748b"),
    },
}


def _esc(val: Any) -> str:
    return html.escape("" if val is None else str(val), quote=True)


def _wrap_layout(*, title: str, body_html: str, unsubscribe_url: str | None, locale: str) -> str:
    unsub_block = ""
    if unsubscribe_url:
        label = "Hủy đăng ký nhận email thông báo này" if locale == "vi" else "Unsubscribe from these emails"
        unsub_block = (
            f'<p style="margin-top:16px;font-size:12px;color:#64748b;">'
            f'<a href="{_esc(unsubscribe_url)}" style="color:#64748b;text-decoration:underline;">{label}</a>'
            f"</p>"
        )

    footer_text = (
        "Email tự động từ hệ thống JobMatch AI — vui lòng không trả lời trực tiếp email này."
        if locale == "vi"
        else "Automated message from JobMatch AI — please do not reply directly."
    )

    return f"""<!DOCTYPE html>
<html lang="{_esc(locale)}">
<head><meta charset="UTF-8"><title>{_esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;">
          <tr>
            <td style="background:#0f172a;padding:20px 28px;color:#ffffff;font-size:18px;font-weight:700;">
              JobMatch <span style="color:#22c55e;">AI</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              {body_html}
              <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 16px;" />
              <p style="margin:0;font-size:12px;color:#64748b;">{footer_text}</p>
              {unsub_block}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def render_application_status_email(
    *,
    candidate_name: str,
    job_title: str,
    company_name: str,
    new_status: str,
    application_id: str,
    locale: str = "vi",
    unsubscribe_url: str | None = None,
) -> tuple[str, str, str]:
    """Render ApplicationStatusChanged email -> (subject, html_body, text_body)."""
    lang = "en" if str(locale).lower().startswith("en") else "vi"
    status_upper = (new_status or "SCREENING").upper()
    status_label, badge_color = _STATUS_LABELS[lang].get(
        status_upper,
        (status_upper, "#2563eb"),
    )
    app_url = f"{settings.frontend_base_url.rstrip('/')}/applications"

    if lang == "en":
        subject = f"[{status_label}] {job_title} at {company_name}"
        body_html = f"""
            <p style="margin:0 0 12px;font-size:15px;">Hi <strong>{_esc(candidate_name)}</strong>,</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">
              Your application for <strong>{_esc(job_title)}</strong> at <strong>{_esc(company_name)}</strong> has been updated:
            </p>
            <div style="margin:16px 0;">
              <span style="display:inline-block;padding:6px 14px;border-radius:999px;background:{badge_color};color:#ffffff;font-size:13px;font-weight:600;">
                {_esc(status_label)}
              </span>
            </div>
            <p style="margin:20px 0;">
              <a href="{_esc(app_url)}" style="display:inline-block;padding:10px 18px;background:#16a34a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
                View Application Details
              </a>
            </p>
        """
        text_body = f"Hi {candidate_name}, your application for {job_title} at {company_name} is now: {status_label}. Details: {app_url}"
    else:
        subject = f"[{status_label}] {job_title} - {company_name}"
        body_html = f"""
            <p style="margin:0 0 12px;font-size:15px;">Xin chào <strong>{_esc(candidate_name)}</strong>,</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">
              Trạng thái hồ sơ ứng tuyển của bạn cho vị trí <strong>{_esc(job_title)}</strong> tại <strong>{_esc(company_name)}</strong> vừa được cập nhật:
            </p>
            <div style="margin:16px 0;">
              <span style="display:inline-block;padding:6px 14px;border-radius:999px;background:{badge_color};color:#ffffff;font-size:13px;font-weight:600;">
                {_esc(status_label)}
              </span>
            </div>
            <p style="margin:20px 0;">
              <a href="{_esc(app_url)}" style="display:inline-block;padding:10px 18px;background:#16a34a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
                Xem chi tiết hồ sơ
              </a>
            </p>
        """
        text_body = f"Xin chao {candidate_name}, ho so vi tri {job_title} tai {company_name} da cap nhat trang thai: {status_label}. Chi tiet: {app_url}"

    return subject, _wrap_layout(title=subject, body_html=body_html, unsubscribe_url=unsubscribe_url, locale=lang), text_body


def render_job_alert_digest_email(
    *,
    candidate_name: str,
    jobs: list[dict[str, Any]],
    locale: str = "vi",
    unsubscribe_url: str | None = None,
) -> tuple[str, str, str]:
    """Render 08:00 AM Top-K recommended jobs digest email -> (subject, html_body, text_body)."""
    lang = "en" if str(locale).lower().startswith("en") else "vi"
    jobs_url = f"{settings.frontend_base_url.rstrip('/')}/jobs?matched=true"

    cards_html = []
    text_lines = []
    for item in jobs:
        job_id = _esc(item.get("job_id"))
        title = _esc(item.get("title") or "Job Opportunity")
        company = _esc(item.get("company_name") or "Company")
        location = _esc(item.get("location") or ("Remote / Flexible" if lang == "en" else "Linh hoạt"))
        score_raw = float(item.get("score") or 0.0)
        pct = round(score_raw * 100) if score_raw <= 1.0 else round(score_raw)
        detail_url = f"{settings.frontend_base_url.rstrip('/')}/jobs/{job_id}"
        match_label = f"{pct}% Match" if lang == "en" else f"Phù hợp {pct}%"
        cta = "View Job" if lang == "en" else "Xem việc làm"

        cards_html.append(
            f"""
            <div style="border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <a href="{_esc(detail_url)}" style="font-size:15px;font-weight:700;color:#0f172a;text-decoration:none;">{title}</a>
                <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#dcfce7;color:#166534;font-size:12px;font-weight:700;">{match_label}</span>
              </div>
              <p style="margin:6px 0 10px;font-size:13px;color:#475569;">{company} &bull; {location}</p>
              <a href="{_esc(detail_url)}" style="font-size:13px;font-weight:600;color:#16a34a;text-decoration:none;">{cta} &rarr;</a>
            </div>
            """
        )
        text_lines.append(f"- {item.get('title')} ({item.get('company_name')}) [{pct}%] -> {detail_url}")

    if lang == "en":
        subject = f"{len(jobs)} Top Matching Jobs for You Today — JobMatch AI"
        body_html = f"""
            <p style="margin:0 0 12px;font-size:15px;">Good morning <strong>{_esc(candidate_name)}</strong>,</p>
            <p style="margin:0 0 18px;font-size:15px;line-height:1.5;">
              Here are today's top open roles matched with your profile via FastMatch:
            </p>
            {"".join(cards_html)}
            <p style="margin:20px 0 0;">
              <a href="{_esc(jobs_url)}" style="display:inline-block;padding:10px 18px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
                Explore All Recommended Jobs
              </a>
            </p>
        """
        text_body = f"Good morning {candidate_name},\n\nTop matching jobs today:\n" + "\n".join(text_lines)
    else:
        subject = f"Gợi ý {len(jobs)} việc làm phù hợp nhất với bạn sáng nay — JobMatch AI"
        body_html = f"""
            <p style="margin:0 0 12px;font-size:15px;">Chào buổi sáng <strong>{_esc(candidate_name)}</strong>,</p>
            <p style="margin:0 0 18px;font-size:15px;line-height:1.5;">
              Hệ thống vừa tổng hợp {len(jobs)} vị trí đang tuyển có độ tương thích cao nhất với hồ sơ của bạn:
            </p>
            {"".join(cards_html)}
            <p style="margin:20px 0 0;">
              <a href="{_esc(jobs_url)}" style="display:inline-block;padding:10px 18px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
                Xem tất cả việc làm phù hợp
              </a>
            </p>
        """
        text_body = f"Chao buoi sang {candidate_name},\n\nViec lam phu hop hom nay:\n" + "\n".join(text_lines)

    return subject, _wrap_layout(title=subject, body_html=body_html, unsubscribe_url=unsubscribe_url, locale=lang), text_body


def _format_vn_datetime(raw: Any) -> str:
    if raw is None or str(raw).strip() == "":
        return "—"
    if isinstance(raw, datetime):
        dt = raw if raw.tzinfo else raw.replace(tzinfo=timezone.utc)
        return dt.astimezone(_VN_TZ).strftime("%d/%m/%Y %H:%M")
    try:
        iso = str(raw).strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(iso)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(_VN_TZ).strftime("%d/%m/%Y %H:%M")
    except Exception:
        return str(raw)


def _format_vnd(amount_vnd: int, locale: str) -> str:
    if locale == "en":
        return f"{int(amount_vnd):,} VND"
    return f"{int(amount_vnd):,}".replace(",", ".") + " VND"


def render_payment_succeeded_email(
    *,
    recipient_name: str,
    order_code: int | str,
    plan_name: str,
    plan_tier: str = "",
    billing_cycle: str = "",
    amount_vnd: int = 0,
    gateway: str = "PAYOS",
    paid_at: Any = None,
    expires_at: Any = None,
    locale: str = "vi",
) -> tuple[str, str, str]:
    """Render transactional payment confirmation receipt email -> (subject, html_body, text_body)."""
    lang = "en" if str(locale).lower().startswith("en") else "vi"
    pricing_url = f"{settings.frontend_base_url.rstrip('/')}/pricing"
    amount_str = _format_vnd(amount_vnd, lang)
    paid_str = _format_vn_datetime(paid_at)
    cycle_upper = str(billing_cycle or "").upper()
    if expires_at:
        validity_str = _format_vn_datetime(expires_at)
    elif cycle_upper == "ONE_TIME" or str(plan_tier or "").upper() == "ADDON":
        validity_str = "One-time add-on quota" if lang == "en" else "Gói nạp thêm lượt (không hết hạn theo chu kỳ)"
    else:
        validity_str = "Active immediately" if lang == "en" else "Đã kích hoạt ngay"

    if lang == "en":
        subject = f"[JobMatch AI] Payment Successful — {plan_name} (#{order_code})"
        body_html = f"""
            <p style="margin:0 0 12px;font-size:15px;">Hi <strong>{_esc(recipient_name)}</strong>,</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">
              Thank you for upgrading with JobMatch AI. Your payment has been confirmed and your plan is now active.
            </p>
            <div style="border:1px solid #e2e8f0;border-radius:10px;padding:16px;background:#f8fafc;margin:16px 0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="4" style="font-size:14px;">
                <tr><td style="color:#64748b;">Order Code</td><td align="right" style="font-weight:700;">#{_esc(order_code)}</td></tr>
                <tr><td style="color:#64748b;">Plan</td><td align="right" style="font-weight:700;">{_esc(plan_name)}</td></tr>
                <tr><td style="color:#64748b;">Amount Paid</td><td align="right" style="font-weight:700;color:#16a34a;">{_esc(amount_str)}</td></tr>
                <tr><td style="color:#64748b;">Payment Method</td><td align="right;">{_esc(gateway)}</td></tr>
                <tr><td style="color:#64748b;">Paid At (GMT+7)</td><td align="right;">{_esc(paid_str)}</td></tr>
                <tr><td style="color:#64748b;">Validity / Expires</td><td align="right;">{_esc(validity_str)}</td></tr>
              </table>
            </div>
            <p style="margin:20px 0 0;">
              <a href="{_esc(pricing_url)}" style="display:inline-block;padding:10px 18px;background:#16a34a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
                View My Plan &amp; Quota
              </a>
            </p>
        """
        text_body = (
            f"Hi {recipient_name},\n"
            f"Your payment of {amount_str} for {plan_name} (Order #{order_code}) succeeded at {paid_str}.\n"
            f"Manage your plan: {pricing_url}"
        )
    else:
        subject = f"[JobMatch AI] Thanh toán thành công gói {plan_name} (#{order_code})"
        body_html = f"""
            <p style="margin:0 0 12px;font-size:15px;">Xin chào <strong>{_esc(recipient_name)}</strong>,</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">
              Cảm ơn bạn đã nâng cấp dịch vụ tại JobMatch AI. Giao dịch của bạn đã được xác nhận và quyền lợi gói đã được kích hoạt ngay lập tức.
            </p>
            <div style="border:1px solid #e2e8f0;border-radius:10px;padding:16px;background:#f8fafc;margin:16px 0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="4" style="font-size:14px;">
                <tr><td style="color:#64748b;">Mã đơn hàng</td><td align="right" style="font-weight:700;">#{_esc(order_code)}</td></tr>
                <tr><td style="color:#64748b;">Gói dịch vụ</td><td align="right" style="font-weight:700;">{_esc(plan_name)}</td></tr>
                <tr><td style="color:#64748b;">Số tiền thanh toán</td><td align="right" style="font-weight:700;color:#16a34a;">{_esc(amount_str)}</td></tr>
                <tr><td style="color:#64748b;">Cổng thanh toán</td><td align="right;">{_esc(gateway)}</td></tr>
                <tr><td style="color:#64748b;">Thời gian xác nhận</td><td align="right;">{_esc(paid_str)}</td></tr>
                <tr><td style="color:#64748b;">Hiệu lực</td><td align="right;">{_esc(validity_str)}</td></tr>
              </table>
            </div>
            <p style="margin:20px 0 0;">
              <a href="{_esc(pricing_url)}" style="display:inline-block;padding:10px 18px;background:#16a34a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
                Xem gói &amp; lượt sử dụng của tôi
              </a>
            </p>
        """
        text_body = (
            f"Xin chao {recipient_name},\n"
            f"Giao dich #{order_code} thanh toan {amount_str} cho goi {plan_name} da thanh cong luc {paid_str}.\n"
            f"Chi tiet goi: {pricing_url}"
        )

    return subject, _wrap_layout(title=subject, body_html=body_html, unsubscribe_url=None, locale=lang), text_body


def render_password_reset_otp_email(
    *,
    recipient_name: str,
    otp: str,
    expiry_minutes: int = 5,
    locale: str = "vi",
) -> tuple[str, str, str]:
    """Render Forgot-Password 6-digit OTP email -> (subject, html_body, text_body)."""
    lang = "en" if str(locale).lower().startswith("en") else "vi"
    otp_clean = _esc(otp)

    if lang == "en":
        subject = f"[JobMatch AI] Password Reset Code: {otp}"
        body_html = f"""
            <p style="margin:0 0 12px;font-size:15px;">Hi <strong>{_esc(recipient_name)}</strong>,</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">
              We received a request to reset your JobMatch AI password. Use the 6-digit verification code below:
            </p>
            <div style="margin:20px 0;padding:18px;border-radius:12px;background:#f8fafc;border:1px solid #cbd5e1;text-align:center;">
              <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0f172a;">
                {otp_clean}
              </span>
            </div>
            <p style="margin:0 0 10px;font-size:13px;color:#475569;">
              This code expires in <strong>{int(expiry_minutes)} minutes</strong> and becomes invalid immediately if you request a new code or enter it incorrectly 5 times.
            </p>
            <p style="margin:0;font-size:12px;color:#64748b;">
              If you did not request a password reset, you can safely ignore this email. Never share this code with anyone.
            </p>
        """
        text_body = (
            f"Hi {recipient_name},\n"
            f"Your JobMatch AI password reset code is: {otp}\n"
            f"This code expires in {int(expiry_minutes)} minutes. Do not share it with anyone."
        )
    else:
        subject = f"[JobMatch AI] Mã xác thực đặt lại mật khẩu: {otp}"
        body_html = f"""
            <p style="margin:0 0 12px;font-size:15px;">Xin chào <strong>{_esc(recipient_name)}</strong>,</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">
              Chúng tôi nhận được yêu cầu đặt lại mật khẩu tài khoản JobMatch AI của bạn. Vui lòng nhập mã OTP 6 chữ số dưới đây:
            </p>
            <div style="margin:20px 0;padding:18px;border-radius:12px;background:#f8fafc;border:1px solid #cbd5e1;text-align:center;">
              <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0f172a;">
                {otp_clean}
              </span>
            </div>
            <p style="margin:0 0 10px;font-size:13px;color:#475569;">
              Mã có hiệu lực trong <strong>{int(expiry_minutes)} phút</strong>. Mã cũ sẽ tự động bị vô hiệu hóa nếu bạn bấm gửi lại mã mới hoặc nhập sai quá 5 lần.
            </p>
            <p style="margin:0;font-size:12px;color:#64748b;">
              Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này. Tuyệt đối không chia sẻ mã OTP cho bất kỳ ai.
            </p>
        """
        text_body = (
            f"Xin chao {recipient_name},\n"
            f"Ma OTP dat lai mat khau JobMatch AI cua ban la: {otp}\n"
            f"Ma co hieu luc trong {int(expiry_minutes)} phut. Khong chia se ma nay cho bat ky ai."
        )

    return subject, _wrap_layout(title=subject, body_html=body_html, unsubscribe_url=None, locale=lang), text_body
