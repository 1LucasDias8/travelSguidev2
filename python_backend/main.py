import base64
import hashlib
import hmac
import html
import json
import os
import re
import secrets
import smtplib
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
from contextlib import asynccontextmanager
from datetime import datetime
from email.message import EmailMessage
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

from fastapi import Body, Depends, FastAPI, Header, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from psycopg2 import errors as pg_errors

from database import get_cursor, init_database


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_database()
    yield


app = FastAPI(title="travelSguide Python API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- WebSocket Connection Manager (Chat em Tempo Real) ---
connected_users: Dict[int, Set[WebSocket]] = {}


async def send_ws_to_user(user_id: int, event_payload: Dict[str, Any]) -> None:
    raw = json.dumps(event_payload)
    clients = connected_users.get(int(user_id), set()).copy()
    for ws in clients:
        try:
            await ws.send_text(raw)
        except Exception:
            connected_users.get(int(user_id), set()).discard(ws)


async def broadcast_ws_message(message: Dict[str, Any], client_temp_id: Optional[Any] = None) -> None:
    serializable = {
        k: (v.isoformat() if isinstance(v, datetime) else v)
        for k, v in message.items()
    }
    event_obj: Dict[str, Any] = {"type": "new_message", "payload": serializable}
    if client_temp_id is not None:
        event_obj["clientTempId"] = client_temp_id

    for target_id in {int(message["receiver_id"]), int(message["sender_id"])}:
        await send_ws_to_user(target_id, event_obj)


# --- Pydantic Schemas ---
class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str
    role: Optional[str] = "traveler"


class SocialAuthRequest(BaseModel):
    name: Optional[str] = None
    email: str
    role: Optional[str] = "traveler"
    provider: Optional[str] = "social"
    avatar: Optional[str] = ""


class UserUpdateRequest(BaseModel):
    name: Optional[str] = None
    pix_key: Optional[str] = None
    avatar: Optional[str] = None
    bio: Optional[str] = None
    city: Optional[str] = None
    phone: Optional[str] = None
    cadastur: Optional[str] = None
    languages: Optional[str] = None
    specialties: Optional[str] = None
    current_password: Optional[str] = None
    new_password: Optional[str] = None


class AdminGuideUpdateRequest(UserUpdateRequest):
    is_verified: Optional[int] = None
    verification_status: Optional[str] = None


class TourCreateRequest(BaseModel):
    guide_id: int
    title: str
    description: Optional[str] = ""
    price: float
    location: str
    address: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    available_dates: Optional[str] = ""
    available_times: Optional[str] = ""
    image_url: Optional[str] = None
    category: Optional[str] = None
    duration: Optional[str] = None
    difficulty: Optional[str] = None
    max_group_size: Optional[int] = None
    tour_languages: Optional[str] = None
    cancellation_policy: Optional[str] = None
    accessibility_info: Optional[str] = None
    itinerary_details: Optional[Any] = None


class TourUpdateRequest(BaseModel):
    guide_id: Optional[int] = None
    title: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    location: Optional[str] = None
    address: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    available_dates: Optional[str] = None
    available_times: Optional[str] = None
    image_url: Optional[str] = None
    category: Optional[str] = None
    duration: Optional[str] = None
    difficulty: Optional[str] = None
    max_group_size: Optional[int] = None
    tour_languages: Optional[str] = None
    cancellation_policy: Optional[str] = None
    accessibility_info: Optional[str] = None
    itinerary_details: Optional[Any] = None


class BookingCreateRequest(BaseModel):
    tour_id: int
    traveler_id: int
    amount: float
    dependents: Optional[int] = 0
    tour_date: str
    tour_time: str
    receipt_info: Optional[str] = None


class PaymentConfirmRequest(BaseModel):
    receipt_info: Optional[str] = None


class ReviewCreateRequest(BaseModel):
    tour_id: int
    traveler_id: Optional[int] = None
    rating: int
    comment: Optional[str] = ""
    traveler_name: Optional[str] = None
    traveler_avatar: Optional[str] = ""


class GuideApplicationRequest(BaseModel):
    name: str
    email: str
    city: str
    experience: str


class VerifyRequest(BaseModel):
    user_id: int
    docs: str


class VerifyDecisionRequest(BaseModel):
    user_id: int


class UploadRequest(BaseModel):
    base64: str
    filename: Optional[str] = None
    mimeType: Optional[str] = None


class PhotoUrlRequest(BaseModel):
    photo_url: str


class MessageCreateRequest(BaseModel):
    tour_id: Optional[int] = None
    sender_id: int
    receiver_id: int
    sender_name: Optional[str] = "Usuário"
    sender_role: Optional[str] = "traveler"
    content: str
    clientTempId: Optional[Any] = None


class MarkReadRequest(BaseModel):
    user_id: int
    with_user: int


class SmtpSettingsUpdateRequest(BaseModel):
    smtp_host: str
    smtp_port: int = 465
    smtp_secure: Optional[bool] = None
    smtp_user: str
    smtp_pass: Optional[str] = None
    smtp_from: str
    is_enabled: Optional[bool] = True
    clear_password: Optional[bool] = False


class SmtpTestRequest(BaseModel):
    test_email: Optional[str] = None
    test_name: Optional[str] = None


class RecipientCreateRequest(BaseModel):
    name: str
    email: str
    recipient_type: Optional[str] = "general"
    notes: Optional[str] = ""
    is_active: Optional[bool] = True
    send_welcome_email: Optional[bool] = False


class RecipientUpdateRequest(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    recipient_type: Optional[str] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None


class RecipientSendRequest(BaseModel):
    mode: Optional[str] = "welcome"
    subject: Optional[str] = None
    message: Optional[str] = None


class GateSetupRequest(BaseModel):
    passcode: str
    confirm_passcode: Optional[str] = None
    admin_name: Optional[str] = None
    admin_email: Optional[str] = None
    admin_password: Optional[str] = None


class AdminClaimRequest(BaseModel):
    name: Optional[str] = "Administrador"
    email: str
    password: str
    confirm_password: Optional[str] = None


class GateVerifyRequest(BaseModel):
    passcode: str


class GateUpdateRequest(BaseModel):
    current_passcode: Optional[str] = ""
    new_passcode: str


class AdminBookingCreateRequest(BaseModel):
    tour_id: int
    traveler_id: int
    amount: float
    dependents: Optional[int] = 0
    tour_date: str
    tour_time: str
    status: Optional[str] = "pending"
    payment_status: Optional[str] = None
    receipt_info: Optional[str] = None


class AdminBookingUpdateRequest(BaseModel):
    tour_id: Optional[int] = None
    traveler_id: Optional[int] = None
    amount: Optional[float] = None
    dependents: Optional[int] = None
    tour_date: Optional[str] = None
    tour_time: Optional[str] = None
    status: Optional[str] = None
    payment_status: Optional[str] = None
    receipt_info: Optional[str] = None


class AdminGuideApplicationCreateRequest(BaseModel):
    name: str
    email: str
    city: str
    experience: Optional[str] = ""
    status: Optional[str] = "pending"


class AdminGuideApplicationUpdateRequest(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    city: Optional[str] = None
    experience: Optional[str] = None
    status: Optional[str] = None


class AdminGuideCreateRequest(UserUpdateRequest):
    name: str
    email: str
    password: str
    is_verified: Optional[int] = 0


class AdminReviewUpdateRequest(BaseModel):
    tour_id: Optional[int] = None
    rating: Optional[int] = None
    comment: Optional[str] = None
    traveler_name: Optional[str] = None


class AdminUserCreateRequest(BaseModel):
    name: str
    email: str
    password: str
    role: Optional[str] = "traveler"
    pix_key: Optional[str] = ""
    avatar: Optional[str] = ""
    bio: Optional[str] = ""
    city: Optional[str] = ""
    phone: Optional[str] = ""
    cadastur: Optional[str] = ""
    languages: Optional[str] = ""
    specialties: Optional[str] = ""
    is_verified: Optional[int] = 0


class AdminUserUpdateRequest(UserUpdateRequest):
    email: Optional[str] = None
    password: Optional[str] = None
    role: Optional[str] = None
    is_verified: Optional[int] = None
    verification_status: Optional[str] = None


class AdminMessageCreateRequest(BaseModel):
    sender_id: Optional[int] = None
    receiver_id: int
    tour_id: Optional[int] = None
    content: str


class AdminMessageUpdateRequest(BaseModel):
    content: Optional[str] = None
    is_read: Optional[int] = None


class AdminMediaCreateRequest(BaseModel):
    base64: str
    filename: Optional[str] = None
    mimeType: Optional[str] = None


class AdminMediaUpdateRequest(BaseModel):
    filename: str


class AdminPageCreateRequest(BaseModel):
    slug: str
    title: str
    subtitle: Optional[str] = ""
    hero_image_url: Optional[str] = ""
    content: Optional[Any] = None
    content_json: Optional[str] = None
    is_published: Optional[int] = 1


class AdminPageUpdateRequest(BaseModel):
    title: Optional[str] = None
    subtitle: Optional[str] = None
    hero_image_url: Optional[str] = None
    content: Optional[Any] = None
    content_json: Optional[str] = None
    is_published: Optional[int] = None


# --- Health Check ---
@app.get("/api/health")
def health_check():
    with get_cursor() as cur:
        cur.execute("SELECT NOW() AS server_time")
        row = cur.fetchone()
    return {
        "status": "ok",
        "database": "neon-postgresql",
        "persistence": "network",
        "runtime": "python-fastapi",
        "server_time": row["server_time"].isoformat(),
    }


# --- Media Serving (Neon BYTEA) ---
@app.get("/uploads/{filename}")
def serve_uploaded_media(filename: str):
    with get_cursor() as cur:
        cur.execute(
            "SELECT mime_type, data FROM uploaded_media WHERE filename = %s",
            (filename,),
        )
        media = cur.fetchone()
        if media:
            return Response(
                content=bytes(media["data"]),
                media_type=media["mime_type"] or "image/jpeg",
                headers={"Cache-Control": "public, max-age=31536000, immutable"},
            )
    raise HTTPException(status_code=404, detail="Arquivo não encontrado")


@app.post("/api/upload")
def upload_media(payload: UploadRequest):
    if not payload.base64:
        raise HTTPException(status_code=400, detail="Dados da imagem não fornecidos")

    clean_b64 = payload.base64
    ext = "jpg"
    resolved_mime = payload.mimeType or "image/jpeg"

    if ";base64," in payload.base64:
        header, clean_b64 = payload.base64.split(";base64,", 1)
        mime = header.replace("data:", "")
        if mime:
            resolved_mime = mime
        if "png" in mime:
            ext = "png"
        elif "webp" in mime:
            ext = "webp"
        elif "gif" in mime:
            ext = "gif"
    elif payload.mimeType:
        if "png" in payload.mimeType:
            ext = "png"
        elif "webp" in payload.mimeType:
            ext = "webp"
        elif "gif" in payload.mimeType:
            ext = "gif"

    binary_data = base64.b64decode(clean_b64)
    safe_name = f"tour_photo_{int(time.time() * 1000)}_{secrets.token_hex(3)}.{ext}"

    with get_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO uploaded_media (filename, mime_type, data, size_bytes)
            VALUES (%s, %s, %s, %s)
            """,
            (safe_name, resolved_mime, binary_data, len(binary_data)),
        )

    return {"success": True, "url": f"/uploads/{safe_name}", "filename": safe_name}


# --- Auth & Users ---
@app.get("/api/users/{user_id}")
def get_user(user_id: int):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT id, name, email, role, pix_key, is_verified, verification_status, provider, avatar,
                   bio, city, phone, cadastur, languages, specialties, created_at
            FROM users WHERE id = %s
            """,
            (user_id,),
        )
        user = cur.fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="Usuário não encontrado")
        return user


def _is_safe_avatar_url(value: Optional[str]) -> bool:
    if value is None:
        return True
    trimmed = value.strip()
    if not trimmed:
        return True
    return bool(re.match(r"^(/uploads/[a-zA-Z0-9._-]+|https?://)", trimmed, re.I))


@app.put("/api/users/{user_id}")
def update_user(
    user_id: int,
    body: UserUpdateRequest,
    authorization: Optional[str] = Header(default=None),
):
    caller_token: Optional[Dict[str, Any]] = None
    if authorization and authorization.startswith("Bearer "):
        caller_token = verify_auth_token(authorization[7:].strip())
        if not caller_token or (caller_token.get("role") != "admin" and int(caller_token.get("id", -1)) != user_id):
            raise HTTPException(status_code=403, detail="Você não tem permissão para editar este perfil.")

    if body.name is not None and not body.name.strip():
        raise HTTPException(status_code=400, detail="O nome não pode ficar em branco.")
    if body.avatar is not None and not _is_safe_avatar_url(body.avatar):
        raise HTTPException(status_code=400, detail="URL da foto de perfil inválida. Use um envio direto ou link http(s).")

    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM users WHERE id = %s", (user_id,))
        current = cur.fetchone()
        if not current:
            raise HTTPException(status_code=404, detail="Usuário não encontrado")

        next_password = current["password"]
        if body.new_password:
            if len(body.new_password) < 6 or len(body.new_password) > 128:
                raise HTTPException(status_code=400, detail="A nova senha deve ter entre 6 e 128 caracteres.")
            if not (caller_token and caller_token.get("role") == "admin"):
                if not body.current_password or not _verify_user_password(body.current_password, current.get("password")):
                    raise HTTPException(status_code=401, detail="Senha atual incorreta.")
            next_password = _hash_passcode_scrypt(body.new_password)

        cur.execute(
            """
            UPDATE users
            SET name = %s, pix_key = %s, avatar = %s, bio = %s, city = %s, phone = %s, cadastur = %s, languages = %s, specialties = %s, password = %s
            WHERE id = %s
            RETURNING id, name, email, role, pix_key, is_verified, verification_status, provider, avatar,
                      bio, city, phone, cadastur, languages, specialties, created_at
            """,
            (
                body.name.strip() if body.name is not None else current["name"],
                body.pix_key if body.pix_key is not None else current["pix_key"],
                body.avatar.strip() if body.avatar is not None else current["avatar"],
                body.bio if body.bio is not None else current.get("bio"),
                body.city if body.city is not None else current.get("city"),
                body.phone if body.phone is not None else current.get("phone"),
                body.cadastur if body.cadastur is not None else current.get("cadastur"),
                body.languages if body.languages is not None else current.get("languages"),
                body.specialties if body.specialties is not None else current.get("specialties"),
                next_password,
                user_id,
            ),
        )
        return cur.fetchone()


SAFE_USER_RETURNING = (
    "id, name, email, role, pix_key, is_verified, verification_status, verification_docs, "
    "provider, avatar, bio, city, phone, cadastur, languages, specialties, created_at"
)

EMAIL_REGEX = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")
SMTP_HOST_REGEX = re.compile(r"^[a-zA-Z0-9.-]{3,253}$")
ALLOWED_RECIPIENT_TYPES = {"traveler", "guide", "admin", "partner", "general"}
AUTH_SECRET = os.getenv("SESSION_SECRET") or secrets.token_hex(32)


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def sign_auth_token(user: Dict[str, Any]) -> str:
    payload = {
        "id": int(user["id"]),
        "email": str(user["email"]),
        "role": str(user["role"]),
        "exp": int((time.time() + 86400) * 1000),
    }
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = _b64url_encode(hmac.new(AUTH_SECRET.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest())
    return f"{payload_b64}.{sig}"


def verify_auth_token(token: Optional[str]) -> Optional[Dict[str, Any]]:
    if not token or "." not in token:
        return None
    parts = token.split(".", 1)
    if len(parts) != 2:
        return None
    payload_b64, sig = parts
    expected_sig = _b64url_encode(
        hmac.new(AUTH_SECRET.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
    )
    if not hmac.compare_digest(sig, expected_sig):
        return None
    try:
        decoded = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if not isinstance(decoded, dict) or time.time() * 1000 > float(decoded.get("exp", 0)):
            return None
        return decoded
    except Exception:
        return None


def require_admin(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    token = authorization[7:].strip() if authorization and authorization.startswith("Bearer ") else None
    verified = verify_auth_token(token)
    if not verified or verified.get("role") != "admin":
        raise HTTPException(
            status_code=401,
            detail="Sessão administrativa não autenticada. Confirme sua senha de administrador.",
        )
    return verified


def _sanitize_header(value: str) -> str:
    return re.sub(r"[\r\n]+", " ", value or "").strip()


def _is_valid_smtp_host(host: str) -> bool:
    clean = (host or "").strip()
    if not clean or clean.isdigit():
        return False
    return (
        bool(SMTP_HOST_REGEX.match(clean))
        and not clean.startswith(".")
        and not clean.endswith(".")
        and ("." in clean or clean.lower() == "localhost")
    )


_gate_attempts: Dict[str, Dict[str, float]] = {}


def _get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _is_gate_rate_limited(ip: str) -> bool:
    now = time.time()
    rec = _gate_attempts.get(ip)
    if not rec:
        return False
    if now > rec["reset_at"]:
        _gate_attempts.pop(ip, None)
        return False
    return rec["count"] >= 8


def _record_gate_failure(ip: str) -> None:
    now = time.time()
    rec = _gate_attempts.get(ip)
    if not rec or now > rec["reset_at"]:
        _gate_attempts[ip] = {"count": 1, "reset_at": now + 900}
    else:
        rec["count"] += 1


def _hash_passcode_scrypt(passcode: str) -> str:
    salt = secrets.token_hex(16)
    derived = hashlib.scrypt(passcode.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1, dklen=64).hex()
    return f"{salt}:{derived}"


def _verify_passcode_scrypt(passcode: str, stored_hash: str) -> bool:
    if ":" not in stored_hash:
        return False
    salt, hash_hex = stored_hash.split(":", 1)
    if not salt or not hash_hex:
        return False
    try:
        derived = hashlib.scrypt(passcode.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1, dklen=64)
        stored_bytes = bytes.fromhex(hash_hex)
        return hmac.compare_digest(derived, stored_bytes)
    except Exception:
        return False


def _compare_secret_constant_time(candidate: str, expected: str) -> bool:
    digest_a = hashlib.sha256(candidate.encode("utf-8")).digest()
    digest_b = hashlib.sha256(expected.encode("utf-8")).digest()
    return hmac.compare_digest(digest_a, digest_b)


def _sign_gate_token() -> str:
    payload = {"scope": "admin_gate", "exp": int((time.time() + 43200) * 1000)}
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = _b64url_encode(
        hmac.new(AUTH_SECRET.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
    )
    return f"{payload_b64}.{sig}"


def _verify_gate_token(token: Optional[str]) -> bool:
    if not token or "." not in token:
        return False
    payload_b64, sig = token.split(".", 1)
    expected_sig = _b64url_encode(
        hmac.new(AUTH_SECRET.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
    )
    if not hmac.compare_digest(sig, expected_sig):
        return False
    try:
        decoded = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        return isinstance(decoded, dict) and decoded.get("scope") == "admin_gate" and time.time() * 1000 <= float(decoded.get("exp", 0))
    except Exception:
        return False


_SCRYPT_HASH_RE = re.compile(r"^[0-9a-f]{32}:[0-9a-f]{128}$", re.IGNORECASE)


def _is_scrypt_hash(value: Optional[str]) -> bool:
    return bool(value and isinstance(value, str) and _SCRYPT_HASH_RE.match(value.strip()))


def _verify_user_password(candidate: str, stored: Optional[str]) -> bool:
    if not candidate or not stored or not isinstance(stored, str):
        return False
    if _is_scrypt_hash(stored):
        return _verify_passcode_scrypt(candidate, stored.strip())
    return _compare_secret_constant_time(candidate, stored)


def require_gate_token(x_admin_gate_token: Optional[str] = Header(default=None)) -> bool:
    if not _verify_gate_token(x_admin_gate_token):
        raise HTTPException(
            status_code=401,
            detail="Desbloqueie primeiro a senha do acesso restrito antes de configurar a conta de administrador.",
        )
    return True


def _get_admin_gate_state() -> Dict[str, Any]:
    env_pass = (os.getenv("ADMIN_ACCESS_PASSCODE") or "").strip()
    if env_pass:
        return {"has_passcode": True, "source": "env", "env_pass": env_pass, "db_hash": ""}
    try:
        with get_cursor() as cur:
            cur.execute("SELECT passcode_hash FROM admin_gate_settings WHERE id = 1")
            row = cur.fetchone()
            db_hash = (row["passcode_hash"] or "").strip() if row else ""
            if db_hash:
                return {"has_passcode": True, "source": "database", "env_pass": "", "db_hash": db_hash}
    except Exception:
        pass
    return {"has_passcode": False, "source": "unclaimed", "env_pass": "", "db_hash": ""}


def _is_allowed_app_origin(origin: str) -> bool:
    try:
        parsed = urllib.parse.urlparse(origin)
        host = (parsed.hostname or "").lower()
        if parsed.scheme == "https" and (
            host == "travelsguide.com.br"
            or host.endswith(".travelsguide.com.br")
            or host.endswith(".run.app")
            or host.endswith(".vercel.app")
        ):
            return True
        if parsed.scheme in {"http", "https"} and host in {"localhost", "127.0.0.1"}:
            return True
        env_url = (os.getenv("APP_URL") or "").strip()
        if env_url and env_url != "MY_APP_URL":
            env_parsed = urllib.parse.urlparse(env_url)
            if parsed.scheme == env_parsed.scheme and parsed.netloc == env_parsed.netloc:
                return True
        return False
    except Exception:
        return False


def _resolve_app_origin(request: Request, requested_origin: Optional[str] = None) -> str:
    env_url = (os.getenv("APP_URL") or "").strip()
    if env_url and env_url != "MY_APP_URL":
        try:
            p = urllib.parse.urlparse(env_url)
            if p.scheme and p.netloc:
                return f"{p.scheme}://{p.netloc}"
        except Exception:
            pass
    if requested_origin and _is_allowed_app_origin(requested_origin):
        p = urllib.parse.urlparse(requested_origin)
        return f"{p.scheme}://{p.netloc}"
    proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "https").split(",")[0].strip()
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
    candidate = f"{proto}://{host}"
    if _is_allowed_app_origin(candidate):
        return candidate
    return "http://localhost:3000"


def _sign_oauth_state(role: str, redirect_uri: str, origin: str) -> str:
    payload = {
        "nonce": secrets.token_hex(16),
        "role": "guide" if role == "guide" else "traveler",
        "redirectUri": redirect_uri,
        "origin": origin,
        "exp": int((time.time() + 600) * 1000),
    }
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = _b64url_encode(
        hmac.new(AUTH_SECRET.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
    )
    return f"{payload_b64}.{sig}"


def _verify_oauth_state(state: Optional[str]) -> Optional[Dict[str, Any]]:
    if not state or "." not in state:
        return None
    payload_b64, sig = state.split(".", 1)
    expected_sig = _b64url_encode(
        hmac.new(AUTH_SECRET.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
    )
    if not hmac.compare_digest(sig, expected_sig):
        return None
    try:
        decoded = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if not isinstance(decoded, dict) or time.time() * 1000 > float(decoded.get("exp", 0)):
            return None
        return decoded
    except Exception:
        return None


def _serialize_script_json(data: Dict[str, Any]) -> str:
    return (
        json.dumps(data, default=str)
        .replace("<", "\\u003c")
        .replace(">", "\\u003e")
        .replace("&", "\\u0026")
    )


def _normalize_smtp_password(raw_pass: str, host: str) -> str:
    trimmed = (raw_pass or "").strip()
    if "gmail" in host.lower():
        compact = re.sub(r"[\s-]+", "", trimmed)
        if re.fullmatch(r"[a-z0-9]{16}", compact, flags=re.IGNORECASE):
            return compact
    return raw_pass


def _read_dotenv_fallback() -> Dict[str, str]:
    merged: Dict[str, str] = {}
    try:
        from dotenv import dotenv_values
    except ImportError:
        dotenv_values = None

    base_dir = Path(__file__).resolve().parent
    for env_path in (base_dir / ".env", base_dir.parent / ".env"):
        if not env_path.is_file():
            continue
        if dotenv_values is not None:
            for k, v in dotenv_values(env_path).items():
                if k and isinstance(v, str) and v.strip() != "":
                    merged[k] = v
        else:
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
                        merged[key] = val
            except OSError:
                pass
    return merged


def _parse_valid_smtp_port(raw: Any) -> int:
    try:
        val = int(str(raw or "").strip())
        return val if 1 <= val <= 65535 else 0
    except (ValueError, TypeError):
        return 0


def _is_smtp_placeholder(val: str) -> bool:
    lower = (val or "").strip().lower()
    return not lower or "seu-email@" in lower or lower in {"my_smtp_pass", "changeme"}


def get_effective_smtp_config() -> Dict[str, Any]:
    row = None
    try:
        with get_cursor() as cur:
            cur.execute("SELECT * FROM smtp_settings WHERE id = 1")
            row = cur.fetchone()
    except Exception:
        row = None

    file_env = _read_dotenv_fallback()
    raw_rt_host = (os.getenv("SMTP_HOST") or "").strip()
    raw_rt_port = (os.getenv("SMTP_PORT") or "").strip()
    rt_host = raw_rt_host if _is_valid_smtp_host(raw_rt_host) else (raw_rt_port if _is_valid_smtp_host(raw_rt_port) else "")
    rt_port = _parse_valid_smtp_port(raw_rt_port) or (_parse_valid_smtp_port(raw_rt_host) if not _is_valid_smtp_host(raw_rt_host) else 0)
    raw_rt_user = (os.getenv("SMTP_USER") or "").strip()
    rt_user = raw_rt_user if (not _is_smtp_placeholder(raw_rt_user) and "@" in raw_rt_user) else ""
    raw_rt_pass = os.getenv("SMTP_PASS") or ""
    rt_pass = raw_rt_pass if not _is_smtp_placeholder(raw_rt_pass) else ""
    raw_rt_from = (os.getenv("SMTP_FROM") or "").strip()
    rt_from = raw_rt_from if (not _is_smtp_placeholder(raw_rt_from) and "@" in raw_rt_from) else ""

    raw_fl_host = (file_env.get("SMTP_HOST") or "").strip()
    fl_host = raw_fl_host if _is_valid_smtp_host(raw_fl_host) else ""
    fl_port = _parse_valid_smtp_port(file_env.get("SMTP_PORT"))
    raw_fl_user = (file_env.get("SMTP_USER") or "").strip()
    fl_user = raw_fl_user if (not _is_smtp_placeholder(raw_fl_user) and "@" in raw_fl_user) else ""
    raw_fl_pass = file_env.get("SMTP_PASS") or ""
    fl_pass = raw_fl_pass if not _is_smtp_placeholder(raw_fl_pass) else ""
    raw_fl_from = (file_env.get("SMTP_FROM") or "").strip()
    fl_from = raw_fl_from if (not _is_smtp_placeholder(raw_fl_from) and "@" in raw_fl_from) else ""

    explicit_env_host = rt_host or fl_host
    explicit_env_port = rt_port or fl_port
    explicit_env_user = rt_user or fl_user
    env_pass = rt_pass or fl_pass
    explicit_env_from = rt_from or fl_from

    raw_db_host = ((row or {}).get("smtp_host") or "").strip()
    db_host = raw_db_host if _is_valid_smtp_host(raw_db_host) else ""
    raw_db_user = ((row or {}).get("smtp_user") or "").strip()
    db_user = raw_db_user if (not _is_smtp_placeholder(raw_db_user) and "@" in raw_db_user) else ""
    db_pass = (row or {}).get("smtp_pass") or ""
    raw_db_from = ((row or {}).get("smtp_from") or "").strip()
    db_from = raw_db_from if (not _is_smtp_placeholder(raw_db_from) and "@" in raw_db_from) else ""

    using_runtime_env = bool(rt_pass)
    using_env_credentials = using_runtime_env or ((not db_pass) and bool(env_pass))
    host = (explicit_env_host if using_env_credentials and explicit_env_host else "") or db_host or explicit_env_host or "smtp.gmail.com"
    db_port = _parse_valid_smtp_port(row.get("smtp_port") if row else 0)
    port = explicit_env_port if (using_env_credentials and explicit_env_port) else (db_port or explicit_env_port or 587)
    secure = True if port == 465 else (False if port == 587 else (bool(int(row["smtp_secure"])) if row is not None else False))
    user = (explicit_env_user if using_env_credentials and explicit_env_user else "") or db_user or explicit_env_user or "lucasdias20032002@gmail.com"
    raw_password = rt_pass or db_pass or env_pass
    password = _normalize_smtp_password(raw_password, host) if raw_password else ""
    from_addr = (
        (explicit_env_from if using_env_credentials and explicit_env_from else "")
        or (f"travelSguide <{user}>" if using_env_credentials and explicit_env_user else "")
        or db_from
        or explicit_env_from
        or f"travelSguide <{user}>"
    )
    if "@" not in from_addr:
        from_addr = f"travelSguide <{user}>"
    is_enabled = bool(int(row["is_enabled"])) if row is not None else True
    password_source = "env" if rt_pass else ("database" if db_pass else ("env" if env_pass else "none"))
    updated_at = row["updated_at"].isoformat() if row and row.get("updated_at") else None

    return {
        "host": host,
        "port": port,
        "secure": secure,
        "user": user,
        "pass": password,
        "from": from_addr,
        "is_enabled": is_enabled,
        "password_source": password_source,
        "updated_at": updated_at,
    }


def _send_smtp_message_with_fallback(cfg: Dict[str, Any], msg: EmailMessage) -> None:
    tls_ctx = ssl.create_default_context()
    ports = [int(cfg["port"])]
    if ports[0] == 587:
        ports.append(465)
    elif ports[0] == 465:
        ports.append(587)

    last_err: Optional[Exception] = None
    for idx, port in enumerate(ports):
        try:
            use_ssl = port == 465 or (port != 587 and bool(cfg["secure"]))
            if use_ssl:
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
            return
        except smtplib.SMTPAuthenticationError:
            raise
        except Exception as err:
            last_err = err
            if idx + 1 >= len(ports):
                raise last_err


def dispatch_tracked_email(
    user_id: Optional[int],
    recipient_email: str,
    recipient_name: str,
    email_type: str,
    subject: str,
    text_body: str,
    html_body: str,
) -> Dict[str, Any]:
    clean_email = _sanitize_header(recipient_email)
    clean_name = _sanitize_header(recipient_name or clean_email.split("@")[0] or "Usuário")
    clean_subject = _sanitize_header(subject)
    cfg = get_effective_smtp_config()

    status = "pending_smtp"
    message_id: Optional[str] = None
    error_msg: Optional[str] = None

    if not cfg["is_enabled"]:
        status = "pending_smtp"
        error_msg = "Disparo SMTP desativado nas configurações do administrador."
    elif cfg["pass"]:
        try:
            msg = EmailMessage()
            msg["Subject"] = clean_subject
            msg["From"] = _sanitize_header(cfg["from"])
            msg["To"] = clean_email
            msg.set_content(text_body)
            msg.add_alternative(html_body, subtype="html")

            _send_smtp_message_with_fallback(cfg, msg)
            status = "sent"
            message_id = msg.get("Message-ID")
        except Exception as err:
            status = "failed"
            error_msg = str(err)
            print(f"Erro ao enviar e-mail ({email_type}) para {clean_email}: {err}")
    else:
        error_msg = "Senha SMTP não configurada no painel ou nas variáveis de ambiente."

    log_id: Optional[int] = None
    try:
        with get_cursor(commit=True) as cur:
            cur.execute(
                """
                INSERT INTO email_logs (user_id, recipient_email, recipient_name, email_type, subject, status, provider_message_id, error_message)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id
                """,
                (user_id, clean_email, clean_name, email_type, clean_subject, status, message_id, error_msg),
            )
            row = cur.fetchone()
            log_id = row["id"] if row else None
    except Exception as log_err:
        print(f"Erro ao registrar log de e-mail no Neon: {log_err}")

    return {
        "sent": status == "sent",
        "status": status,
        "log_id": log_id,
        "recipient_email": clean_email,
        "error_message": error_msg,
        "message": (
            f"E-mail enviado com sucesso para {clean_email}."
            if status == "sent"
            else (error_msg or f"E-mail registrado na fila para {clean_email}.")
        ),
    }


def send_welcome_email(user_id: Optional[int], name: str, email: str, role: str) -> Dict[str, Any]:
    clean_email = _sanitize_header(email)
    clean_name = _sanitize_header(name or clean_email.split("@")[0] or "Viajante")
    safe_name_html = html.escape(clean_name)
    safe_email_html = html.escape(clean_email)
    is_guide = role == "guide"
    role_label = "Guia Credenciado" if is_guide else ("Administrador" if role == "admin" else "Viajante")
    app_url = (os.getenv("APP_URL") or "https://travelsguide.com.br").rstrip("/")
    safe_app_url = html.escape(app_url)
    target_path = "/my-tours" if is_guide else ("/admin" if role == "admin" else "/tours")
    cta_text = "Acessar Painel do Guia" if is_guide else ("Acessar Painel Admin" if role == "admin" else "Explorar Passeios")
    subject = f"Bem-vindo(a) à travelSguide, {clean_name}!"

    text_body = "\n".join(
        [
            f"Olá, {clean_name}!",
            "",
            f"Sua conta ({role_label}) foi criada com sucesso na plataforma travelSguide.",
            (
                "Acesse o Painel do Guia para completar seu perfil (Cadastur, Chave Pix, cidade e biografia) "
                "e cadastrar seus passeios com roteiro, fotos e rotas no mapa."
                if is_guide
                else "Agora você pode explorar passeios locais, verificar itinerários completos, "
                "conversar diretamente com os guias pelo chat e fazer reservas com pagamento Pix."
            ),
            "",
            f"Acesse: {app_url}{target_path}",
            "",
            "Equipe travelSguide",
        ]
    )

    role_paragraph = (
        "Como <strong>Guia Parceiro</strong>, você já pode acessar sua área administrativa para configurar "
        "sua chave Pix, Cadastur, biografia e cadastrar passeios com fotos, etapas do roteiro e rotas no mapa."
        if is_guide
        else "Como <strong>Viajante</strong>, você já pode explorar destinos brasileiros, tirar dúvidas em tempo real "
        "com os guias pelo chat e reservar suas experiências com segurança via Pix."
    )

    html_body = f"""
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
        <div style="background: #2563eb; padding: 28px 32px; color: #ffffff;">
          <p style="margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.85;">travelSguide</p>
          <h1 style="margin: 0; font-size: 22px; font-weight: 700;">Bem-vindo(a), {safe_name_html}!</h1>
        </div>
        <div style="padding: 28px 32px; color: #18181b; line-height: 1.6; font-size: 15px;">
          <p style="margin-top: 0;">Seu cadastro na plataforma <strong>travelSguide</strong> foi confirmado com sucesso.</p>
          <div style="background: #f4f4f5; border-radius: 12px; padding: 16px 20px; margin: 20px 0; font-size: 14px;">
            <p style="margin: 0 0 6px;"><strong>Nome:</strong> {safe_name_html}</p>
            <p style="margin: 0 0 6px;"><strong>E-mail:</strong> {safe_email_html}</p>
            <p style="margin: 0;"><strong>Perfil:</strong> {role_label}</p>
          </div>
          <p>{role_paragraph}</p>
          <div style="margin: 28px 0 12px;">
            <a href="{safe_app_url}{target_path}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 24px; border-radius: 10px; font-size: 14px;">
              {cta_text}
            </a>
          </div>
          <hr style="border: 0; border-top: 1px solid #e4e4e7; margin: 24px 0;">
          <p style="margin: 0; font-size: 12px; color: #71717a;">
            Precisa de ajuda? Fale conosco em contato.softdesk@gmail.com.
          </p>
        </div>
      </div>
    """

    res = dispatch_tracked_email(
        user_id=user_id,
        recipient_email=clean_email,
        recipient_name=clean_name,
        email_type="welcome",
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )
    return {
        "sent": res["sent"],
        "status": res["status"],
        "log_id": res["log_id"],
        "recipient_email": res["recipient_email"],
        "message": (
            f"E-mail de boas-vindas enviado para {clean_email}."
            if res["sent"]
            else f"Cadastro confirmado! E-mail de boas-vindas registrado para {clean_email}."
        ),
    }


@app.post("/api/login")
def login(body: LoginRequest):
    clean_email = (body.email or "").strip().lower()
    clean_pass = body.password or ""
    if not clean_email or not clean_pass:
        raise HTTPException(status_code=400, detail="Informe e-mail e senha.")
    with get_cursor() as cur:
        cur.execute(
            f"SELECT {SAFE_USER_RETURNING}, password FROM users WHERE LOWER(email) = %s LIMIT 1",
            (clean_email,),
        )
        row = cur.fetchone()
        if not row or not _verify_user_password(clean_pass, row.get("password")):
            raise HTTPException(status_code=401, detail="E-mail ou senha incorretos.")
        user_dict = {k: v for k, v in dict(row).items() if k != "password"}
        user_dict["auth_token"] = sign_auth_token(user_dict)
        return user_dict


@app.post("/api/admin/verify-session")
def admin_verify_session(body: LoginRequest):
    clean_email = (body.email or "").strip().lower()
    clean_pass = body.password or ""
    if not clean_email or not clean_pass:
        raise HTTPException(status_code=400, detail="Informe o e-mail e a senha do administrador.")
    with get_cursor(commit=True) as cur:
        cur.execute(
            f"SELECT {SAFE_USER_RETURNING}, password FROM users WHERE LOWER(email) = %s LIMIT 1",
            (clean_email,),
        )
        row = cur.fetchone()
        if not row or not _verify_user_password(clean_pass, row.get("password")):
            raise HTTPException(status_code=401, detail="Credenciais de administrador inválidas. Verifique o e-mail e a senha.")
        if row.get("role") != "admin":
            raise HTTPException(
                status_code=403,
                detail="Esta conta não possui perfil de administrador. Use a aba 'Configurar Admin' para vinculá-la.",
            )
        if not _is_scrypt_hash(row.get("password")):
            upgraded = _hash_passcode_scrypt(clean_pass)
            cur.execute("UPDATE users SET password = %s WHERE id = %s", (upgraded, row["id"]))
        admin_dict = {k: v for k, v in dict(row).items() if k != "password"}
        admin_dict["auth_token"] = sign_auth_token(admin_dict)
        return admin_dict


@app.post("/api/register")
def register(body: RegisterRequest):
    clean_name = (body.name or "").strip()
    clean_email = (body.email or "").strip().lower()
    clean_password = body.password or ""
    safe_role = "guide" if body.role == "guide" else "traveler"

    if not clean_name or not clean_email or not clean_password:
        raise HTTPException(status_code=400, detail="Nome, e-mail e senha são obrigatórios.")
    if not EMAIL_REGEX.match(clean_email):
        raise HTTPException(status_code=400, detail="Informe um endereço de e-mail válido.")

    try:
        hashed_password = _hash_passcode_scrypt(clean_password)
        with get_cursor(commit=True) as cur:
            cur.execute(
                f"""
                INSERT INTO users (name, email, password, role)
                VALUES (%s, %s, %s, %s)
                RETURNING {SAFE_USER_RETURNING}
                """,
                (clean_name, clean_email, hashed_password, safe_role),
            )
            user = dict(cur.fetchone())
    except pg_errors.UniqueViolation:
        raise HTTPException(status_code=400, detail="E-mail já cadastrado na plataforma.")

    email_notification = send_welcome_email(user["id"], user["name"], user["email"], user["role"])
    return {**user, "email_notification": email_notification}


@app.post("/api/auth/social")
def social_auth(body: SocialAuthRequest):
    clean_email = (body.email or "").strip().lower()
    if not clean_email or not EMAIL_REGEX.match(clean_email):
        raise HTTPException(status_code=400, detail="E-mail válido é obrigatório para autenticação")
    safe_provider = body.provider if body.provider in {"google", "apple", "facebook", "social"} else "social"

    with get_cursor(commit=True) as cur:
        cur.execute(f"SELECT {SAFE_USER_RETURNING} FROM users WHERE LOWER(email) = %s", (clean_email,))
        existing = cur.fetchone()
        if existing:
            user = dict(existing)
            if (body.avatar and not user.get("avatar")) or not user.get("provider"):
                cur.execute(
                    f"""
                    UPDATE users
                    SET avatar = COALESCE(NULLIF(avatar, ''), %s),
                        provider = COALESCE(NULLIF(provider, ''), %s)
                    WHERE id = %s
                    RETURNING {SAFE_USER_RETURNING}
                    """,
                    (body.avatar or "", safe_provider, user["id"]),
                )
                user = dict(cur.fetchone())
            if user.get("role") == "admin":
                user["auth_token"] = sign_auth_token(user)
            return user

        user_name = (body.name or "").strip() or clean_email.split("@")[0]
        safe_role = "guide" if body.role == "guide" else "traveler"
        dummy_password = f"oauth_{safe_provider}_{secrets.token_hex(20)}"
        cur.execute(
            f"""
            INSERT INTO users (name, email, password, role, provider, avatar)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING {SAFE_USER_RETURNING}
            """,
            (user_name, clean_email, dummy_password, safe_role, safe_provider, body.avatar or ""),
        )
        new_user = dict(cur.fetchone())

    email_notification = send_welcome_email(new_user["id"], new_user["name"], new_user["email"], new_user["role"])
    return {**new_user, "email_notification": email_notification}


@app.get("/api/auth/facebook/url")
def facebook_auth_url(request: Request, role: str = "traveler", origin: Optional[str] = None):
    app_id = (os.getenv("FACEBOOK_APP_ID") or "").strip()
    app_secret = (os.getenv("FACEBOOK_APP_SECRET") or "").strip()
    safe_role = "guide" if role == "guide" else "traveler"
    app_origin = _resolve_app_origin(request, origin)
    redirect_uri = f"{app_origin}/auth/facebook/callback"

    if not app_id or not app_secret:
        return {"configured": False, "redirect_uri": redirect_uri}

    state = _sign_oauth_state(safe_role, redirect_uri, app_origin)
    params = urllib.parse.urlencode(
        {
            "client_id": app_id,
            "redirect_uri": redirect_uri,
            "state": state,
            "scope": "email,public_profile",
            "response_type": "code",
        }
    )
    return {
        "configured": True,
        "url": f"https://www.facebook.com/v20.0/dialog/oauth?{params}",
        "redirect_uri": redirect_uri,
    }


def _render_facebook_popup_result(payload: Dict[str, Any], message: str) -> HTMLResponse:
    safe_json = _serialize_script_json(payload)
    safe_msg = html.escape(message)
    return HTMLResponse(
        content=f"""<!doctype html>
<html lang="pt-BR">
  <head><meta charset="utf-8"><title>Facebook Login · travelSguide</title></head>
  <body style="font-family: sans-serif; padding: 32px; text-align: center; color: #18181b;">
    <p>{safe_msg}</p>
    <script>
      (function () {{
        var payload = {safe_json};
        if (window.opener) {{
          window.opener.postMessage(payload, '*');
          window.close();
        }} else {{
          window.location.href = '/';
        }}
      }})();
    </script>
  </body>
</html>"""
    )


@app.get("/auth/facebook/callback")
@app.get("/auth/facebook/callback/")
def facebook_oauth_callback(
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    error_description: Optional[str] = None,
):
    if error:
        return _render_facebook_popup_result(
            {"type": "FACEBOOK_OAUTH_ERROR", "error": error_description or "Autenticação cancelada no Facebook."},
            "Autenticação cancelada. Você pode fechar esta janela.",
        )

    verified_state = _verify_oauth_state(state)
    if not code or not verified_state:
        return _render_facebook_popup_result(
            {"type": "FACEBOOK_OAUTH_ERROR", "error": "Sessão OAuth inválida ou expirada. Tente novamente."},
            "Sessão expirada. Feche esta janela e tente novamente.",
        )

    app_id = (os.getenv("FACEBOOK_APP_ID") or "").strip()
    app_secret = (os.getenv("FACEBOOK_APP_SECRET") or "").strip()
    if not app_id or not app_secret:
        return _render_facebook_popup_result(
            {"type": "FACEBOOK_OAUTH_ERROR", "error": "Credenciais do aplicativo Facebook não configuradas no servidor."},
            "Integração Facebook não configurada no servidor.",
        )

    try:
        token_params = urllib.parse.urlencode(
            {
                "client_id": app_id,
                "redirect_uri": verified_state["redirectUri"],
                "client_secret": app_secret,
                "code": code,
            }
        )
        token_req = urllib.request.Request(
            f"https://graph.facebook.com/v20.0/oauth/access_token?{token_params}",
            method="GET",
        )
        with urllib.request.urlopen(token_req, timeout=15) as resp:
            token_data = json.loads(resp.read().decode("utf-8"))

        access_token = token_data.get("access_token")
        if not access_token:
            return _render_facebook_popup_result(
                {"type": "FACEBOOK_OAUTH_ERROR", "error": "Falha ao obter token de acesso do Facebook."},
                "Não foi possível concluir a autenticação com o Facebook.",
            )

        profile_req = urllib.request.Request(
            "https://graph.facebook.com/v20.0/me?fields=id,name,email,picture.type(large)",
            headers={"Authorization": f"Bearer {access_token}"},
            method="GET",
        )
        with urllib.request.urlopen(profile_req, timeout=15) as resp:
            profile = json.loads(resp.read().decode("utf-8"))

        fb_email = (profile.get("email") or "").strip().lower()
        if not fb_email or not EMAIL_REGEX.match(fb_email):
            return _render_facebook_popup_result(
                {
                    "type": "FACEBOOK_OAUTH_ERROR",
                    "error": "Sua conta do Facebook não forneceu um e-mail válido. Autorize o compartilhamento de e-mail ou utilize outro método.",
                },
                "E-mail não compartilhado pelo Facebook.",
            )

        fb_name = (profile.get("name") or "").strip() or fb_email.split("@")[0]
        fb_avatar = (((profile.get("picture") or {}).get("data") or {}).get("url")) or ""
        safe_role = "guide" if verified_state.get("role") == "guide" else "traveler"
        email_notification = None

        with get_cursor(commit=True) as cur:
            cur.execute(f"SELECT {SAFE_USER_RETURNING} FROM users WHERE LOWER(email) = %s", (fb_email,))
            existing = cur.fetchone()
            if existing:
                connected_user = dict(existing)
                if (fb_avatar and not connected_user.get("avatar")) or not connected_user.get("provider"):
                    cur.execute(
                        f"""
                        UPDATE users
                        SET avatar = COALESCE(NULLIF(avatar, ''), %s),
                            provider = COALESCE(NULLIF(provider, ''), 'facebook')
                        WHERE id = %s
                        RETURNING {SAFE_USER_RETURNING}
                        """,
                        (fb_avatar, connected_user["id"]),
                    )
                    connected_user = dict(cur.fetchone())
            else:
                dummy_password = f"oauth_facebook_{secrets.token_hex(24)}"
                cur.execute(
                    f"""
                    INSERT INTO users (name, email, password, role, provider, avatar)
                    VALUES (%s, %s, %s, %s, 'facebook', %s)
                    RETURNING {SAFE_USER_RETURNING}
                    """,
                    (fb_name, fb_email, dummy_password, safe_role, fb_avatar),
                )
                connected_user = dict(cur.fetchone())
                email_notification = send_welcome_email(
                    connected_user["id"], connected_user["name"], connected_user["email"], connected_user["role"]
                )

        return _render_facebook_popup_result(
            {"type": "FACEBOOK_OAUTH_SUCCESS", "user": connected_user, "email_notification": email_notification},
            "Conta Facebook conectada com sucesso! Redirecionando...",
        )
    except Exception as err:
        print(f"Erro no callback Facebook OAuth: {err}")
        return _render_facebook_popup_result(
            {"type": "FACEBOOK_OAUTH_ERROR", "error": "Erro interno ao conectar conta do Facebook."},
            "Erro interno ao processar autenticação.",
        )


# --- Tours ---
def _serialize_tour(row: Dict[str, Any]) -> Dict[str, Any]:
    row["price"] = float(row["price"])
    row["rating"] = float(row.get("rating") or 0)
    row["review_count"] = int(row.get("review_count") or 0)
    return row


@app.get("/api/tours")
def list_tours():
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT
                tours.*,
                users.name AS guide_name,
                users.is_verified,
                users.pix_key AS guide_pix_key,
                users.avatar AS guide_avatar,
                users.cadastur AS guide_cadastur,
                users.city AS guide_city,
                COALESCE(ROUND(AVG(reviews.rating)::numeric, 1), 0)::float AS rating,
                COUNT(reviews.id)::int AS review_count
            FROM tours
            JOIN users ON tours.guide_id = users.id
            LEFT JOIN reviews ON tours.id = reviews.tour_id
            GROUP BY tours.id, users.name, users.is_verified, users.pix_key, users.avatar, users.cadastur, users.city
            ORDER BY tours.id DESC
            """
        )
        return [_serialize_tour(dict(r)) for r in cur.fetchall()]


@app.get("/api/tours/{tour_id}")
def get_tour(tour_id: int):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT
                tours.*,
                users.name AS guide_name,
                users.is_verified,
                users.pix_key AS guide_pix_key,
                users.avatar AS guide_avatar,
                users.cadastur AS guide_cadastur,
                users.city AS guide_city,
                COALESCE(ROUND(AVG(reviews.rating)::numeric, 1), 0)::float AS rating,
                COUNT(reviews.id)::int AS review_count
            FROM tours
            JOIN users ON tours.guide_id = users.id
            LEFT JOIN reviews ON tours.id = reviews.tour_id
            WHERE tours.id = %s
            GROUP BY tours.id, users.name, users.is_verified, users.pix_key, users.avatar, users.cadastur, users.city
            """,
            (tour_id,),
        )
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Passeio não encontrado")
        return _serialize_tour(dict(row))


@app.post("/api/tours", status_code=201)
def create_tour(body: TourCreateRequest):
    default_img = (
        body.image_url.strip()
        if body.image_url and body.image_url.strip()
        else "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80"
    )
    tour_address = body.address.strip() if body.address and body.address.strip() else body.location
    itinerary_obj = (
        body.itinerary_details
        if isinstance(body.itinerary_details, dict)
        else (json.loads(body.itinerary_details) if isinstance(body.itinerary_details, str) and body.itinerary_details.strip().startswith("{") else {})
    )
    serialized_itinerary = (
        body.itinerary_details
        if isinstance(body.itinerary_details, str)
        else json.dumps(body.itinerary_details, ensure_ascii=False)
        if body.itinerary_details is not None
        else None
    )

    resolved_duration = body.duration or itinerary_obj.get("duration")
    resolved_difficulty = body.difficulty or itinerary_obj.get("difficulty")
    resolved_max_group = body.max_group_size if body.max_group_size is not None else itinerary_obj.get("max_group_size")

    with get_cursor(commit=True) as cur:
        cur.execute(
            "SELECT id, name, is_verified, pix_key, avatar, cadastur, city FROM users WHERE id = %s",
            (body.guide_id,),
        )
        guide = cur.fetchone()
        if not guide:
            raise HTTPException(status_code=401, detail="Conta de guia não encontrada. Por favor, faça login novamente.")

        cur.execute(
            """
            INSERT INTO tours (
                guide_id, title, description, price, location, address, lat, lng,
                available_dates, available_times, image_url, category, duration, difficulty,
                max_group_size, tour_languages, cancellation_policy, accessibility_info, itinerary_details
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                guide["id"],
                body.title,
                body.description or "",
                float(body.price),
                body.location,
                tour_address,
                body.lat,
                body.lng,
                body.available_dates or "",
                body.available_times or "",
                default_img,
                body.category,
                resolved_duration,
                resolved_difficulty,
                resolved_max_group,
                body.tour_languages,
                body.cancellation_policy,
                body.accessibility_info,
                serialized_itinerary,
            ),
        )
        created = dict(cur.fetchone())
        created["price"] = float(created["price"])
        created["guide_name"] = guide["name"]
        created["is_verified"] = guide["is_verified"] or 0
        created["guide_pix_key"] = guide.get("pix_key")
        created["guide_avatar"] = guide.get("avatar")
        created["guide_cadastur"] = guide.get("cadastur")
        created["guide_city"] = guide.get("city")
        created["rating"] = 0
        created["review_count"] = 0
        return {"id": created["id"], "tour": created, "message": "Passeio cadastrado com sucesso!"}


@app.put("/api/tours/{tour_id}")
def update_tour(
    tour_id: int,
    body: TourUpdateRequest,
    authorization: Optional[str] = Header(default=None),
):
    token = authorization[7:].strip() if authorization and authorization.startswith("Bearer ") else None
    verified_admin = verify_auth_token(token)
    is_admin_request = bool(verified_admin and verified_admin.get("role") == "admin")

    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM tours WHERE id = %s", (tour_id,))
        tour = cur.fetchone()
        if not tour:
            raise HTTPException(status_code=404, detail="Passeio não encontrado.")

        if not is_admin_request and body.guide_id and int(tour["guide_id"]) != int(body.guide_id):
            raise HTTPException(status_code=403, detail="Você não tem permissão para editar este passeio.")

        next_guide_id = tour["guide_id"]
        if is_admin_request and body.guide_id and int(body.guide_id) != int(tour["guide_id"]):
            cur.execute("SELECT id FROM users WHERE id = %s", (int(body.guide_id),))
            g_row = cur.fetchone()
            if g_row:
                next_guide_id = g_row["id"]

        updated_img = body.image_url.strip() if body.image_url and body.image_url.strip() else tour["image_url"]
        updated_address = body.address if body.address is not None else (tour["address"] or tour["location"])
        if body.itinerary_details is not None:
            updated_itinerary = (
                body.itinerary_details
                if isinstance(body.itinerary_details, str)
                else json.dumps(body.itinerary_details, ensure_ascii=False)
            )
            itinerary_obj = body.itinerary_details if isinstance(body.itinerary_details, dict) else {}
        else:
            updated_itinerary = tour.get("itinerary_details")
            itinerary_obj = {}

        cur.execute(
            """
            UPDATE tours
            SET guide_id = %s, title = %s, description = %s, price = %s, location = %s, address = %s, lat = %s, lng = %s,
                available_dates = %s, available_times = %s, image_url = %s, category = %s, duration = %s,
                difficulty = %s, max_group_size = %s, tour_languages = %s, cancellation_policy = %s,
                accessibility_info = %s, itinerary_details = %s
            WHERE id = %s
            """,
            (
                next_guide_id,
                body.title or tour["title"],
                body.description if body.description is not None else tour["description"],
                float(body.price) if body.price is not None else tour["price"],
                body.location or tour["location"],
                updated_address,
                body.lat if body.lat is not None else tour["lat"],
                body.lng if body.lng is not None else tour["lng"],
                body.available_dates if body.available_dates is not None else tour["available_dates"],
                body.available_times if body.available_times is not None else tour.get("available_times"),
                updated_img,
                body.category if body.category is not None else tour.get("category"),
                body.duration if body.duration is not None else (itinerary_obj.get("duration") or tour.get("duration")),
                body.difficulty if body.difficulty is not None else (itinerary_obj.get("difficulty") or tour.get("difficulty")),
                body.max_group_size if body.max_group_size is not None else (itinerary_obj.get("max_group_size") or tour.get("max_group_size")),
                body.tour_languages if body.tour_languages is not None else tour.get("tour_languages"),
                body.cancellation_policy if body.cancellation_policy is not None else tour.get("cancellation_policy"),
                body.accessibility_info if body.accessibility_info is not None else tour.get("accessibility_info"),
                updated_itinerary,
                tour_id,
            ),
        )

        cur.execute(
            """
            SELECT tours.*, users.name AS guide_name, users.is_verified,
                   users.pix_key AS guide_pix_key, users.avatar AS guide_avatar,
                   users.cadastur AS guide_cadastur, users.city AS guide_city,
                   COALESCE(ROUND(AVG(reviews.rating)::numeric, 1), 0)::float AS rating,
                   COUNT(reviews.id)::int AS review_count
            FROM tours
            LEFT JOIN users ON tours.guide_id = users.id
            LEFT JOIN reviews ON tours.id = reviews.tour_id
            WHERE tours.id = %s
            GROUP BY tours.id, users.name, users.is_verified, users.pix_key, users.avatar, users.cadastur, users.city
            """,
            (tour_id,),
        )
        updated = _serialize_tour(dict(cur.fetchone()))
        return {"success": True, "tour": updated, "message": "Passeio atualizado com sucesso!"}


@app.delete("/api/tours/{tour_id}")
def delete_tour(
    tour_id: int,
    guide_id: Optional[int] = Query(default=None),
    authorization: Optional[str] = Header(default=None),
):
    token = authorization[7:].strip() if authorization and authorization.startswith("Bearer ") else None
    verified_admin = verify_auth_token(token)
    is_admin_request = bool(verified_admin and verified_admin.get("role") == "admin")

    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM tours WHERE id = %s", (tour_id,))
        tour = cur.fetchone()
        if not tour:
            raise HTTPException(status_code=404, detail="Passeio não encontrado.")
        if not is_admin_request and guide_id and int(tour["guide_id"]) != int(guide_id):
            raise HTTPException(status_code=403, detail="Você não tem permissão para excluir este passeio.")
        cur.execute("DELETE FROM tours WHERE id = %s", (tour_id,))
        return {"success": True, "message": "Passeio removido com sucesso!"}


@app.post("/api/tours/{tour_id}/photos")
def add_tour_photo(tour_id: int, body: PhotoUrlRequest):
    photo_url = body.photo_url.strip()
    if not photo_url:
        raise HTTPException(status_code=400, detail="URL da foto é obrigatória")

    with get_cursor(commit=True) as cur:
        cur.execute("SELECT image_url FROM tours WHERE id = %s", (tour_id,))
        tour = cur.fetchone()
        if not tour:
            raise HTTPException(status_code=404, detail="Passeio não encontrado")

        photos = [p.strip() for p in (tour["image_url"] or "").split(",") if p.strip()]
        if photo_url not in photos:
            photos.append(photo_url)
        updated_str = ",".join(photos)
        cur.execute("UPDATE tours SET image_url = %s WHERE id = %s", (updated_str, tour_id))
        return {"success": True, "photos": photos, "image_url": updated_str}


@app.delete("/api/tours/{tour_id}/photos")
def remove_tour_photo(tour_id: int, body: PhotoUrlRequest = Body(...)):
    photo_url = body.photo_url.strip()
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT image_url FROM tours WHERE id = %s", (tour_id,))
        tour = cur.fetchone()
        if not tour:
            raise HTTPException(status_code=404, detail="Passeio não encontrado")

        photos = [p.strip() for p in (tour["image_url"] or "").split(",") if p.strip() and p.strip() != photo_url]
        updated_str = ",".join(photos)
        cur.execute("UPDATE tours SET image_url = %s WHERE id = %s", (updated_str, tour_id))
        return {"success": True, "photos": photos, "image_url": updated_str}


# --- Bookings ---
@app.post("/api/bookings")
def create_booking(body: BookingCreateRequest):
    try:
        parts = body.tour_time.split(":")
        h = int(parts[0])
        m = int(parts[1] if len(parts) > 1 else 0)
        total_minutes = h * 60 + m
    except Exception:
        total_minutes = -1

    if total_minutes < 7 * 60 or total_minutes > 17 * 60 + 30:
        raise HTTPException(
            status_code=400,
            detail="Horário não permitido. A plataforma permite reservas de passeios exclusivamente das 07:00 às 17:30.",
        )

    now = datetime.now()
    diff_months = (now.year - 2024) * 12 + (now.month - 1)
    fee_percent = 0.10 if diff_months < 3 else 0.15
    fee_amount = float(body.amount) * fee_percent

    with get_cursor(commit=True) as cur:
        cur.execute("SELECT id FROM users WHERE id = %s", (body.traveler_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=401, detail="Usuário não encontrado. Por favor, entre na sua conta novamente.")

        cur.execute("SELECT id FROM tours WHERE id = %s", (body.tour_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Passeio não encontrado.")

        num_dependents = max(0, int(body.dependents or 0))
        cur.execute(
            """
            INSERT INTO bookings (tour_id, traveler_id, status, amount, fee_amount, dependents, tour_date, tour_time, receipt_info, payment_status)
            VALUES (%s, %s, 'pending', %s, %s, %s, %s, %s, %s, 'pending_verification')
            RETURNING id
            """,
            (
                body.tour_id,
                body.traveler_id,
                float(body.amount),
                fee_amount,
                num_dependents,
                body.tour_date,
                body.tour_time,
                body.receipt_info or "Pix informado",
            ),
        )
        booking_id = cur.fetchone()["id"]
        return {"id": booking_id, "feePercent": fee_percent * 100}


@app.post("/api/bookings/{booking_id}/confirm-payment")
def confirm_booking_payment(booking_id: int, body: PaymentConfirmRequest):
    with get_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE bookings SET receipt_info = %s, payment_status = 'pending_verification' WHERE id = %s",
            (body.receipt_info or "Pix informado pelo viajante", booking_id),
        )
        return {"success": True}


@app.get("/api/bookings")
def list_bookings(traveler_id: Optional[int] = None, guide_id: Optional[int] = None):
    query = """
        SELECT
            bookings.*,
            tours.title AS tour_title,
            tours.location AS tour_location,
            traveler.name AS traveler_name,
            traveler.email AS traveler_email,
            guide.name AS guide_name,
            guide.id AS guide_id,
            guide.pix_key AS guide_pix_key,
            guide.avatar AS guide_avatar
        FROM bookings
        JOIN tours ON bookings.tour_id = tours.id
        JOIN users AS traveler ON bookings.traveler_id = traveler.id
        JOIN users AS guide ON tours.guide_id = guide.id
    """
    params: List[Any] = []
    if traveler_id is not None:
        query += " WHERE bookings.traveler_id = %s"
        params.append(traveler_id)
    elif guide_id is not None:
        query += " WHERE tours.guide_id = %s"
        params.append(guide_id)
    query += " ORDER BY bookings.created_at DESC"

    with get_cursor() as cur:
        cur.execute(query, tuple(params))
        rows = []
        for r in cur.fetchall():
            item = dict(r)
            item["amount"] = float(item["amount"])
            item["fee_amount"] = float(item["fee_amount"])
            rows.append(item)
        return rows


def _fetch_joined_booking(cur, booking_id: int) -> Optional[Dict[str, Any]]:
    cur.execute(
        """
        SELECT
            bookings.*,
            tours.title AS tour_title,
            tours.location AS tour_location,
            traveler.name AS traveler_name,
            traveler.email AS traveler_email,
            guide.name AS guide_name,
            guide.id AS guide_id,
            guide.pix_key AS guide_pix_key,
            guide.avatar AS guide_avatar
        FROM bookings
        JOIN tours ON bookings.tour_id = tours.id
        JOIN users AS traveler ON bookings.traveler_id = traveler.id
        JOIN users AS guide ON tours.guide_id = guide.id
        WHERE bookings.id = %s
        """,
        (booking_id,),
    )
    row = cur.fetchone()
    if not row:
        return None
    item = dict(row)
    item["amount"] = float(item["amount"])
    item["fee_amount"] = float(item["fee_amount"])
    return item


@app.get("/api/admin/bookings")
def admin_list_bookings(_: Dict[str, Any] = Depends(require_admin)):
    return list_bookings()


@app.post("/api/admin/bookings", status_code=201)
def admin_create_booking(body: AdminBookingCreateRequest, _: Dict[str, Any] = Depends(require_admin)):
    if body.amount <= 0 or not body.tour_date.strip() or not body.tour_time.strip():
        raise HTTPException(status_code=400, detail="Informe passeio, viajante, data, horário e valor válido.")
    safe_status = body.status if body.status in {"pending", "authorized", "canceled"} else "pending"
    allowed_pay = {"pending", "pending_verification", "paid", "rejected"}
    safe_pay = (
        body.payment_status
        if body.payment_status in allowed_pay
        else ("paid" if safe_status == "authorized" else "rejected" if safe_status == "canceled" else "pending_verification")
    )
    fee_amount = round(float(body.amount) * 0.15, 2)
    num_deps = max(0, int(body.dependents or 0))
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT id FROM tours WHERE id = %s", (body.tour_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Passeio não encontrado.")
        cur.execute("SELECT id FROM users WHERE id = %s", (body.traveler_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Viajante não encontrado.")
        cur.execute(
            """
            INSERT INTO bookings (
                tour_id, traveler_id, status, amount, fee_amount, dependents, tour_date, tour_time,
                receipt_info, payment_status, payment_confirmed_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, CASE WHEN %s = 'paid' THEN CURRENT_TIMESTAMP ELSE NULL END)
            RETURNING id
            """,
            (
                body.tour_id,
                body.traveler_id,
                safe_status,
                float(body.amount),
                fee_amount,
                num_deps,
                body.tour_date.strip(),
                body.tour_time.strip(),
                (body.receipt_info or "").strip() or "Registrado pelo Administrador",
                safe_pay,
                safe_pay,
            ),
        )
        bid = cur.fetchone()["id"]
        return {"success": True, "booking": _fetch_joined_booking(cur, bid)}


@app.put("/api/admin/bookings/{booking_id}")
def admin_update_booking(booking_id: int, body: AdminBookingUpdateRequest, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM bookings WHERE id = %s", (booking_id,))
        cur_row = cur.fetchone()
        if not cur_row:
            raise HTTPException(status_code=404, detail="Reserva não encontrada.")

        next_tour_id = body.tour_id if body.tour_id is not None else cur_row["tour_id"]
        next_traveler_id = body.traveler_id if body.traveler_id is not None else cur_row["traveler_id"]
        next_amount = float(body.amount) if body.amount is not None else float(cur_row["amount"])
        if next_amount <= 0:
            raise HTTPException(status_code=400, detail="Valor da reserva inválido.")
        next_fee = round(next_amount * 0.15, 2) if body.amount is not None else float(cur_row["fee_amount"])
        next_deps = max(0, int(body.dependents)) if body.dependents is not None else cur_row["dependents"]
        next_date = body.tour_date.strip() if body.tour_date is not None else cur_row["tour_date"]
        next_time = body.tour_time.strip() if body.tour_time is not None else cur_row["tour_time"]
        next_status = body.status if body.status in {"pending", "authorized", "canceled"} else cur_row["status"]
        allowed_pay = {"pending", "pending_verification", "paid", "rejected"}
        next_pay = body.payment_status if body.payment_status in allowed_pay else cur_row["payment_status"]
        next_receipt = body.receipt_info.strip() if body.receipt_info is not None else cur_row.get("receipt_info")

        cur.execute(
            """
            UPDATE bookings
            SET tour_id = %s, traveler_id = %s, status = %s, payment_status = %s,
                amount = %s, fee_amount = %s, dependents = %s, tour_date = %s, tour_time = %s,
                receipt_info = %s,
                payment_confirmed_at = CASE WHEN %s = 'paid' AND payment_confirmed_at IS NULL THEN CURRENT_TIMESTAMP ELSE payment_confirmed_at END
            WHERE id = %s
            """,
            (
                next_tour_id,
                next_traveler_id,
                next_status,
                next_pay,
                next_amount,
                next_fee,
                next_deps,
                next_date,
                next_time,
                next_receipt,
                next_pay,
                booking_id,
            ),
        )
        return {"success": True, "booking": _fetch_joined_booking(cur, booking_id)}


@app.delete("/api/admin/bookings/{booking_id}")
def admin_delete_booking(booking_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("DELETE FROM bookings WHERE id = %s RETURNING id", (booking_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Reserva não encontrada.")
        return {"success": True}


@app.post("/api/admin/authorize/{booking_id}")
def admin_authorize_booking(booking_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE bookings SET status = 'authorized', payment_status = 'paid', payment_confirmed_at = CURRENT_TIMESTAMP WHERE id = %s",
            (booking_id,),
        )
        return {"success": True}


@app.post("/api/admin/reject/{booking_id}")
def admin_reject_booking(booking_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE bookings SET status = 'canceled', payment_status = 'rejected' WHERE id = %s",
            (booking_id,),
        )
        return {"success": True}


# --- Guides & Reviews ---
@app.get("/api/guides/{guide_id}")
def get_guide_profile(guide_id: int):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT id, name, email, role, pix_key, is_verified, verification_status, avatar,
                   bio, city, phone, cadastur, languages, specialties
            FROM users WHERE id = %s AND role = 'guide'
            """,
            (guide_id,),
        )
        guide = cur.fetchone()
        if not guide:
            raise HTTPException(status_code=404, detail="Guide not found")

        cur.execute(
            """
            SELECT
                tours.*,
                COALESCE(ROUND(AVG(reviews.rating)::numeric, 1), 0)::float AS rating,
                COUNT(reviews.id)::int AS review_count
            FROM tours
            LEFT JOIN reviews ON tours.id = reviews.tour_id
            WHERE tours.guide_id = %s
            GROUP BY tours.id
            ORDER BY tours.id DESC
            """,
            (guide_id,),
        )
        tours = [_serialize_tour(dict(t)) for t in cur.fetchall()]
        result = dict(guide)
        result["tours"] = tours
        return result


@app.get("/api/guides/{guide_id}/reviews")
def list_guide_reviews(guide_id: int):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT
                reviews.*,
                tours.title AS tour_title,
                tours.location AS tour_location,
                COALESCE(users.name, reviews.traveler_name, 'Visitante') AS traveler_name,
                COALESCE(users.avatar, reviews.traveler_avatar, '') AS traveler_avatar
            FROM reviews
            JOIN tours ON reviews.tour_id = tours.id
            LEFT JOIN users ON reviews.traveler_id = users.id
            WHERE tours.guide_id = %s
            ORDER BY reviews.created_at DESC
            """,
            (guide_id,),
        )
        return cur.fetchall()


@app.get("/api/tours/{tour_id}/reviews")
def list_tour_reviews(tour_id: int):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT
                reviews.*,
                COALESCE(users.name, reviews.traveler_name, 'Visitante') AS traveler_name,
                COALESCE(users.avatar, reviews.traveler_avatar, '') AS traveler_avatar
            FROM reviews
            LEFT JOIN users ON reviews.traveler_id = users.id
            WHERE reviews.tour_id = %s
            ORDER BY reviews.created_at DESC
            """,
            (tour_id,),
        )
        return cur.fetchall()


@app.post("/api/reviews", status_code=201)
def create_review(body: ReviewCreateRequest):
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT id FROM tours WHERE id = %s", (body.tour_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Passeio não encontrado.")

        name = body.traveler_name
        avatar = body.traveler_avatar or ""
        valid_traveler_id: Optional[int] = None

        if body.traveler_id:
            cur.execute("SELECT id, name, avatar FROM users WHERE id = %s", (body.traveler_id,))
            user = cur.fetchone()
            if user:
                valid_traveler_id = user["id"]
                if not name:
                    name = user["name"]
                if not avatar:
                    avatar = user["avatar"]

        if not name or not name.strip():
            name = "Visitante"

        cur.execute(
            """
            INSERT INTO reviews (tour_id, traveler_id, rating, comment, traveler_name, traveler_avatar)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (body.tour_id, valid_traveler_id, int(body.rating), body.comment or "", name.strip(), avatar),
        )
        review_id = cur.fetchone()["id"]

        cur.execute(
            """
            SELECT
                COALESCE(ROUND(AVG(rating)::numeric, 1), 0)::float AS avg_rating,
                COUNT(id)::int AS total_reviews
            FROM reviews WHERE tour_id = %s
            """,
            (body.tour_id,),
        )
        stats = cur.fetchone()
        return {
            "id": review_id,
            "rating": stats["avg_rating"] if stats else body.rating,
            "review_count": stats["total_reviews"] if stats else 1,
            "message": "Avaliação publicada com sucesso!",
        }


# --- Guide Applications & Verification ---
@app.post("/api/guide-application")
def submit_guide_application(body: GuideApplicationRequest):
    with get_cursor(commit=True) as cur:
        cur.execute(
            "INSERT INTO guide_applications (name, email, city, experience, status) VALUES (%s, %s, %s, %s, 'pending')",
            (body.name, body.email, body.city, body.experience),
        )

    cfg = get_effective_smtp_config()
    if cfg["is_enabled"] and cfg["pass"]:
        try:
            msg = EmailMessage()
            msg["Subject"] = _sanitize_header(f"Nova Candidatura de Guia: {body.name}")
            msg["From"] = _sanitize_header(cfg["from"])
            msg["To"] = "contato.softdesk@gmail.com"
            msg.set_content(
                f"Nome: {body.name}\nE-mail: {body.email}\nCidade: {body.city}\nExperiência: {body.experience}"
            )
            _send_smtp_message_with_fallback(cfg, msg)
        except Exception as err:
            print(f"Erro ao enviar e-mail SMTP: {err}")
            return {"success": True, "warning": "Email delivery failed"}

    return {"success": True}


@app.get("/api/admin/guide-applications")
def list_guide_applications(_: Dict[str, Any] = Depends(require_admin)):
    with get_cursor() as cur:
        cur.execute("SELECT * FROM guide_applications ORDER BY created_at DESC")
        return cur.fetchall()


@app.post("/api/admin/guide-applications", status_code=201)
def create_guide_application_admin(
    body: AdminGuideApplicationCreateRequest,
    _: Dict[str, Any] = Depends(require_admin),
):
    clean_name = body.name.strip()
    clean_email = body.email.strip().lower()
    clean_city = body.city.strip()
    if not clean_name or not EMAIL_REGEX.match(clean_email) or not clean_city:
        raise HTTPException(status_code=400, detail="Nome, e-mail válido e cidade são obrigatórios.")
    safe_status = body.status if body.status in {"pending", "approved", "rejected"} else "pending"
    with get_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO guide_applications (name, email, city, experience, status)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING *
            """,
            (clean_name, clean_email, clean_city, (body.experience or "").strip() or "Cadastrado pela administração", safe_status),
        )
        return {"success": True, "application": cur.fetchone()}


@app.put("/api/admin/guide-applications/{application_id}")
def update_guide_application_admin(
    application_id: int,
    body: AdminGuideApplicationUpdateRequest,
    _: Dict[str, Any] = Depends(require_admin),
):
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM guide_applications WHERE id = %s", (application_id,))
        cur_row = cur.fetchone()
        if not cur_row:
            raise HTTPException(status_code=404, detail="Candidatura não encontrada")
        next_name = body.name.strip() if body.name is not None else cur_row["name"]
        next_email = body.email.strip().lower() if body.email is not None else cur_row["email"]
        next_city = body.city.strip() if body.city is not None else cur_row["city"]
        next_exp = body.experience.strip() if body.experience is not None else cur_row["experience"]
        next_status = body.status if body.status in {"pending", "approved", "rejected"} else cur_row["status"]
        if not next_name or not EMAIL_REGEX.match(next_email) or not next_city:
            raise HTTPException(status_code=400, detail="Nome, e-mail válido e cidade são obrigatórios.")
        cur.execute(
            """
            UPDATE guide_applications
            SET name = %s, email = %s, city = %s, experience = %s, status = %s
            WHERE id = %s
            RETURNING *
            """,
            (next_name, next_email, next_city, next_exp, next_status, application_id),
        )
        return {"success": True, "application": cur.fetchone()}


@app.delete("/api/admin/guide-applications/{application_id}")
def delete_guide_application_admin(application_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("DELETE FROM guide_applications WHERE id = %s RETURNING id", (application_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Candidatura não encontrada")
        return {"success": True}


@app.post("/api/admin/guide-applications/{application_id}/approve")
def approve_guide_application(application_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE guide_applications SET status = 'approved' WHERE id = %s RETURNING *",
            (application_id,),
        )
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Candidatura não encontrada")
        return {"success": True, "application": row}


@app.post("/api/admin/guide-applications/{application_id}/reject")
def reject_guide_application(application_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE guide_applications SET status = 'rejected' WHERE id = %s RETURNING *",
            (application_id,),
        )
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Candidatura não encontrada")
        return {"success": True, "application": row}


@app.get("/api/admin/guides")
def admin_list_guides(_: Dict[str, Any] = Depends(require_admin)):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT
                users.id, users.name, users.email, users.role, users.pix_key, users.is_verified,
                users.verification_status, users.verification_docs, users.provider, users.avatar,
                users.bio, users.city, users.phone, users.cadastur, users.languages, users.specialties,
                users.created_at,
                COUNT(DISTINCT tours.id)::int AS tours_count,
                COUNT(DISTINCT reviews.id)::int AS reviews_count
            FROM users
            LEFT JOIN tours ON tours.guide_id = users.id
            LEFT JOIN reviews ON reviews.tour_id = tours.id
            WHERE users.role = 'guide'
            GROUP BY users.id
            ORDER BY users.id DESC
            """
        )
        return cur.fetchall()


@app.post("/api/admin/guides", status_code=201)
def admin_create_guide(body: AdminGuideCreateRequest, _: Dict[str, Any] = Depends(require_admin)):
    clean_name = body.name.strip()
    clean_email = body.email.strip().lower()
    if not clean_name or not EMAIL_REGEX.match(clean_email):
        raise HTTPException(status_code=400, detail="Informe nome e e-mail válido para o guia.")
    if len(body.password) < 4 or len(body.password) > 128:
        raise HTTPException(status_code=400, detail="A senha inicial do guia deve ter entre 4 e 128 caracteres.")
    pass_hash = _hash_passcode_scrypt(body.password)
    verified_int = 1 if body.is_verified else 0
    ver_status = "verified" if verified_int == 1 else "none"
    try:
        with get_cursor(commit=True) as cur:
            cur.execute(
                f"""
                INSERT INTO users (
                    name, email, password, role, pix_key, avatar, bio, city, phone,
                    cadastur, languages, specialties, is_verified, verification_status
                )
                VALUES (%s, %s, %s, 'guide', %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING {SAFE_USER_RETURNING}
                """,
                (
                    clean_name,
                    clean_email,
                    pass_hash,
                    body.pix_key or "",
                    body.avatar or "",
                    body.bio or "",
                    body.city or "",
                    body.phone or "",
                    body.cadastur or "",
                    body.languages or "",
                    body.specialties or "",
                    verified_int,
                    ver_status,
                ),
            )
            created = dict(cur.fetchone())
            created["tours_count"] = 0
            created["reviews_count"] = 0
            return created
    except pg_errors.UniqueViolation:
        raise HTTPException(status_code=400, detail="Este e-mail já está cadastrado na plataforma.")


@app.put("/api/admin/guides/{guide_id}")
def admin_update_guide(guide_id: int, body: AdminGuideUpdateRequest, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM users WHERE id = %s AND role = 'guide'", (guide_id,))
        current = cur.fetchone()
        if not current:
            raise HTTPException(status_code=404, detail="Guia não encontrado")

        next_verified = int(body.is_verified) if body.is_verified is not None else current.get("is_verified", 0)
        if body.verification_status is not None:
            next_status = body.verification_status
        elif body.is_verified is not None:
            next_status = "verified" if next_verified == 1 else "none"
        else:
            next_status = current.get("verification_status", "none")

        cur.execute(
            """
            UPDATE users
            SET name = %s, pix_key = %s, avatar = %s, bio = %s, city = %s, phone = %s,
                cadastur = %s, languages = %s, specialties = %s, is_verified = %s, verification_status = %s
            WHERE id = %s
            RETURNING id, name, email, role, pix_key, is_verified, verification_status, verification_docs,
                      provider, avatar, bio, city, phone, cadastur, languages, specialties, created_at
            """,
            (
                body.name if body.name is not None else current["name"],
                body.pix_key if body.pix_key is not None else current.get("pix_key"),
                body.avatar if body.avatar is not None else current.get("avatar"),
                body.bio if body.bio is not None else current.get("bio"),
                body.city if body.city is not None else current.get("city"),
                body.phone if body.phone is not None else current.get("phone"),
                body.cadastur if body.cadastur is not None else current.get("cadastur"),
                body.languages if body.languages is not None else current.get("languages"),
                body.specialties if body.specialties is not None else current.get("specialties"),
                next_verified,
                next_status,
                guide_id,
            ),
        )
        return cur.fetchone()


@app.delete("/api/admin/guides/{guide_id}")
def admin_delete_guide(guide_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("DELETE FROM users WHERE id = %s AND role = 'guide' RETURNING id", (guide_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Guia não encontrado.")
        return {"success": True}


@app.get("/api/admin/reviews")
def admin_list_reviews(_: Dict[str, Any] = Depends(require_admin)):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT
                reviews.*,
                tours.title AS tour_title,
                tours.location AS tour_location,
                guide.name AS guide_name,
                COALESCE(users.name, reviews.traveler_name, 'Visitante') AS traveler_name,
                COALESCE(users.avatar, reviews.traveler_avatar, '') AS traveler_avatar
            FROM reviews
            JOIN tours ON reviews.tour_id = tours.id
            JOIN users AS guide ON tours.guide_id = guide.id
            LEFT JOIN users ON reviews.traveler_id = users.id
            ORDER BY reviews.created_at DESC
            """
        )
        return cur.fetchall()


@app.post("/api/admin/reviews", status_code=201)
def admin_create_review(body: ReviewCreateRequest, _: Dict[str, Any] = Depends(require_admin)):
    if body.rating < 1 or body.rating > 5:
        raise HTTPException(status_code=400, detail="Nota deve ser entre 1 e 5.")
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT id FROM tours WHERE id = %s", (body.tour_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Passeio não encontrado.")
        valid_tid = None
        resolved_name = (body.traveler_name or "").strip() or "Visitante"
        resolved_avatar = (body.traveler_avatar or "").strip()
        if body.traveler_id:
            cur.execute("SELECT id, name, avatar FROM users WHERE id = %s", (body.traveler_id,))
            u_row = cur.fetchone()
            if u_row:
                valid_tid = u_row["id"]
                if not body.traveler_name:
                    resolved_name = u_row["name"]
                if not resolved_avatar:
                    resolved_avatar = u_row.get("avatar") or ""
        cur.execute(
            """
            INSERT INTO reviews (tour_id, traveler_id, rating, comment, traveler_name, traveler_avatar)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (body.tour_id, valid_tid, int(body.rating), (body.comment or "").strip(), resolved_name, resolved_avatar),
        )
        rid = cur.fetchone()["id"]
        cur.execute(
            """
            SELECT reviews.*, tours.title AS tour_title, tours.location AS tour_location,
                   guide.name AS guide_name,
                   COALESCE(users.name, reviews.traveler_name, 'Visitante') AS traveler_name,
                   COALESCE(users.avatar, reviews.traveler_avatar, '') AS traveler_avatar
            FROM reviews
            JOIN tours ON reviews.tour_id = tours.id
            JOIN users AS guide ON tours.guide_id = guide.id
            LEFT JOIN users ON reviews.traveler_id = users.id
            WHERE reviews.id = %s
            """,
            (rid,),
        )
        return {"success": True, "review": cur.fetchone()}


@app.put("/api/admin/reviews/{review_id}")
def admin_update_review(review_id: int, body: AdminReviewUpdateRequest, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM reviews WHERE id = %s", (review_id,))
        cur_row = cur.fetchone()
        if not cur_row:
            raise HTTPException(status_code=404, detail="Avaliação não encontrada")
        next_tour_id = body.tour_id if body.tour_id is not None else cur_row["tour_id"]
        next_rating = body.rating if body.rating is not None else cur_row["rating"]
        if next_rating < 1 or next_rating > 5:
            raise HTTPException(status_code=400, detail="Nota deve ser entre 1 e 5.")
        next_comment = body.comment.strip() if body.comment is not None else (cur_row.get("comment") or "")
        next_name = body.traveler_name.strip() if body.traveler_name and body.traveler_name.strip() else cur_row.get("traveler_name")
        cur.execute(
            "UPDATE reviews SET tour_id = %s, rating = %s, comment = %s, traveler_name = %s WHERE id = %s",
            (next_tour_id, next_rating, next_comment, next_name, review_id),
        )
        cur.execute(
            """
            SELECT reviews.*, tours.title AS tour_title, tours.location AS tour_location,
                   guide.name AS guide_name,
                   COALESCE(users.name, reviews.traveler_name, 'Visitante') AS traveler_name,
                   COALESCE(users.avatar, reviews.traveler_avatar, '') AS traveler_avatar
            FROM reviews
            JOIN tours ON reviews.tour_id = tours.id
            JOIN users AS guide ON tours.guide_id = guide.id
            LEFT JOIN users ON reviews.traveler_id = users.id
            WHERE reviews.id = %s
            """,
            (review_id,),
        )
        return {"success": True, "review": cur.fetchone()}


@app.delete("/api/admin/reviews/{review_id}")
def admin_delete_review(review_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("DELETE FROM reviews WHERE id = %s RETURNING id", (review_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Avaliação não encontrada")
        return {"success": True}


@app.get("/api/admin/email-logs")
def admin_list_email_logs(_: Dict[str, Any] = Depends(require_admin)):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT email_logs.*, users.role AS user_role
            FROM email_logs
            LEFT JOIN users ON email_logs.user_id = users.id
            ORDER BY email_logs.created_at DESC
            LIMIT 200
            """
        )
        return cur.fetchall()


@app.post("/api/admin/email-logs/{log_id}/resend")
def admin_resend_email_log(log_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT email_logs.*, COALESCE(users.role, 'traveler') AS user_role
            FROM email_logs
            LEFT JOIN users ON email_logs.user_id = users.id
            WHERE email_logs.id = %s
            """,
            (log_id,),
        )
        entry = cur.fetchone()
        if not entry:
            raise HTTPException(status_code=404, detail="Registro de e-mail não encontrado")

    email_notification = send_welcome_email(
        entry.get("user_id"),
        entry.get("recipient_name") or "Usuário",
        entry["recipient_email"],
        entry.get("user_role") or "traveler",
    )
    return {"success": True, "email_notification": email_notification}


@app.delete("/api/admin/email-logs/{log_id}")
def admin_delete_email_log(log_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("DELETE FROM email_logs WHERE id = %s RETURNING id", (log_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Registro de e-mail não encontrado.")
        return {"success": True}


# --- Restricted Admin Access Gate Endpoints ---
@app.get("/api/admin/access-gate/status")
def admin_gate_status(x_admin_gate_token: Optional[str] = Header(default=None)):
    state = _get_admin_gate_state()
    return {
        "has_passcode": state["has_passcode"],
        "source": state["source"],
        "unlocked": _verify_gate_token(x_admin_gate_token),
    }


@app.post("/api/admin/access-gate/setup", status_code=201)
def admin_gate_setup(body: GateSetupRequest):
    clean_pass = body.passcode or ""
    clean_confirm = body.confirm_passcode if body.confirm_passcode is not None else clean_pass
    if len(clean_pass) < 4 or len(clean_pass) > 128:
        raise HTTPException(status_code=400, detail="A senha de acesso restrito deve ter entre 4 e 128 caracteres.")
    if clean_pass != clean_confirm:
        raise HTTPException(status_code=400, detail="As senhas informadas não coincidem.")

    clean_admin_email = (body.admin_email or "").strip().lower()
    clean_admin_pass = body.admin_password or ""
    clean_admin_name = (body.admin_name or "").strip() or "Administrador"
    if clean_admin_email or clean_admin_pass:
        if not clean_admin_email or not EMAIL_REGEX.match(clean_admin_email):
            raise HTTPException(status_code=400, detail="Informe um e-mail válido para a conta do administrador.")
        if len(clean_admin_pass) < 4 or len(clean_admin_pass) > 128:
            raise HTTPException(status_code=400, detail="A senha do administrador deve ter entre 4 e 128 caracteres.")

    state = _get_admin_gate_state()
    if state["has_passcode"]:
        raise HTTPException(status_code=403, detail="A senha de acesso restrito já foi configurada.")

    pass_hash = _hash_passcode_scrypt(clean_pass)
    admin_user = None
    auth_token = None
    with get_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO admin_gate_settings (id, passcode_hash, updated_at)
            VALUES (1, %s, CURRENT_TIMESTAMP)
            ON CONFLICT (id) DO NOTHING
            RETURNING id
            """,
            (pass_hash,),
        )
        if not cur.fetchone():
            raise HTTPException(status_code=403, detail="A senha de acesso restrito já foi reivindicada por outro administrador.")

        if clean_admin_email and clean_admin_pass:
            admin_pass_hash = _hash_passcode_scrypt(clean_admin_pass)
            cur.execute("SELECT id FROM users WHERE LOWER(email) = %s LIMIT 1", (clean_admin_email,))
            existing_admin = cur.fetchone()
            if existing_admin:
                cur.execute(
                    f"""
                    UPDATE users
                    SET name = %s, password = %s, role = 'admin', verification_status = 'verified'
                    WHERE id = %s
                    RETURNING {SAFE_USER_RETURNING}
                    """,
                    (clean_admin_name, admin_pass_hash, existing_admin["id"]),
                )
            else:
                cur.execute(
                    f"""
                    INSERT INTO users (name, email, password, role, verification_status)
                    VALUES (%s, %s, %s, 'admin', 'verified')
                    RETURNING {SAFE_USER_RETURNING}
                    """,
                    (clean_admin_name, clean_admin_email, admin_pass_hash),
                )
            admin_user = dict(cur.fetchone())
            auth_token = sign_auth_token(admin_user)

    payload = {"unlocked": True, "source": "database", "gate_token": _sign_gate_token()}
    if admin_user and auth_token:
        payload["admin_user"] = admin_user
        payload["auth_token"] = auth_token
    return payload


@app.post("/api/admin/claim-account")
def admin_claim_account(body: AdminClaimRequest, _: bool = Depends(require_gate_token)):
    clean_name = (body.name or "").strip() or "Administrador"
    clean_email = (body.email or "").strip().lower()
    clean_pass = body.password or ""
    clean_confirm = body.confirm_password if body.confirm_password is not None else clean_pass

    if not clean_email or not EMAIL_REGEX.match(clean_email):
        raise HTTPException(status_code=400, detail="Informe um e-mail válido para o administrador.")
    if len(clean_pass) < 4 or len(clean_pass) > 128:
        raise HTTPException(status_code=400, detail="A nova senha do administrador deve ter entre 4 e 128 caracteres.")
    if clean_pass != clean_confirm:
        raise HTTPException(status_code=400, detail="As senhas informadas não coincidem.")

    pass_hash = _hash_passcode_scrypt(clean_pass)
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT id FROM users WHERE LOWER(email) = %s LIMIT 1", (clean_email,))
        existing = cur.fetchone()
        if existing:
            cur.execute(
                f"""
                UPDATE users
                SET name = %s, password = %s, role = 'admin', verification_status = 'verified'
                WHERE id = %s
                RETURNING {SAFE_USER_RETURNING}
                """,
                (clean_name, pass_hash, existing["id"]),
            )
        else:
            cur.execute(
                f"""
                INSERT INTO users (name, email, password, role, verification_status)
                VALUES (%s, %s, %s, 'admin', 'verified')
                RETURNING {SAFE_USER_RETURNING}
                """,
                (clean_name, clean_email, pass_hash),
            )
        admin_user = dict(cur.fetchone())

    auth_token = sign_auth_token(admin_user)
    return {
        "success": True,
        "message": "Credenciais de administrador configuradas com sucesso.",
        "user": admin_user,
        "auth_token": auth_token,
    }


@app.post("/api/admin/access-gate/verify")
def admin_gate_verify(body: GateVerifyRequest, request: Request):
    ip = _get_client_ip(request)
    if _is_gate_rate_limited(ip):
        raise HTTPException(status_code=429, detail="Muitas tentativas incorretas. Aguarde alguns minutos antes de tentar novamente.")

    clean_pass = body.passcode or ""
    if not clean_pass:
        raise HTTPException(status_code=400, detail="Informe a senha de acesso restrito.")

    state = _get_admin_gate_state()
    if not state["has_passcode"]:
        raise HTTPException(status_code=400, detail="Nenhuma senha de acesso restrito configurada ainda.")

    is_valid = (
        _compare_secret_constant_time(clean_pass, state["env_pass"])
        if state["source"] == "env"
        else _verify_passcode_scrypt(clean_pass, state["db_hash"])
    )
    if not is_valid:
        _record_gate_failure(ip)
        raise HTTPException(status_code=401, detail="Senha de acesso restrito incorreta.")

    _gate_attempts.pop(ip, None)
    return {"unlocked": True, "source": state["source"], "gate_token": _sign_gate_token()}


@app.put("/api/admin/access-gate/passcode")
def admin_gate_update_passcode(body: GateUpdateRequest, _: Dict[str, Any] = Depends(require_admin)):
    clean_new = body.new_passcode or ""
    clean_current = body.current_passcode or ""
    if len(clean_new) < 4 or len(clean_new) > 128:
        raise HTTPException(status_code=400, detail="A nova senha deve ter entre 4 e 128 caracteres.")

    state = _get_admin_gate_state()
    if state["source"] == "env":
        raise HTTPException(
            status_code=400,
            detail="A senha do acesso restrito está definida pela variável ADMIN_ACCESS_PASSCODE no servidor.",
        )

    if state["source"] == "database" and not _verify_passcode_scrypt(clean_current, state["db_hash"]):
        raise HTTPException(status_code=401, detail="A senha atual do bloqueio está incorreta.")

    next_hash = _hash_passcode_scrypt(clean_new)
    with get_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO admin_gate_settings (id, passcode_hash, updated_at)
            VALUES (1, %s, CURRENT_TIMESTAMP)
            ON CONFLICT (id) DO UPDATE SET passcode_hash = EXCLUDED.passcode_hash, updated_at = CURRENT_TIMESTAMP
            """,
            (next_hash,),
        )
    return {"success": True, "message": "Senha do acesso restrito atualizada com sucesso."}


# --- Admin SMTP Settings & Email Recipients (Protected) ---
@app.get("/api/admin/smtp-settings")
def admin_get_smtp_settings(_: Dict[str, Any] = Depends(require_admin)):
    cfg = get_effective_smtp_config()
    return {
        "smtp_host": cfg["host"],
        "smtp_port": cfg["port"],
        "smtp_secure": cfg["secure"],
        "smtp_user": cfg["user"],
        "smtp_from": cfg["from"],
        "is_enabled": cfg["is_enabled"],
        "has_password": bool(cfg["pass"]),
        "password_source": cfg["password_source"],
        "updated_at": cfg["updated_at"],
    }


@app.put("/api/admin/smtp-settings")
def admin_update_smtp_settings(body: SmtpSettingsUpdateRequest, _: Dict[str, Any] = Depends(require_admin)):
    clean_host = (body.smtp_host or "").strip()
    clean_user = _sanitize_header(body.smtp_user or "")
    clean_from = _sanitize_header(body.smtp_from or "")
    parsed_port = int(body.smtp_port)

    if not clean_host or not _is_valid_smtp_host(clean_host):
        raise HTTPException(status_code=400, detail="Informe um servidor SMTP válido (ex.: smtp.gmail.com).")
    if parsed_port < 1 or parsed_port > 65535:
        raise HTTPException(status_code=400, detail="Informe uma porta SMTP válida entre 1 e 65535.")
    if not clean_user:
        raise HTTPException(status_code=400, detail="Informe o usuário/e-mail de autenticação SMTP.")
    if not clean_from:
        raise HTTPException(status_code=400, detail="Informe o remetente padrão (From).")

    with get_cursor(commit=True) as cur:
        cur.execute("SELECT smtp_pass FROM smtp_settings WHERE id = 1")
        row = cur.fetchone()
        current_db_pass = row["smtp_pass"] if row else ""

        next_pass = current_db_pass
        if body.clear_password:
            next_pass = ""
        elif body.smtp_pass is not None and body.smtp_pass.strip() != "":
            next_pass = body.smtp_pass

        next_secure = (
            1
            if parsed_port == 465
            else (0 if parsed_port == 587 else (1 if (body.smtp_secure if body.smtp_secure is not None else False) else 0))
        )
        next_enabled = 1 if (body.is_enabled if body.is_enabled is not None else True) else 0

        cur.execute(
            """
            INSERT INTO smtp_settings (id, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass, smtp_from, is_enabled, updated_at)
            VALUES (1, %s, %s, %s, %s, %s, %s, %s, CURRENT_TIMESTAMP)
            ON CONFLICT (id) DO UPDATE SET
                smtp_host = EXCLUDED.smtp_host,
                smtp_port = EXCLUDED.smtp_port,
                smtp_secure = EXCLUDED.smtp_secure,
                smtp_user = EXCLUDED.smtp_user,
                smtp_pass = EXCLUDED.smtp_pass,
                smtp_from = EXCLUDED.smtp_from,
                is_enabled = EXCLUDED.is_enabled,
                updated_at = CURRENT_TIMESTAMP
            """,
            (clean_host, parsed_port, next_secure, clean_user, next_pass, clean_from, next_enabled),
        )

    cfg = get_effective_smtp_config()
    return {
        "success": True,
        "message": "Configurações SMTP atualizadas com sucesso no sistema!",
        "settings": {
            "smtp_host": cfg["host"],
            "smtp_port": cfg["port"],
            "smtp_secure": cfg["secure"],
            "smtp_user": cfg["user"],
            "smtp_from": cfg["from"],
            "is_enabled": cfg["is_enabled"],
            "has_password": bool(cfg["pass"]),
            "password_source": cfg["password_source"],
            "updated_at": cfg["updated_at"],
        },
    }


@app.post("/api/admin/smtp-settings/test")
def admin_test_smtp_settings(body: SmtpTestRequest, _: Dict[str, Any] = Depends(require_admin)):
    cfg = get_effective_smtp_config()
    if not cfg["is_enabled"]:
        raise HTTPException(status_code=400, detail="O envio SMTP está pausado. Ative a opção antes de testar.")
    if not cfg["pass"]:
        raise HTTPException(status_code=400, detail="Configure e salve a senha SMTP antes de testar a conexão.")

    try:
        if cfg["port"] == 465 or (cfg["port"] != 587 and cfg["secure"]):
            with smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=15) as server:
                server.login(cfg["user"], cfg["pass"])
                server.noop()
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=15) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(cfg["user"], cfg["pass"])
                server.noop()
    except Exception as err:
        raise HTTPException(status_code=400, detail=f"Falha na conexão SMTP: {err}")

    if body.test_email and body.test_email.strip():
        clean_target = body.test_email.strip().lower()
        if not EMAIL_REGEX.match(clean_target):
            raise HTTPException(status_code=400, detail="Informe um e-mail de destino válido para o teste.")
        safe_name = html.escape(_sanitize_header(body.test_name or "Administrador"))
        safe_host = html.escape(cfg["host"])
        dispatch = dispatch_tracked_email(
            user_id=None,
            recipient_email=clean_target,
            recipient_name=(body.test_name or "Administrador").strip(),
            email_type="smtp_test",
            subject="Teste de Configuração SMTP · travelSguide",
            text_body=f"Conexão SMTP validada com sucesso ({cfg['host']}:{cfg['port']}) para {clean_target}.",
            html_body=f"""
              <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden;">
                <div style="background: #0f172a; color: #fff; padding: 20px 24px;">
                  <h2 style="margin: 0; font-size: 18px;">Conexão SMTP Verificada</h2>
                </div>
                <div style="padding: 24px; color: #18181b; font-size: 14px; line-height: 1.6;">
                  <p>Olá, <strong>{safe_name}</strong>!</p>
                  <p>Este e-mail confirma que as configurações SMTP do painel administrativo da <strong>travelSguide</strong> estão funcionando corretamente.</p>
                  <p style="margin: 12px 0; color: #52525b;"><strong>Servidor:</strong> {safe_host}:{cfg['port']}</p>
                </div>
              </div>
            """,
        )
        if not dispatch["sent"]:
            raise HTTPException(
                status_code=502,
                detail=dispatch.get("error_message") or "Falha ao enviar o e-mail de teste.",
            )
        return {
            "success": True,
            "message": f"Conexão SMTP verificada e e-mail de teste enviado para {clean_target}!",
            "email_notification": dispatch,
        }

    return {
        "success": True,
        "message": f"Conexão autenticada com sucesso no servidor {cfg['host']}:{cfg['port']}!",
    }


@app.get("/api/admin/email-recipients")
def admin_list_email_recipients(q: Optional[str] = None, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor() as cur:
        clean_q = (q or "").strip()
        if clean_q:
            pattern = f"%{clean_q}%"
            cur.execute(
                """
                SELECT * FROM email_recipients
                WHERE name ILIKE %s OR email ILIKE %s OR COALESCE(notes, '') ILIKE %s OR recipient_type ILIKE %s
                ORDER BY created_at DESC, id DESC
                """,
                (pattern, pattern, pattern, pattern),
            )
        else:
            cur.execute("SELECT * FROM email_recipients ORDER BY created_at DESC, id DESC")
        return cur.fetchall()


@app.post("/api/admin/email-recipients", status_code=201)
def admin_create_email_recipient(body: RecipientCreateRequest, _: Dict[str, Any] = Depends(require_admin)):
    clean_name = (body.name or "").strip()
    clean_email = (body.email or "").strip().lower()
    safe_type = body.recipient_type if body.recipient_type in ALLOWED_RECIPIENT_TYPES else "general"
    clean_notes = (body.notes or "").strip()
    active_flag = 1 if body.is_active is not False else 0

    if not clean_name:
        raise HTTPException(status_code=400, detail="Informe o nome do destinatário.")
    if not clean_email or not EMAIL_REGEX.match(clean_email):
        raise HTTPException(status_code=400, detail="Informe um endereço de e-mail válido para o destinatário.")

    try:
        with get_cursor(commit=True) as cur:
            cur.execute(
                """
                INSERT INTO email_recipients (name, email, recipient_type, notes, is_active)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING *
                """,
                (clean_name, clean_email, safe_type, clean_notes, active_flag),
            )
            recipient = dict(cur.fetchone())
    except pg_errors.UniqueViolation:
        raise HTTPException(status_code=400, detail="Este e-mail já está cadastrado na lista de destinatários.")

    email_notification = None
    if body.send_welcome_email:
        mapped_role = "guide" if safe_type == "guide" else ("admin" if safe_type == "admin" else "traveler")
        email_notification = send_welcome_email(None, recipient["name"], recipient["email"], mapped_role)
        if email_notification["sent"]:
            with get_cursor(commit=True) as cur:
                cur.execute(
                    "UPDATE email_recipients SET last_sent_at = CURRENT_TIMESTAMP WHERE id = %s RETURNING *",
                    (recipient["id"],),
                )
                updated = cur.fetchone()
                if updated:
                    recipient = dict(updated)

    return {"success": True, "recipient": recipient, "email_notification": email_notification}


@app.put("/api/admin/email-recipients/{recipient_id}")
def admin_update_email_recipient(recipient_id: int, body: RecipientUpdateRequest, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM email_recipients WHERE id = %s", (recipient_id,))
        current = cur.fetchone()
        if not current:
            raise HTTPException(status_code=404, detail="Destinatário não encontrado.")

        next_name = body.name.strip() if body.name is not None else current["name"]
        next_email = body.email.strip().lower() if body.email is not None else current["email"]
        next_type = (
            body.recipient_type
            if body.recipient_type in ALLOWED_RECIPIENT_TYPES
            else current["recipient_type"]
        ) if body.recipient_type is not None else current["recipient_type"]
        next_notes = body.notes.strip() if body.notes is not None else (current.get("notes") or "")
        next_active = (1 if body.is_active else 0) if body.is_active is not None else current["is_active"]

        if not next_name:
            raise HTTPException(status_code=400, detail="O nome do destinatário não pode ficar vazio.")
        if not EMAIL_REGEX.match(next_email):
            raise HTTPException(status_code=400, detail="Informe um e-mail válido.")

        try:
            cur.execute(
                """
                UPDATE email_recipients
                SET name = %s, email = %s, recipient_type = %s, notes = %s, is_active = %s, updated_at = CURRENT_TIMESTAMP
                WHERE id = %s
                RETURNING *
                """,
                (next_name, next_email, next_type, next_notes, next_active, recipient_id),
            )
            return {"success": True, "recipient": cur.fetchone()}
        except pg_errors.UniqueViolation:
            raise HTTPException(status_code=400, detail="Já existe outro destinatário cadastrado com este e-mail.")


@app.delete("/api/admin/email-recipients/{recipient_id}")
def admin_delete_email_recipient(recipient_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("DELETE FROM email_recipients WHERE id = %s RETURNING id", (recipient_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Destinatário não encontrado.")
        return {"success": True}


@app.post("/api/admin/email-recipients/{recipient_id}/send")
def admin_send_to_recipient(recipient_id: int, body: RecipientSendRequest, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor() as cur:
        cur.execute("SELECT * FROM email_recipients WHERE id = %s", (recipient_id,))
        recipient = cur.fetchone()
        if not recipient:
            raise HTTPException(status_code=404, detail="Destinatário não encontrado.")
        if not recipient["is_active"]:
            raise HTTPException(status_code=400, detail="Este destinatário está pausado. Ative-o antes de enviar e-mails.")

    if body.mode == "custom":
        clean_subject = _sanitize_header(body.subject or "")
        clean_msg = (body.message or "").strip()
        if not clean_subject or not clean_msg:
            raise HTTPException(status_code=400, detail="Assunto e mensagem são obrigatórios para envio personalizado.")
        safe_name = html.escape(recipient["name"])
        safe_subject = html.escape(clean_subject)
        safe_body = html.escape(clean_msg).replace("\n", "<br/>")
        email_notification = dispatch_tracked_email(
            user_id=None,
            recipient_email=recipient["email"],
            recipient_name=recipient["name"],
            email_type="admin_manual",
            subject=clean_subject,
            text_body=f"Olá, {recipient['name']}!\n\n{clean_msg}\n\nEquipe travelSguide",
            html_body=f"""
              <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden;">
                <div style="background: #2563eb; padding: 24px 28px; color: #fff;">
                  <p style="margin: 0 0 4px; font-size: 12px; opacity: 0.85;">travelSguide</p>
                  <h1 style="margin: 0; font-size: 20px;">{safe_subject}</h1>
                </div>
                <div style="padding: 24px 28px; color: #18181b; font-size: 15px; line-height: 1.6;">
                  <p>Olá, <strong>{safe_name}</strong>!</p>
                  <div>{safe_body}</div>
                  <hr style="border: 0; border-top: 1px solid #e4e4e7; margin: 24px 0;">
                  <p style="margin: 0; font-size: 12px; color: #71717a;">Enviado pela administração da travelSguide.</p>
                </div>
              </div>
            """,
        )
    else:
        mapped_role = "guide" if recipient["recipient_type"] == "guide" else ("admin" if recipient["recipient_type"] == "admin" else "traveler")
        email_notification = send_welcome_email(None, recipient["name"], recipient["email"], mapped_role)

    if email_notification["sent"]:
        with get_cursor(commit=True) as cur:
            cur.execute("UPDATE email_recipients SET last_sent_at = CURRENT_TIMESTAMP WHERE id = %s", (recipient_id,))

    return {"success": True, "email_notification": email_notification}


@app.post("/api/verify/request")
def request_verification(body: VerifyRequest):
    with get_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE users SET verification_status = 'pending', verification_docs = %s WHERE id = %s",
            (body.docs, body.user_id),
        )
        return {"success": True}


@app.get("/api/admin/verifications")
def list_verifications(_: Dict[str, Any] = Depends(require_admin)):
    with get_cursor() as cur:
        cur.execute(
            "SELECT id, name, email, verification_status, verification_docs FROM users WHERE verification_status = 'pending'"
        )
        return cur.fetchall()


@app.post("/api/admin/verify/approve")
def approve_verification(body: VerifyDecisionRequest, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE users SET is_verified = 1, verification_status = 'verified' WHERE id = %s",
            (body.user_id,),
        )
        return {"success": True}


@app.post("/api/admin/verify/reject")
def reject_verification(body: VerifyDecisionRequest, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE users SET is_verified = 0, verification_status = 'rejected' WHERE id = %s",
            (body.user_id,),
        )
        return {"success": True}


# --- Chat API & WebSockets ---
@app.get("/api/messages")
async def get_messages(user_id: int, with_user: int, tour_id: Optional[int] = None):
    marked_count = 0
    with get_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE messages SET is_read = 1 WHERE receiver_id = %s AND sender_id = %s AND is_read = 0 RETURNING id",
            (user_id, with_user),
        )
        marked_count = len(cur.fetchall())
        cur.execute(
            """
            SELECT messages.*, tours.title AS tour_title
            FROM messages
            LEFT JOIN tours ON messages.tour_id = tours.id
            WHERE (messages.sender_id = %s AND messages.receiver_id = %s)
               OR (messages.sender_id = %s AND messages.receiver_id = %s)
            ORDER BY messages.created_at ASC, messages.id ASC
            """,
            (user_id, with_user, with_user, user_id),
        )
        rows = cur.fetchall()

    if marked_count > 0:
        await send_ws_to_user(with_user, {"type": "messages_read", "reader_id": user_id, "with_user_id": with_user})
    return rows


@app.post("/api/messages/mark-read")
async def mark_messages_read(body: MarkReadRequest):
    with get_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE messages SET is_read = 1 WHERE receiver_id = %s AND sender_id = %s AND is_read = 0 RETURNING id",
            (body.user_id, body.with_user),
        )
        updated = len(cur.fetchall())

    if updated > 0:
        await send_ws_to_user(body.with_user, {"type": "messages_read", "reader_id": body.user_id, "with_user_id": body.with_user})
    return {"success": True, "updated": updated}


@app.post("/api/messages")
async def send_message(body: MessageCreateRequest):
    if not body.content.strip():
        raise HTTPException(status_code=400, detail="Dados incompletos para envio de mensagem")
    if body.sender_id == body.receiver_id:
        raise HTTPException(status_code=400, detail="Não é possível enviar mensagens para si mesmo.")

    with get_cursor(commit=True) as cur:
        cur.execute(
            "SELECT id, name, role FROM users WHERE id = ANY(%s::int[])",
            ([body.sender_id, body.receiver_id],),
        )
        users_by_id = {int(r["id"]): r for r in cur.fetchall()}
        if body.sender_id not in users_by_id:
            raise HTTPException(status_code=401, detail="Sessão inválida. Por favor, faça login novamente.")
        if body.receiver_id not in users_by_id:
            raise HTTPException(status_code=404, detail="Destinatário não encontrado.")

        auth_sender = users_by_id[body.sender_id]
        resolved_name = auth_sender.get("name") or body.sender_name or "Usuário"
        resolved_role = auth_sender.get("role") or body.sender_role or "traveler"

        valid_tour_id: Optional[int] = None
        if body.tour_id:
            cur.execute("SELECT id FROM tours WHERE id = %s", (body.tour_id,))
            tour_row = cur.fetchone()
            if tour_row:
                valid_tour_id = tour_row["id"]

        cur.execute(
            """
            INSERT INTO messages (tour_id, sender_id, receiver_id, sender_name, sender_role, content)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                valid_tour_id,
                body.sender_id,
                body.receiver_id,
                resolved_name,
                resolved_role,
                body.content.strip(),
            ),
        )
        msg_id = cur.fetchone()["id"]
        cur.execute(
            """
            SELECT messages.*, tours.title AS tour_title
            FROM messages
            LEFT JOIN tours ON messages.tour_id = tours.id
            WHERE messages.id = %s
            """,
            (msg_id,),
        )
        new_msg = dict(cur.fetchone())

    await broadcast_ws_message(new_msg, body.clientTempId)
    return new_msg


@app.get("/api/conversations")
def list_conversations(user_id: int):
    with get_cursor() as cur:
        cur.execute(
            """
            SELECT DISTINCT
                CASE WHEN sender_id = %s THEN receiver_id ELSE sender_id END AS other_user_id,
                MAX(created_at) AS last_activity
            FROM messages
            WHERE (sender_id = %s OR receiver_id = %s)
              AND sender_id <> receiver_id
            GROUP BY other_user_id
            ORDER BY last_activity DESC
            """,
            (user_id, user_id, user_id),
        )
        contacts = cur.fetchall()

        conversations = []
        for c in contacts:
            other_id = c["other_user_id"]
            cur.execute(
                "SELECT id, name, role, email, avatar, is_verified FROM users WHERE id = %s",
                (other_id,),
            )
            other_user = cur.fetchone()
            if not other_user:
                continue

            cur.execute(
                """
                SELECT messages.*, tours.title AS tour_title
                FROM messages
                LEFT JOIN tours ON messages.tour_id = tours.id
                WHERE (sender_id = %s AND receiver_id = %s) OR (sender_id = %s AND receiver_id = %s)
                ORDER BY created_at DESC, id DESC
                LIMIT 1
                """,
                (user_id, other_id, other_id, user_id),
            )
            last_msg = cur.fetchone()

            cur.execute(
                "SELECT COUNT(*)::int AS c FROM messages WHERE receiver_id = %s AND sender_id = %s AND is_read = 0",
                (user_id, other_id),
            )
            unread = cur.fetchone()["c"]

            conversations.append(
                {
                    "other_user": other_user,
                    "last_message": last_msg,
                    "unread_count": unread,
                    "tour_id": last_msg["tour_id"] if last_msg else None,
                    "tour_title": last_msg["tour_title"] if last_msg else None,
                }
            )
        return conversations


@app.get("/api/unread-messages-count")
def unread_messages_count(user_id: Optional[int] = None):
    if not user_id:
        return {"count": 0}
    with get_cursor() as cur:
        cur.execute(
            "SELECT COUNT(*)::int AS c FROM messages WHERE receiver_id = %s AND sender_id <> %s AND is_read = 0",
            (user_id, user_id),
        )
        return {"count": cur.fetchone()["c"]}


# --- Admin Users CRUD (Travelers, Guides & Admins) ---
@app.get("/api/admin/users")
def admin_list_users(
    role: Optional[str] = None,
    q: Optional[str] = None,
    _: Dict[str, Any] = Depends(require_admin),
):
    where_parts: List[str] = []
    params: List[Any] = []
    clean_role = (role or "").strip().lower()
    if clean_role in {"traveler", "guide", "admin"}:
        where_parts.append("users.role = %s")
        params.append(clean_role)
    clean_q = (q or "").strip()
    if clean_q:
        pattern = f"%{clean_q}%"
        where_parts.append("(users.name ILIKE %s OR users.email ILIKE %s OR COALESCE(users.city, '') ILIKE %s)")
        params.extend([pattern, pattern, pattern])
    where_sql = f"WHERE {' AND '.join(where_parts)}" if where_parts else ""
    with get_cursor() as cur:
        cur.execute(
            f"""
            SELECT
                users.id, users.name, users.email, users.role, users.pix_key, users.is_verified,
                users.verification_status, users.verification_docs, users.provider, users.avatar,
                users.bio, users.city, users.phone, users.cadastur, users.languages, users.specialties,
                users.created_at,
                COUNT(DISTINCT tours.id)::int AS tours_count,
                COUNT(DISTINCT bookings.id)::int AS bookings_count
            FROM users
            LEFT JOIN tours ON tours.guide_id = users.id
            LEFT JOIN bookings ON bookings.traveler_id = users.id
            {where_sql}
            GROUP BY users.id
            ORDER BY users.id DESC
            """,
            tuple(params),
        )
        return cur.fetchall()


@app.post("/api/admin/users", status_code=201)
def admin_create_user(body: AdminUserCreateRequest, _: Dict[str, Any] = Depends(require_admin)):
    clean_name = body.name.strip()
    clean_email = body.email.strip().lower()
    safe_role = body.role if body.role in {"traveler", "guide", "admin"} else "traveler"
    if not clean_name or not EMAIL_REGEX.match(clean_email):
        raise HTTPException(status_code=400, detail="Informe nome e e-mail válido.")
    if len(body.password) < 4 or len(body.password) > 128:
        raise HTTPException(status_code=400, detail="A senha deve ter entre 4 e 128 caracteres.")
    pass_hash = _hash_passcode_scrypt(body.password)
    verified_int = 1 if (body.is_verified or safe_role == "admin") else 0
    ver_status = "verified" if verified_int == 1 else "none"
    try:
        with get_cursor(commit=True) as cur:
            cur.execute(
                f"""
                INSERT INTO users (
                    name, email, password, role, pix_key, avatar, bio, city, phone,
                    cadastur, languages, specialties, is_verified, verification_status, provider
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'local')
                RETURNING {SAFE_USER_RETURNING}
                """,
                (
                    clean_name,
                    clean_email,
                    pass_hash,
                    safe_role,
                    body.pix_key or "",
                    body.avatar or "",
                    body.bio or "",
                    body.city or "",
                    body.phone or "",
                    body.cadastur or "",
                    body.languages or "",
                    body.specialties or "",
                    verified_int,
                    ver_status,
                ),
            )
            created = dict(cur.fetchone())
            created["tours_count"] = 0
            created["bookings_count"] = 0
            return {"success": True, "user": created}
    except pg_errors.UniqueViolation:
        raise HTTPException(status_code=400, detail="Este e-mail já está cadastrado na plataforma.")


@app.put("/api/admin/users/{user_id}")
def admin_update_user(user_id: int, body: AdminUserUpdateRequest, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM users WHERE id = %s", (user_id,))
        cur_row = cur.fetchone()
        if not cur_row:
            raise HTTPException(status_code=404, detail="Usuário não encontrado.")
        next_name = body.name.strip() if body.name is not None else cur_row["name"]
        next_email = body.email.strip().lower() if body.email is not None else cur_row["email"]
        next_role = body.role if body.role in {"traveler", "guide", "admin"} else cur_row["role"]
        if not next_name or not EMAIL_REGEX.match(next_email):
            raise HTTPException(status_code=400, detail="Informe nome e e-mail válido.")

        next_pass = cur_row["password"]
        if body.password is not None and body.password.strip():
            if len(body.password) < 4 or len(body.password) > 128:
                raise HTTPException(status_code=400, detail="A nova senha deve ter entre 4 e 128 caracteres.")
            next_pass = _hash_passcode_scrypt(body.password)

        next_verified = (1 if body.is_verified else 0) if body.is_verified is not None else cur_row.get("is_verified", 0)
        if body.verification_status is not None:
            next_ver_status = body.verification_status
        elif body.is_verified is not None:
            next_ver_status = "verified" if next_verified == 1 else "none"
        else:
            next_ver_status = cur_row.get("verification_status", "none")

        try:
            cur.execute(
                f"""
                UPDATE users
                SET name = %s, email = %s, password = %s, role = %s, pix_key = %s, avatar = %s,
                    bio = %s, city = %s, phone = %s, cadastur = %s, languages = %s,
                    specialties = %s, is_verified = %s, verification_status = %s
                WHERE id = %s
                RETURNING {SAFE_USER_RETURNING}
                """,
                (
                    next_name,
                    next_email,
                    next_pass,
                    next_role,
                    body.pix_key if body.pix_key is not None else cur_row.get("pix_key"),
                    body.avatar if body.avatar is not None else cur_row.get("avatar"),
                    body.bio if body.bio is not None else cur_row.get("bio"),
                    body.city if body.city is not None else cur_row.get("city"),
                    body.phone if body.phone is not None else cur_row.get("phone"),
                    body.cadastur if body.cadastur is not None else cur_row.get("cadastur"),
                    body.languages if body.languages is not None else cur_row.get("languages"),
                    body.specialties if body.specialties is not None else cur_row.get("specialties"),
                    next_verified,
                    next_ver_status,
                    user_id,
                ),
            )
            return {"success": True, "user": cur.fetchone()}
        except pg_errors.UniqueViolation:
            raise HTTPException(status_code=400, detail="Outro usuário já utiliza este e-mail.")


@app.delete("/api/admin/users/{user_id}")
def admin_delete_user(user_id: int, admin_user: Dict[str, Any] = Depends(require_admin)):
    if int(admin_user["id"]) == int(user_id):
        raise HTTPException(status_code=400, detail="Você não pode excluir a sua própria conta administrativa conectada.")
    with get_cursor(commit=True) as cur:
        cur.execute("DELETE FROM users WHERE id = %s RETURNING id", (user_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Usuário não encontrado.")
        return {"success": True}


# --- Admin Messages & Chat Moderation CRUD ---
@app.get("/api/admin/messages")
def admin_list_messages(q: Optional[str] = None, _: Dict[str, Any] = Depends(require_admin)):
    clean_q = (q or "").strip()
    where_sql = ""
    params: List[Any] = []
    if clean_q:
        pattern = f"%{clean_q}%"
        where_sql = """
            WHERE messages.content ILIKE %s
               OR sender.name ILIKE %s OR receiver.name ILIKE %s
               OR sender.email ILIKE %s OR receiver.email ILIKE %s
               OR COALESCE(tours.title, '') ILIKE %s
        """
        params = [pattern, pattern, pattern, pattern, pattern, pattern]
    with get_cursor() as cur:
        cur.execute(
            f"""
            SELECT
                messages.*,
                sender.name AS sender_current_name,
                sender.email AS sender_email,
                sender.role AS sender_current_role,
                receiver.name AS receiver_name,
                receiver.email AS receiver_email,
                receiver.role AS receiver_role,
                tours.title AS tour_title
            FROM messages
            JOIN users AS sender ON messages.sender_id = sender.id
            JOIN users AS receiver ON messages.receiver_id = receiver.id
            LEFT JOIN tours ON messages.tour_id = tours.id
            {where_sql}
            ORDER BY messages.created_at DESC, messages.id DESC
            LIMIT 300
            """,
            tuple(params),
        )
        return cur.fetchall()


@app.post("/api/admin/messages", status_code=201)
async def admin_create_message(body: AdminMessageCreateRequest, admin_user: Dict[str, Any] = Depends(require_admin)):
    s_id = int(body.sender_id or admin_user["id"])
    r_id = int(body.receiver_id)
    clean_content = body.content.strip()
    if s_id <= 0 or r_id <= 0 or not clean_content:
        raise HTTPException(status_code=400, detail="Remetente, destinatário e conteúdo são obrigatórios.")
    if s_id == r_id:
        raise HTTPException(status_code=400, detail="Remetente e destinatário precisam ser usuários diferentes.")

    with get_cursor(commit=True) as cur:
        cur.execute("SELECT id, name, role FROM users WHERE id = ANY(%s::int[])", ([s_id, r_id],))
        users_by_id = {int(u["id"]): u for u in cur.fetchall()}
        if s_id not in users_by_id or r_id not in users_by_id:
            raise HTTPException(status_code=404, detail="Remetente ou destinatário não encontrado.")

        valid_tour_id = None
        if body.tour_id:
            cur.execute("SELECT id FROM tours WHERE id = %s", (body.tour_id,))
            tr = cur.fetchone()
            if tr:
                valid_tour_id = tr["id"]

        s_user = users_by_id[s_id]
        cur.execute(
            """
            INSERT INTO messages (tour_id, sender_id, receiver_id, sender_name, sender_role, content)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (valid_tour_id, s_id, r_id, s_user["name"], s_user["role"], clean_content),
        )
        mid = cur.fetchone()["id"]
        cur.execute(
            """
            SELECT
                messages.*,
                sender.name AS sender_current_name,
                sender.email AS sender_email,
                sender.role AS sender_current_role,
                receiver.name AS receiver_name,
                receiver.email AS receiver_email,
                receiver.role AS receiver_role,
                tours.title AS tour_title
            FROM messages
            JOIN users AS sender ON messages.sender_id = sender.id
            JOIN users AS receiver ON messages.receiver_id = receiver.id
            LEFT JOIN tours ON messages.tour_id = tours.id
            WHERE messages.id = %s
            """,
            (mid,),
        )
        new_msg = dict(cur.fetchone())

    await broadcast_ws_message(new_msg)
    return {"success": True, "message": new_msg}


@app.put("/api/admin/messages/{msg_id}")
def admin_update_message(msg_id: int, body: AdminMessageUpdateRequest, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM messages WHERE id = %s", (msg_id,))
        cur_row = cur.fetchone()
        if not cur_row:
            raise HTTPException(status_code=404, detail="Mensagem não encontrada.")
        next_content = body.content.strip() if body.content is not None else cur_row["content"]
        if not next_content:
            raise HTTPException(status_code=400, detail="O conteúdo da mensagem não pode ficar vazio.")
        next_read = (1 if body.is_read else 0) if body.is_read is not None else cur_row["is_read"]
        cur.execute("UPDATE messages SET content = %s, is_read = %s WHERE id = %s", (next_content, next_read, msg_id))
        cur.execute(
            """
            SELECT
                messages.*,
                sender.name AS sender_current_name,
                sender.email AS sender_email,
                sender.role AS sender_current_role,
                receiver.name AS receiver_name,
                receiver.email AS receiver_email,
                receiver.role AS receiver_role,
                tours.title AS tour_title
            FROM messages
            JOIN users AS sender ON messages.sender_id = sender.id
            JOIN users AS receiver ON messages.receiver_id = receiver.id
            LEFT JOIN tours ON messages.tour_id = tours.id
            WHERE messages.id = %s
            """,
            (msg_id,),
        )
        return {"success": True, "message": cur.fetchone()}


@app.delete("/api/admin/messages/{msg_id}")
def admin_delete_message(msg_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("DELETE FROM messages WHERE id = %s RETURNING id", (msg_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Mensagem não encontrada.")
        return {"success": True}


@app.delete("/api/admin/conversations")
def admin_delete_conversation(user_a: int = Query(...), user_b: int = Query(...), _: Dict[str, Any] = Depends(require_admin)):
    if user_a <= 0 or user_b <= 0:
        raise HTTPException(status_code=400, detail="Informe os dois usuários da conversa.")
    with get_cursor(commit=True) as cur:
        cur.execute(
            """
            DELETE FROM messages
            WHERE (sender_id = %s AND receiver_id = %s)
               OR (sender_id = %s AND receiver_id = %s)
            RETURNING id
            """,
            (user_a, user_b, user_b, user_a),
        )
        deleted = cur.fetchall()
        return {"success": True, "deleted_count": len(deleted)}


# --- Admin Uploaded Media CRUD ---
@app.get("/api/admin/media")
def admin_list_media(_: Dict[str, Any] = Depends(require_admin)):
    with get_cursor() as cur:
        cur.execute(
            "SELECT id, filename, mime_type, size_bytes, created_at FROM uploaded_media ORDER BY created_at DESC, id DESC"
        )
        return [{**dict(r), "url": f"/uploads/{r['filename']}"} for r in cur.fetchall()]


@app.post("/api/admin/media", status_code=201)
def admin_create_media(body: AdminMediaCreateRequest, _: Dict[str, Any] = Depends(require_admin)):
    if not body.base64:
        raise HTTPException(status_code=400, detail="Dados da imagem não fornecidos")
    clean_b64 = body.base64
    ext = "jpg"
    resolved_mime = body.mimeType or "image/jpeg"
    if ";base64," in body.base64:
        header, clean_b64 = body.base64.split(";base64,", 1)
        mime = header.replace("data:", "")
        if mime:
            resolved_mime = mime
        if "png" in mime:
            ext = "png"
        elif "webp" in mime:
            ext = "webp"
        elif "gif" in mime:
            ext = "gif"
    elif "png" in resolved_mime:
        ext = "png"
    elif "webp" in resolved_mime:
        ext = "webp"
    elif "gif" in resolved_mime:
        ext = "gif"

    raw_custom = (body.filename or "").strip()
    sanitized_base = re.sub(r"[^a-zA-Z0-9._-]", "_", raw_custom).strip("_")[:80]
    if sanitized_base:
        safe_name = sanitized_base if re.search(r"\.(png|jpe?g|webp|gif)$", sanitized_base, re.I) else f"{sanitized_base}.{ext}"
    else:
        safe_name = f"admin_media_{int(time.time() * 1000)}_{secrets.token_hex(3)}.{ext}"

    binary_data = base64.b64decode(clean_b64)
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT id FROM uploaded_media WHERE filename = %s", (safe_name,))
        if cur.fetchone():
            safe_name = f"{int(time.time() * 1000)}_{safe_name}"
        cur.execute(
            """
            INSERT INTO uploaded_media (filename, mime_type, data, size_bytes)
            VALUES (%s, %s, %s, %s)
            RETURNING id, filename, mime_type, size_bytes, created_at
            """,
            (safe_name, resolved_mime, binary_data, len(binary_data)),
        )
        item = dict(cur.fetchone())
        item["url"] = f"/uploads/{item['filename']}"
        return {"success": True, "media": item}


@app.put("/api/admin/media/{media_id}")
def admin_rename_media(media_id: int, body: AdminMediaUpdateRequest, _: Dict[str, Any] = Depends(require_admin)):
    sanitized = re.sub(r"[^a-zA-Z0-9._-]", "_", body.filename.strip()).strip("_")[:100]
    if not sanitized:
        raise HTTPException(status_code=400, detail="Informe um nome de arquivo válido.")
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT id, filename FROM uploaded_media WHERE id = %s", (media_id,))
        cur_row = cur.fetchone()
        if not cur_row:
            raise HTTPException(status_code=404, detail="Mídia não encontrada.")
        cur_ext = os.path.splitext(cur_row["filename"])[1] or ".jpg"
        final_name = sanitized if os.path.splitext(sanitized)[1] else f"{sanitized}{cur_ext}"
        try:
            cur.execute(
                """
                UPDATE uploaded_media SET filename = %s WHERE id = %s
                RETURNING id, filename, mime_type, size_bytes, created_at
                """,
                (final_name, media_id),
            )
            item = dict(cur.fetchone())
            item["url"] = f"/uploads/{item['filename']}"
            return {"success": True, "media": item}
        except pg_errors.UniqueViolation:
            raise HTTPException(status_code=400, detail="Já existe um arquivo com este nome.")


@app.delete("/api/admin/media/{media_id}")
def admin_delete_media(media_id: int, _: Dict[str, Any] = Depends(require_admin)):
    with get_cursor(commit=True) as cur:
        cur.execute("DELETE FROM uploaded_media WHERE id = %s RETURNING id", (media_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Mídia não encontrada.")
        return {"success": True}


# --- Institutional Pages / CMS ---
def _parse_page_row(row: Dict[str, Any]) -> Dict[str, Any]:
    item = dict(row)
    try:
        item["content"] = json.loads(item.get("content_json") or "{}")
    except Exception:
        item["content"] = {}
    return item


@app.get("/api/pages")
def list_public_pages():
    with get_cursor() as cur:
        cur.execute("SELECT * FROM site_pages WHERE is_published = 1 ORDER BY id ASC")
        return [_parse_page_row(r) for r in cur.fetchall()]


@app.get("/api/pages/{slug}")
def get_public_page(slug: str):
    clean_slug = slug.strip().lower()
    with get_cursor() as cur:
        cur.execute("SELECT * FROM site_pages WHERE slug = %s AND is_published = 1 LIMIT 1", (clean_slug,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Página não encontrada.")
        return _parse_page_row(row)


@app.get("/api/admin/pages")
def admin_list_pages(_: Dict[str, Any] = Depends(require_admin)):
    with get_cursor() as cur:
        cur.execute("SELECT * FROM site_pages ORDER BY id ASC")
        return [_parse_page_row(r) for r in cur.fetchall()]


@app.post("/api/admin/pages", status_code=201)
def admin_create_page(body: AdminPageCreateRequest, _: Dict[str, Any] = Depends(require_admin)):
    clean_slug = re.sub(r"[^a-z0-9-]+", "-", body.slug.strip().lower()).strip("-")
    clean_title = body.title.strip()
    if not clean_slug or not clean_title:
        raise HTTPException(status_code=400, detail="Slug e título são obrigatórios.")
    serialized_content = (
        json.dumps(body.content, ensure_ascii=False)
        if body.content is not None
        else (body.content_json if body.content_json is not None else "{}")
    )
    pub_flag = 0 if body.is_published == 0 else 1
    try:
        with get_cursor(commit=True) as cur:
            cur.execute(
                """
                INSERT INTO site_pages (slug, title, subtitle, hero_image_url, content_json, is_published)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING *
                """,
                (clean_slug, clean_title, (body.subtitle or "").strip(), (body.hero_image_url or "").strip(), serialized_content, pub_flag),
            )
            return {"success": True, "page": _parse_page_row(cur.fetchone())}
    except pg_errors.UniqueViolation:
        raise HTTPException(status_code=400, detail="Já existe uma página cadastrada com este slug.")


@app.put("/api/admin/pages/{slug}")
def admin_update_page(slug: str, body: AdminPageUpdateRequest, _: Dict[str, Any] = Depends(require_admin)):
    clean_slug = slug.strip().lower()
    with get_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM site_pages WHERE slug = %s", (clean_slug,))
        cur_row = cur.fetchone()
        if not cur_row:
            raise HTTPException(status_code=404, detail="Página não encontrada.")
        next_title = body.title.strip() if body.title is not None else cur_row["title"]
        if not next_title:
            raise HTTPException(status_code=400, detail="O título da página não pode ficar vazio.")
        next_subtitle = body.subtitle.strip() if body.subtitle is not None else (cur_row.get("subtitle") or "")
        next_hero = body.hero_image_url.strip() if body.hero_image_url is not None else (cur_row.get("hero_image_url") or "")
        next_cjson = (
            json.dumps(body.content, ensure_ascii=False)
            if body.content is not None
            else (body.content_json if body.content_json is not None else cur_row["content_json"])
        )
        next_pub = (1 if body.is_published else 0) if body.is_published is not None else cur_row["is_published"]
        cur.execute(
            """
            UPDATE site_pages
            SET title = %s, subtitle = %s, hero_image_url = %s, content_json = %s, is_published = %s, updated_at = CURRENT_TIMESTAMP
            WHERE slug = %s
            RETURNING *
            """,
            (next_title, next_subtitle, next_hero, next_cjson, next_pub, clean_slug),
        )
        return {"success": True, "page": _parse_page_row(cur.fetchone())}


@app.delete("/api/admin/pages/{slug}")
def admin_delete_page(slug: str, _: Dict[str, Any] = Depends(require_admin)):
    clean_slug = slug.strip().lower()
    if clean_slug in {"home", "about", "help", "terms", "privacy"}:
        raise HTTPException(
            status_code=400,
            detail="Páginas principais do sistema não podem ser excluídas, apenas editadas ou despublicadas.",
        )
    with get_cursor(commit=True) as cur:
        cur.execute("DELETE FROM site_pages WHERE slug = %s RETURNING id", (clean_slug,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Página não encontrada.")
        return {"success": True}


async def handle_ws_session(websocket: WebSocket):
    await websocket.accept()
    current_user_id: Optional[int] = None

    def register_socket(uid: int):
        nonlocal current_user_id
        if current_user_id is not None and current_user_id != uid and current_user_id in connected_users:
            connected_users[current_user_id].discard(websocket)
        current_user_id = uid
        connected_users.setdefault(current_user_id, set()).add(websocket)

    query_uid = websocket.query_params.get("userId")
    if query_uid and query_uid.isdigit() and int(query_uid) > 0:
        register_socket(int(query_uid))

    try:
        while True:
            raw = await websocket.receive_text()
            msg = json.loads(raw)
            msg_type = msg.get("type")
            if msg_type == "ping":
                await websocket.send_text(json.dumps({"type": "pong"}))
            elif msg_type == "auth":
                uid = int(msg["userId"])
                if uid > 0:
                    register_socket(uid)
                    await websocket.send_text(json.dumps({"type": "auth_ok", "userId": uid}))
            elif msg_type == "mark_read":
                uid = int(msg.get("userId") or current_user_id or 0)
                with_uid = int(msg.get("withUserId") or 0)
                if uid > 0 and with_uid > 0:
                    with get_cursor(commit=True) as cur:
                        cur.execute(
                            "UPDATE messages SET is_read = 1 WHERE receiver_id = %s AND sender_id = %s AND is_read = 0 RETURNING id",
                            (uid, with_uid),
                        )
                        updated = len(cur.fetchall())
                    if updated > 0:
                        await send_ws_to_user(with_uid, {"type": "messages_read", "reader_id": uid, "with_user_id": with_uid})
            elif msg_type == "chat_message":
                payload = msg.get("payload", {})
                s_id = int(payload.get("sender_id") or current_user_id or 0)
                r_id = int(payload.get("receiver_id") or 0)
                content = (payload.get("content") or "").strip()
                client_temp_id = payload.get("clientTempId")
                if s_id <= 0 or r_id <= 0 or not content:
                    await websocket.send_text(json.dumps({"type": "chat_error", "error": "Dados incompletos para envio.", "clientTempId": client_temp_id}))
                    continue
                if s_id == r_id:
                    await websocket.send_text(json.dumps({"type": "chat_error", "error": "Não é possível enviar mensagens para si mesmo.", "clientTempId": client_temp_id}))
                    continue

                register_socket(s_id)
                with get_cursor(commit=True) as cur:
                    cur.execute("SELECT id, name, role FROM users WHERE id = ANY(%s::int[])", ([s_id, r_id],))
                    users_by_id = {int(r["id"]): r for r in cur.fetchall()}
                    if s_id not in users_by_id or r_id not in users_by_id:
                        await websocket.send_text(json.dumps({"type": "chat_error", "error": "Remetente ou destinatário não encontrado.", "clientTempId": client_temp_id}))
                        continue

                    auth_sender = users_by_id[s_id]
                    resolved_name = auth_sender.get("name") or payload.get("sender_name") or "Usuário"
                    resolved_role = auth_sender.get("role") or payload.get("sender_role") or "traveler"
                    valid_tour_id = None
                    if payload.get("tour_id"):
                        cur.execute("SELECT id FROM tours WHERE id = %s", (int(payload["tour_id"]),))
                        tr = cur.fetchone()
                        if tr:
                            valid_tour_id = tr["id"]

                    cur.execute(
                        """
                        INSERT INTO messages (tour_id, sender_id, receiver_id, sender_name, sender_role, content)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        RETURNING id
                        """,
                        (valid_tour_id, s_id, r_id, resolved_name, resolved_role, content),
                    )
                    msg_id = cur.fetchone()["id"]
                    cur.execute(
                        """
                        SELECT messages.*, tours.title AS tour_title
                        FROM messages
                        LEFT JOIN tours ON messages.tour_id = tours.id
                        WHERE messages.id = %s
                        """,
                        (msg_id,),
                    )
                    inserted = dict(cur.fetchone())

                await broadcast_ws_message(inserted, client_temp_id)
    except WebSocketDisconnect:
        pass
    finally:
        if current_user_id is not None and current_user_id in connected_users:
            connected_users[current_user_id].discard(websocket)
            if not connected_users[current_user_id]:
                connected_users.pop(current_user_id, None)


@app.websocket("/ws/chat")
async def websocket_chat_endpoint(websocket: WebSocket):
    await handle_ws_session(websocket)


@app.websocket("/")
async def websocket_endpoint(websocket: WebSocket):
    await handle_ws_session(websocket)


# --- Servir build estático do frontend (../dist) caso exista ---
DIST_DIR = Path(__file__).resolve().parent.parent / "dist"
if DIST_DIR.exists():
    assets_dir = DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def spa_fallback(request: Request, full_path: str):
        if full_path.startswith("api/") or full_path.startswith("uploads/"):
            raise HTTPException(status_code=404, detail="Not found")
        index_file = DIST_DIR / "index.html"
        if index_file.exists():
            return FileResponse(str(index_file))
        raise HTTPException(status_code=404, detail="Not found")


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
