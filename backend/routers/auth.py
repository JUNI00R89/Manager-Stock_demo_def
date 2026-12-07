from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, StringConstraints

from backend.core.config import DEFAULT_TAX_RATE
from backend.core.context import current_identity
from backend.core.db import audit, connection
from backend.core.rate_limit import (
    client_ip,
    failed_logins_by_email,
    failed_logins_by_ip,
    registrations_by_ip,
    too_many_attempts,
)
from backend.core.security import TERMS_VERSION, hash_new_password, issue_session, public_user, verify_password
from backend.schemas import LoginPayload, RegisterPayload
from backend.services.subscriptions import subscription_for_business


router = APIRouter()


def _now_utc() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def make_auth_response(conn: sqlite3.Connection, user_row: sqlite3.Row, persistent: bool = False) -> dict:
    token = issue_session(conn, user_row["id"], persistent)
    return {"access_token": token, "token_type": "bearer", "user": public_user(user_row, conn)}


@router.post("/api/auth/register", status_code=201)
def register(payload: RegisterPayload, request: Request):
    ip = client_ip(request)
    wait = registrations_by_ip.acquire(ip)
    if wait:
        raise too_many_attempts(wait, "Se crearon demasiadas cuentas desde este equipo.")
    if payload.acceptTerms is False:
        raise HTTPException(422, "Para crear la cuenta debes aceptar los Términos y la Política de tratamiento de datos.")
    try:
        password_hash = hash_new_password(payload.password)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    business_id = f"NEG-{uuid.uuid4().hex[:12].upper()}"
    user_id = f"USR-{uuid.uuid4().hex[:12].upper()}"
    business_name = (payload.businessName or f"Negocio de {payload.name.strip()}").strip()
    with connection() as conn:
        conn.execute("BEGIN IMMEDIATE")
        exists = conn.execute("SELECT id FROM auth_users WHERE email=?", (payload.email,)).fetchone()
        if exists:
            conn.rollback()
            raise HTTPException(409, "Ya existe una cuenta con ese correo.")
        conn.execute("INSERT INTO businesses (id,name,business_type,currency,tax_rate,settings_json,active) VALUES (?,?,?,?,?,'{}',1)",
                     (business_id, business_name, "retail", "COP", DEFAULT_TAX_RATE))
        subscription_for_business(conn, business_id)  # empieza la prueba gratis de 30 días
        accepted = (_now_utc(), TERMS_VERSION) if payload.acceptTerms else (None, None)
        conn.execute("INSERT INTO auth_users (id,business_id,full_name,email,password_hash,role,terms_accepted_at,terms_version) VALUES (?,?,?,?,?,'owner',?,?)",
                     (user_id, business_id, payload.name.strip(), payload.email, password_hash, *accepted))
        user_row = conn.execute("SELECT * FROM auth_users WHERE id=?", (user_id,)).fetchone()
        response = make_auth_response(conn, user_row)
        conn.commit()
        return response


@router.post("/api/auth/login")
def login(payload: LoginPayload, request: Request):
    ip = client_ip(request)
    # El intento se cuenta ANTES de verificar la contraseña (y se descuenta si es
    # correcta): así un correo bloqueado no se puede seguir probando, ni siquiera
    # con muchas peticiones simultáneas.
    wait = failed_logins_by_email.acquire(payload.email)
    if not wait:
        wait = failed_logins_by_ip.acquire(ip)
        if wait:
            failed_logins_by_email.release(payload.email)  # no se llegó a probar la contraseña
    if wait:
        raise too_many_attempts(wait, "Demasiados intentos fallidos de inicio de sesión.")
    with connection() as conn:
        row = conn.execute("SELECT * FROM auth_users WHERE email=?", (payload.email,)).fetchone()
        if not row or not row["active"] or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(401, "Correo o contraseña incorrectos.")
        failed_logins_by_email.reset(payload.email)
        failed_logins_by_ip.release(ip)
        if row["business_id"]:
            business = conn.execute("SELECT active FROM businesses WHERE id=?", (row["business_id"],)).fetchone()
            if not business:
                raise HTTPException(403, "El negocio asignado a esta cuenta no existe.")
            if not business["active"] and row["role"] != "owner":
                raise HTTPException(403, "El negocio está suspendido. Solo el propietario puede acceder al centro de revisión.")
        return make_auth_response(conn, row, payload.remember)


@router.get("/api/auth/me")
def auth_me():
    identity = current_identity()
    with connection() as conn:
        row = conn.execute("SELECT * FROM auth_users WHERE id=?", (identity["id"],)).fetchone()
        if not row:
            raise HTTPException(401, "La cuenta ya no existe.")
        return public_user(row, conn)


class NavPreferencesPayload(BaseModel):
    hiddenNav: list[Annotated[str, StringConstraints(pattern=r"^/[a-z0-9/-]{1,60}$")]] = Field(max_length=60)


ALWAYS_VISIBLE = {"/dashboard", "/settings"}  # never hidden, so a user can always undo the change


@router.put("/api/auth/me/preferences")
def save_nav_preferences(payload: NavPreferencesPayload):
    hidden = [path for path in dict.fromkeys(payload.hiddenNav) if path not in ALWAYS_VISIBLE]
    identity = current_identity()
    with connection() as conn:
        conn.execute("UPDATE auth_users SET hidden_nav=? WHERE id=?", (json.dumps(hidden), identity["id"]))
        conn.commit()
        return public_user(conn.execute("SELECT * FROM auth_users WHERE id=?", (identity["id"],)).fetchone(), conn)


class ChangePasswordPayload(BaseModel):
    currentPassword: str = Field(min_length=1, max_length=128)
    newPassword: str = Field(min_length=8, max_length=128)


@router.post("/api/auth/me/password")
def change_own_password(payload: ChangePasswordPayload):
    """Needs the current password; keeps this device signed in and closes every other session."""
    identity = current_identity()
    with connection() as conn:
        row = conn.execute("SELECT email,password_hash FROM auth_users WHERE id=?", (identity["id"],)).fetchone()
        wait = failed_logins_by_email.acquire(row["email"])
        if wait:
            raise too_many_attempts(wait, "Demasiados intentos con una contraseña incorrecta.")
        if not verify_password(payload.currentPassword, row["password_hash"]):
            raise HTTPException(400, "La contraseña actual no es correcta.")
        failed_logins_by_email.reset(row["email"])
        if payload.newPassword == payload.currentPassword:
            raise HTTPException(422, "La nueva contraseña debe ser distinta de la actual.")
        try:
            password_hash = hash_new_password(payload.newPassword)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        conn.execute("UPDATE auth_users SET password_hash=? WHERE id=?", (password_hash, identity["id"]))
        closed = conn.execute("DELETE FROM auth_sessions WHERE user_id=? AND token_hash<>?", (identity["id"], identity["token_hash"])).rowcount
        if identity.get("business_id"):  # the platform SUPERADMIN has no business audit log
            audit(conn, "password_change", "user", identity["id"], {"closedSessions": closed})
    return {"ok": True, "closedSessions": closed}


class AcceptTermsPayload(BaseModel):
    version: str = Field(min_length=1, max_length=20)


@router.post("/api/auth/me/accept-terms")
def accept_terms(payload: AcceptTermsPayload):
    """Cuentas creadas antes de los términos (o desde una app anterior): aceptan la versión vigente al entrar."""
    if payload.version != TERMS_VERSION:
        raise HTTPException(409, "Los términos cambiaron. Recarga la página para leer la versión vigente.")
    identity = current_identity()
    with connection() as conn:
        conn.execute("UPDATE auth_users SET terms_accepted_at=?, terms_version=? WHERE id=?", (_now_utc(), TERMS_VERSION, identity["id"]))
        if identity.get("business_id"):
            audit(conn, "terms_accept", "user", identity["id"], {"version": TERMS_VERSION})
        return public_user(conn.execute("SELECT * FROM auth_users WHERE id=?", (identity["id"],)).fetchone(), conn)


@router.post("/api/auth/logout-all")
def auth_logout_everywhere():
    """Signs out every other device (stolen phone, shared computer); this one stays signed in."""
    identity = current_identity()
    with connection() as conn:
        closed = conn.execute("DELETE FROM auth_sessions WHERE user_id=? AND token_hash<>?", (identity["id"], identity["token_hash"])).rowcount
        if identity.get("business_id"):
            audit(conn, "logout_all", "user", identity["id"], {"closedSessions": closed})
    return {"ok": True, "closedSessions": closed}


@router.post("/api/auth/logout")
def auth_logout():
    identity = current_identity()
    with connection() as conn:
        conn.execute("DELETE FROM auth_sessions WHERE token_hash=?", (identity["token_hash"],))
    return {"ok": True}
