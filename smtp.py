import os
import re
import smtplib
import ssl
from email.message import EmailMessage
from pathlib import Path
from typing import Dict, Optional

try:
    from dotenv import dotenv_values
except ImportError:
    dotenv_values = None


def _sanitize_header(value: str) -> str:
    return re.sub(r"[\r\n]+", " ", str(value or "")).strip()


def _parse_env_file_fallback(env_path: Path) -> Dict[str, str]:
    parsed: Dict[str, str] = {}
    if not env_path.is_file():
        return parsed
    if dotenv_values is not None:
        for k, v in dotenv_values(env_path).items():
            if k and isinstance(v, str) and v.strip() != "":
                parsed[k] = v
        return parsed

    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip()
            if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
                val = val[1:-1]
            if key and val != "":
                parsed[key] = val
    except OSError:
        pass
    return parsed


def _normalize_app_password(raw_pass: str, host: str) -> str:
    trimmed = (raw_pass or "").strip()
    if "gmail" in host.lower():
        compact = re.sub(r"[\s-]+", "", trimmed)
        if re.fullmatch(r"[a-z0-9]{16}", compact, flags=re.IGNORECASE):
            return compact
    return raw_pass


def _is_valid_smtp_host(host: str) -> bool:
    clean = (host or "").strip()
    if not clean or clean.isdigit() or clean.startswith(".") or clean.endswith("."):
        return False
    if not re.fullmatch(r"[a-zA-Z0-9.-]{3,253}", clean):
        return False
    return "." in clean or clean.lower() == "localhost"


def _parse_valid_port(raw: object) -> int:
    try:
        val = int(str(raw or "").strip())
        return val if 1 <= val <= 65535 else 0
    except (ValueError, TypeError):
        return 0


def _is_placeholder(val: str) -> bool:
    lower = (val or "").strip().lower()
    return not lower or "seu-email@" in lower or lower in {"my_smtp_pass", "changeme"}


def _load_env_config() -> dict:
    merged: Dict[str, str] = {}
    root = Path(__file__).resolve().parent
    for env_path in (root / "python_backend" / ".env", root / ".env"):
        merged.update(_parse_env_file_fallback(env_path))

    raw_env_host = (os.getenv("SMTP_HOST") or "").strip()
    raw_env_port = (os.getenv("SMTP_PORT") or "").strip()
    raw_file_host = (merged.get("SMTP_HOST") or "").strip()
    raw_file_port = (merged.get("SMTP_PORT") or "").strip()

    host = (
        raw_env_host
        if _is_valid_smtp_host(raw_env_host)
        else (
            raw_env_port
            if _is_valid_smtp_host(raw_env_port)
            else (raw_file_host if _is_valid_smtp_host(raw_file_host) else "smtp.gmail.com")
        )
    )
    port = (
        _parse_valid_port(raw_env_port)
        or (_parse_valid_port(raw_env_host) if not _is_valid_smtp_host(raw_env_host) else 0)
        or _parse_valid_port(raw_file_port)
        or 587
    )

    raw_user = (os.getenv("SMTP_USER") or merged.get("SMTP_USER") or "").strip()
    user = raw_user if (not _is_placeholder(raw_user) and "@" in raw_user) else "lucasdias20032002@gmail.com"
    raw_pass = os.getenv("SMTP_PASS") or merged.get("SMTP_PASS") or ""
    if _is_placeholder(raw_pass):
        raw_pass = ""
    password = _normalize_app_password(raw_pass, host) if raw_pass else ""
    raw_from = (os.getenv("SMTP_FROM") or merged.get("SMTP_FROM") or "").strip()
    from_addr = raw_from if (not _is_placeholder(raw_from) and "@" in raw_from) else f"travelSguide <{user}>"
    return {
        "host": host,
        "port": port,
        "user": user,
        "pass": password,
        "from": from_addr,
    }


def _send_via_port(cfg: dict, msg: EmailMessage, port: int) -> None:
    tls_ctx = ssl.create_default_context()
    if port == 465:
        with smtplib.SMTP_SSL(cfg["host"], port, timeout=15, context=tls_ctx) as server:
            server.ehlo()
            server.login(cfg["user"], cfg["pass"])
            server.send_message(msg)
    else:
        with smtplib.SMTP(cfg["host"], port, timeout=15) as server:
            server.ehlo()
            server.starttls(context=tls_ctx)
            server.ehlo()
            server.login(cfg["user"], cfg["pass"])
            server.send_message(msg)


def send_email(to_email: str, subject: str, body: str, html_body: Optional[str] = None) -> None:
    cfg = _load_env_config()
    if not cfg["pass"]:
        raise RuntimeError("SMTP_PASS não configurado no arquivo .env ou nas variáveis de ambiente.")

    msg = EmailMessage()
    msg["Subject"] = _sanitize_header(subject)
    msg["From"] = _sanitize_header(cfg["from"])
    msg["To"] = _sanitize_header(to_email)
    msg.set_content(body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    ports = [cfg["port"]]
    if cfg["port"] == 587:
        ports.append(465)
    elif cfg["port"] == 465:
        ports.append(587)

    last_err: Optional[Exception] = None
    for idx, port in enumerate(ports):
        try:
            _send_via_port(cfg, msg, port)
            return
        except smtplib.SMTPAuthenticationError:
            raise
        except Exception as err:
            last_err = err
            if idx + 1 >= len(ports):
                raise last_err