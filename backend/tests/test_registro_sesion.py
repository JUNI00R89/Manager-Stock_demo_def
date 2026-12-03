"""Registro y sesión: contraseñas seguras, aceptación de términos, "mantener sesión" y renovación con el uso."""
from __future__ import annotations

import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="manager-stock-registro-test-")
os.environ["MANAGER_STOCK_DB"] = str(Path(TEMP.name) / "manager_stock_test.db")
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from backend.core import rate_limit  # noqa: E402
from backend.core.db import connection  # noqa: E402
from backend.core.security import TERMS_VERSION, hash_password  # noqa: E402
from backend.main import app  # noqa: E402

PASSWORD = "PruebaSegura123!"


def register(client: TestClient, email: str, password: str = PASSWORD, **extra):
    return client.post("/api/auth/register", json={"name": "Dueña Registro", "email": email, "password": password, **extra})


def hours_left(user_id: str, persistent: bool = False) -> float:
    """Horas que le quedan a la sesión más larga del usuario de ese tipo (normal o «mantener sesión»)."""
    with connection() as conn:
        row = conn.execute("SELECT MAX(expires_at) FROM auth_sessions WHERE user_id=? AND persistent=?", (user_id, int(persistent))).fetchone()
    return (datetime.fromisoformat(row[0]) - datetime.now(timezone.utc)).total_seconds() / 3600


def check_passwords(client: TestClient) -> None:
    # Menos de 8 caracteres lo rechaza la validación del formulario (422) antes de llegar a estas reglas.
    assert register(client, "corta@test.local", "corta1", acceptTerms=True).status_code == 422
    for weak, reason in [("solamenteletras", "letras y números"), ("12345678", "letras y números"),
                         ("Password123", "común"), ("aaaa1111", "repite")]:
        response = register(client, f"debil-{weak}@test.local", weak, acceptTerms=True)
        assert response.status_code == 422 and reason in response.text, (weak, response.text)
    assert register(client, "fuerte@test.local", acceptTerms=True).status_code == 201

    # Una cuenta antigua con una contraseña que hoy no pasaría las reglas sigue entrando.
    with connection() as conn:
        business_id = conn.execute("SELECT business_id FROM auth_users WHERE email='fuerte@test.local'").fetchone()[0]
        conn.execute("INSERT INTO auth_users (id,business_id,full_name,email,password_hash,role) VALUES ('USR-VIEJO',?,?,?,?,'cashier')",
                     (business_id, "Cajero Antiguo", "antiguo@test.local", hash_password("solamenteletras")))
    assert client.post("/api/auth/login", json={"email": "antiguo@test.local", "password": "solamenteletras"}).status_code == 200

    # Las reglas también aplican al cambiar la propia contraseña y cuando el dueño restablece la de un empleado.
    owner = client.post("/api/auth/login", json={"email": "fuerte@test.local", "password": PASSWORD}).json()["access_token"]
    headers = {"Authorization": f"Bearer {owner}"}
    weak_change = client.post("/api/auth/me/password", headers=headers, json={"currentPassword": PASSWORD, "newPassword": "12345678"})
    assert weak_change.status_code == 422, weak_change.text
    weak_reset = client.post("/api/users/USR-VIEJO/password", headers=headers, json={"newPassword": "password123"})
    assert weak_reset.status_code == 422, weak_reset.text
    assert client.post("/api/users/USR-VIEJO/password", headers=headers, json={"newPassword": "CajeroNuevo2026"}).status_code == 200


def check_terms(client: TestClient) -> None:
    refused = register(client, "rechaza@test.local", acceptTerms=False)
    assert refused.status_code == 422 and "Términos" in refused.text

    accepted = register(client, "acepta@test.local", acceptTerms=True).json()["user"]
    assert accepted["termsVersion"] == TERMS_VERSION and accepted["termsAcceptedAt"]

    # Una app anterior que no envía el campo: la cuenta se crea y la aceptación se pide al entrar.
    legacy = register(client, "app-vieja@test.local").json()
    assert legacy["user"]["termsAcceptedAt"] is None
    headers = {"Authorization": f"Bearer {legacy['access_token']}"}
    assert client.post("/api/auth/me/accept-terms", headers=headers, json={"version": "2000-01-01"}).status_code == 409
    after = client.post("/api/auth/me/accept-terms", headers=headers, json={"version": TERMS_VERSION})
    assert after.status_code == 200 and after.json()["termsVersion"] == TERMS_VERSION
    assert client.get("/api/auth/me", headers=headers).json()["termsAcceptedAt"]


def check_sessions(client: TestClient) -> None:
    rate_limit.reset_all()
    user = register(client, "sesion@test.local", acceptTerms=True).json()["user"]["id"]
    assert 11.9 < hours_left(user) <= 12, "una sesión normal dura 12 horas"

    remembered = client.post("/api/auth/login", json={"email": "sesion@test.local", "password": PASSWORD, "remember": True})
    assert remembered.status_code == 200
    assert 29 * 24 < hours_left(user, persistent=True) <= 30 * 24, "con 'mantener sesión iniciada' dura 30 días"

    token = client.post("/api/auth/login", json={"email": "sesion@test.local", "password": PASSWORD}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    response = client.get("/api/auth/me", headers=headers)
    assert response.headers.get("X-Session-Expires"), "el frontend necesita el vencimiento para avisar"

    # Con el uso, una sesión a punto de vencer se renueva por otras 12 horas.
    soon = (datetime.now(timezone.utc) + timedelta(minutes=20)).isoformat(timespec="seconds")
    with connection() as conn:
        conn.execute("UPDATE auth_sessions SET expires_at=? WHERE user_id=? AND persistent=0", (soon, user))
    renewed = client.get("/api/auth/me", headers=headers)
    assert renewed.status_code == 200
    assert 11.9 < hours_left(user) <= 12, "la sesión debe renovarse con el uso"
    assert datetime.fromisoformat(renewed.headers["X-Session-Expires"]) > datetime.now(timezone.utc) + timedelta(hours=11)

    # Una sesión ya vencida no se revive.
    past = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat(timespec="seconds")
    with connection() as conn:
        conn.execute("UPDATE auth_sessions SET expires_at=? WHERE user_id=? AND persistent=0", (past, user))
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def run() -> None:
    with TestClient(app) as client:
        rate_limit.reset_all()
        check_passwords(client)
        rate_limit.reset_all()
        check_terms(client)
        check_sessions(client)
    print("OK: contraseñas seguras al crear y cambiar, cuentas antiguas siguen entrando, términos aceptados o pedidos al entrar, sesión de 12 h o 30 días y renovación con el uso.")
    TEMP.cleanup()


if __name__ == "__main__":
    run()
