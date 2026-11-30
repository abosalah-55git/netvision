"""
NetVision - Alerting (Telegram + email)
========================================
One function per channel. If a channel is not configured (env vars empty),
it is silently skipped, so the system still runs without alerts set up.
"""

import os
import smtplib
from email.mime.text import MIMEText

import requests


def send_telegram(text: str) -> bool:
    token = os.getenv("TELEGRAM_BOT_TOKEN", "")
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "")
    if not token or not chat_id:
        return False
    resp = requests.post(
        f"https://api.telegram.org/bot{token}/sendMessage",
        json={"chat_id": chat_id, "text": text},
        timeout=15,
    )
    return resp.ok


def send_email(subject: str, body: str) -> bool:
    to_addr = os.getenv("ALERT_EMAIL_TO", "")
    host = os.getenv("SMTP_HOST", "")
    user = os.getenv("SMTP_USER", "")
    password = os.getenv("SMTP_PASS", "")
    if not (to_addr and host and user and password):
        return False
    msg = MIMEText(body)
    msg["Subject"] = subject
    msg["From"] = user
    msg["To"] = to_addr
    with smtplib.SMTP_SSL(host, 465, timeout=15) as smtp:
        smtp.login(user, password)
        smtp.send_message(msg)
    return True


def notify(text: str) -> None:
    """Send on every configured channel; never crash the main loop."""
    for channel in (lambda: send_telegram(text),
                    lambda: send_email("NetVision alert", text)):
        try:
            channel()
        except Exception as exc:                      # noqa: BLE001
            print(f"[alerting] channel failed: {exc}")
