import os
import re
import smtplib
from email.mime.text import MIMEText
from pathlib import Path

try:
    from dotenv import dotenv_values
except ImportError:
    dotenv_values = None


def _normalize_app_password(raw_pass: str, host: str) -> str:
    trimmed = (raw_pass or "").strip()
    if "gmail" in host.lower() and re.fullmatch(r"([a-z0-9]{4}\s+){3}[a-z0-9]{4}", trimmed, flags=re.IGNORECASE):
        return re.sub(r"\s+", "", trimmed)
    return raw_pass


def _load_env_config() -> dict:
    merged: dict = {}
    if dotenv_values is not None:
        root = Path(__file__).resolve().parent
        for env_path in (root / "python_backend" / ".env", root / ".env"):
            if env_path.is_file():
                for k, v in dotenv_values(env_path).items():
                    if k and isinstance(v, str) and v.strip() != "":
                        merged[k] = v

    host = (merged.get("SMTP_HOST") or os.getenv("SMTP_HOST") or "smtp.gmail.com").strip()
    port = int(merged.get("SMTP_PORT") or os.getenv("SMTP_PORT") or 587)
    user = (merged.get("SMTP_USER") or os.getenv("SMTP_USER") or "lucasdias20032002@gmail.com").strip()
    raw_pass = merged.get("SMTP_PASS") or os.getenv("SMTP_PASS") or ""
    password = _normalize_app_password(raw_pass, host) if raw_pass else ""
    from_addr = (merged.get("SMTP_FROM") or os.getenv("SMTP_FROM") or f"travelSguide <{user}>").strip()
    return {
        "host": host,
        "port": port,
        "user": user,
        "pass": password,
        "from": from_addr,
    }


def send_email(to_email: str, subject: str, body: str) -> None:
    cfg = _load_env_config()
    if not cfg["pass"]:
        raise RuntimeError("SMTP_PASS não configurado no arquivo .env ou nas variáveis de ambiente.")

    msg = MIMEText(body, "plain", "utf-8")
    msg["Subject"] = subject
    msg["From"] = cfg["from"]
    msg["To"] = to_email

    if cfg["port"] == 465:
        with smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=15) as server:
            server.login(cfg["user"], cfg["pass"])
            server.send_message(msg)
    else:
        with smtplib.SMTP(cfg["host"], cfg["port"], timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(cfg["user"], cfg["pass"])
            server.send_message(msg)