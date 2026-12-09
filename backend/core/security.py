from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone

from backend.core.context import current_identity
from backend.core.db import connection, timestamp_iso


# Sesiones: 12 h sin actividad, o 30 días si se marca "Mantener sesión iniciada".
# Cada petición renueva el plazo (ver renew_session_if_due), así nadie pierde la sesión a mitad de un turno.
SESSION_HOURS = 12
PERSISTENT_SESSION_DAYS = 30
# Versión vigente de los Términos y la Política de tratamiento de datos (páginas /terminos y /privacidad).
TERMS_VERSION = "2026-11-30"

# Contraseñas que aparecen primero en cualquier diccionario de ataque.
COMMON_PASSWORDS = {
    "12345678", "123456789", "1234567890", "87654321", "11111111", "00000000", "12341234",
    "password", "password1", "password12", "password123", "passw0rd", "qwerty123", "qwertyuiop",
    "abc12345", "abcd1234", "a1234567", "1q2w3e4r", "1qaz2wsx", "iloveyou1", "admin123", "admin1234",
    "contraseña", "contrasena", "contrasena1", "contraseña1", "colombia1", "colombia123",
    "managerstock", "managerstock1", "manager123", "bienvenido1", "hola1234", "tequiero1",
}


def password_problem(password: str) -> str | None:
    """Motivo por el que una contraseña nueva no sirve, o None si sirve.
    Se aplica al crear o cambiar contraseñas; las cuentas que ya existen siguen entrando igual."""
    if len(password) < 8:
        return "La contraseña debe tener al menos 8 caracteres."
    if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        return "La contraseña debe combinar letras y números."
    if len(set(password)) < 4:
        return "La contraseña repite demasiado los mismos caracteres."
    if password.lower() in COMMON_PASSWORDS:
        return "Esa contraseña es demasiado común. Elige otra."
    return None


def hash_password(password: str, salt: str | None = None) -> str:
    if len(password) < 8:
        raise ValueError("La contraseña debe tener al menos 8 caracteres.")
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 310_000).hex()
    return f"pbkdf2_sha256$310000${salt}${digest}"


def hash_pin(pin: str) -> str:
    """PIN del personal del restaurante (4 a 8 números): mismo cifrado que las contraseñas, sin su largo mínimo."""
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), bytes.fromhex(salt), 310_000).hex()
    return f"pbkdf2_sha256$310000${salt}${digest}"


def hash_new_password(password: str) -> str:
    """Para contraseñas que se crean o cambian: aplica password_problem y luego cifra."""
    problem = password_problem(password)
    if problem:
        raise ValueError(problem)
    return hash_password(password)


def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, rounds, salt, expected = stored.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), int(rounds)).hex()
        return hmac.compare_digest(digest, expected)
    except (ValueError, TypeError):
        return False


def public_user(row: sqlite3.Row, conn: sqlite3.Connection | None = None) -> dict:
    keys = set(row.keys())
    result = {
        "id": row["id"], "email": row["email"], "name": row["full_name"],
        "role": row["role"], "businessId": row["business_id"],
        "active": bool(row["active"]), "subscription": "basic",
    }
    custom_role_id = row["custom_role_id"] if "custom_role_id" in keys else None
    result["customRoleId"] = custom_role_id
    try:
        result["hiddenNav"] = json.loads(row["hidden_nav"]) if "hidden_nav" in keys else []
    except json.JSONDecodeError:
        result["hiddenNav"] = []
    result["termsAcceptedAt"] = row["terms_accepted_at"] if "terms_accepted_at" in keys else None
    result["termsVersion"] = row["terms_version"] if "terms_version" in keys else None
    result["screen"] = row["app_screen"] if "app_screen" in keys else "full"
    result["customRoleName"] = None
    result["permissions"] = []
    result["businessActive"] = True
    result["suspensionReason"] = ""
    result["suspensionDescription"] = ""
    result["suspendedAt"] = None
    # Prueba gratis o plan vencido: el negocio solo puede consultar hasta que se pague un plan.
    result["readOnly"] = False
    result["trialEndsAt"] = None
    if conn is not None and custom_role_id:
        custom_role = conn.execute(
            "SELECT name,permissions_json FROM custom_roles WHERE id=? AND business_id=?",
            (custom_role_id, row["business_id"]),
        ).fetchone()
        if custom_role:
            result["customRoleName"] = custom_role["name"]
            try:
                result["permissions"] = json.loads(custom_role["permissions_json"] or "[]")
            except json.JSONDecodeError:
                result["permissions"] = []
    if conn is not None and row["business_id"]:
        business = conn.execute(
            "SELECT active,suspension_reason,suspension_description,suspended_at,business_type FROM businesses WHERE id=?",
            (row["business_id"],),
        ).fetchone()
        if business:
            result["businessActive"] = bool(business["active"])
            if result.get("role") == "cashier" and not custom_role_id:
                result["permissions"] = sorted(base_employee_permissions(business["business_type"]))
            result["suspensionReason"] = business["suspension_reason"] or ""
            result["suspensionDescription"] = business["suspension_description"] or ""
            result["suspendedAt"] = timestamp_iso(business["suspended_at"])
        from backend.services.subscriptions import plan_in_force

        subscription = conn.execute("SELECT plan_id,status,expires_at FROM business_subscriptions WHERE business_id=?", (row["business_id"],)).fetchone()
        if subscription:
            result["readOnly"] = not plan_in_force(subscription["plan_id"], subscription["status"], subscription["expires_at"])
            if subscription["plan_id"] == "trial" and subscription["expires_at"]:
                result["trialEndsAt"] = timestamp_iso(subscription["expires_at"])
    return result


DELEGABLE_PERMISSIONS = {
    "customers.view", "customers.manage", "billing.view", "billing.manage", "inventory.count",
    "dashboard.view", "catalog.view", "catalog.create", "catalog.edit",
    "inventory.view", "inventory.edit", "inventory.entry", "inventory.adjust",
    "inventory.delete", "inventory.negative", "purchases.approve",
    "suppliers.view", "suppliers.manage",
    "sales.view", "sales.create", "sales.offline", "sales.cancel", "cash.view", "cash.manage",
    "orders.view", "orders.manage", "reports.view", "activity.view",
    "hotel.view", "hotel.manage", "services.view", "services.manage",
}


# Empleado base (rol «cajero» sin rol personalizado). En tienda y comidas trabaja en la caja; en hotel,
# servicios y bodega eso no sirve, así que recibe lo necesario para su puesto: recepción, agenda u operario.
# La configuración del negocio (habitaciones, catálogo de servicios, ajustes) sigue siendo del dueño.
BASE_EMPLOYEE_PERMISSIONS: dict[str, frozenset[str]] = {
    "hotel": frozenset({"dashboard.view", "customers.view", "customers.manage", "catalog.view", "hotel.view", "hotel.manage",
                        "cash.view", "cash.manage", "sales.view", "sales.create"}),
    "services": frozenset({"dashboard.view", "customers.view", "customers.manage", "catalog.view", "services.view", "services.manage",
                           "cash.view", "cash.manage", "sales.view", "sales.create"}),
    "warehouse": frozenset({"dashboard.view", "customers.view", "catalog.view", "suppliers.view", "inventory.view",
                            "inventory.entry", "inventory.count"}),
}


def base_employee_permissions(business_type: str | None) -> frozenset[str]:
    return BASE_EMPLOYEE_PERMISSIONS.get(business_type or "", frozenset())


def custom_permissions(identity: dict | None = None) -> set[str]:
    """Effective delegated permissions for the signed-in custom role (or the base employee by business type)."""
    identity = identity or current_identity()
    if not identity.get("custom_role_id"):
        if identity.get("role") != "cashier" or not identity.get("business_id"):
            return set()
        with connection() as conn:
            row = conn.execute("SELECT business_type FROM businesses WHERE id=?", (identity["business_id"],)).fetchone()
        return set(base_employee_permissions(row["business_type"] if row else None))
    with connection() as conn:
        row = conn.execute(
            "SELECT permissions_json FROM custom_roles WHERE id=? AND business_id=?",
            (identity["custom_role_id"], identity.get("business_id")),
        ).fetchone()
    try:
        return set(json.loads(row["permissions_json"] or "[]")) if row else set()
    except json.JSONDecodeError:
        return set()


def has_permission(permission: str) -> bool:
    identity = current_identity()
    if identity["role"] in {"owner", "business_admin"}:
        return True
    return permission in custom_permissions(identity)


def can_sell_offline() -> bool:
    """Vender sin conexión: el cajero estándar sí; un rol personalizado solo con el permiso «sales.offline»."""
    identity = current_identity()
    if identity.get("custom_role_id"):
        return "sales.offline" in custom_permissions(identity)
    return identity["role"] in {"owner", "business_admin", "cashier"}


def session_lifetime(persistent: bool) -> timedelta:
    return timedelta(days=PERSISTENT_SESSION_DAYS) if persistent else timedelta(hours=SESSION_HOURS)


def issue_session(conn: sqlite3.Connection, user_id: str, persistent: bool = False) -> str:
    token = secrets.token_urlsafe(36)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    expires = (datetime.now(timezone.utc) + session_lifetime(persistent)).isoformat(timespec="seconds")
    conn.execute("INSERT INTO auth_sessions (token_hash,user_id,expires_at,persistent) VALUES (?,?,?,?)",
                 (token_hash, user_id, expires, 1 if persistent else 0))
    return token


def renew_session_if_due(token_hash: str, expires_at: str, persistent: bool) -> str:
    """Corre el vencimiento con el uso. Solo escribe cuando ya se gastó un 10 % del plazo,
    para no escribir en la base en cada petición. Devuelve el vencimiento vigente."""
    lifetime = session_lifetime(persistent)
    now = datetime.now(timezone.utc)
    try:
        current = datetime.fromisoformat(expires_at)
    except (TypeError, ValueError):
        return expires_at
    if current - now > lifetime * 0.9:
        return expires_at
    renewed = (now + lifetime).isoformat(timespec="seconds")
    with connection() as conn:
        conn.execute("UPDATE auth_sessions SET expires_at=? WHERE token_hash=? AND expires_at>?",
                     (renewed, token_hash, now.isoformat(timespec="seconds")))
    return renewed


def purge_expired_sessions() -> int:
    """Borra las sesiones vencidas; el middleware ya las rechaza, pero sin esto la tabla crece sin límite.

    Usa el mismo formato ISO-UTC que issue_session y la comparación del middleware.
    """
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with connection() as conn:
        return conn.execute("DELETE FROM auth_sessions WHERE expires_at<=?", (now,)).rowcount
