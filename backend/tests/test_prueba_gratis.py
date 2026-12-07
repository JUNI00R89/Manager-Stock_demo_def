"""Prueba gratis de 30 días: al vencer sin pagar el negocio queda en solo consulta y al pagar vuelve con sus datos."""
from __future__ import annotations

import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="manager-stock-prueba-gratis-")
os.environ["MANAGER_STOCK_DB"] = str(Path(TEMP.name) / "manager_stock_test.db")
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from backend.core import rate_limit  # noqa: E402
from backend.main import app, connection, hash_password  # noqa: E402
from backend.services.subscriptions import normalize_all_subscriptions  # noqa: E402

PASSWORD = "PruebaSegura123!"


def close_to(actual: str, expected: datetime, seconds: int = 120) -> bool:
    return abs((datetime.fromisoformat(actual.replace("Z", "+00:00")) - expected).total_seconds()) <= seconds


def login(client: TestClient, email: str) -> dict:
    response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


CONFIG = {
    "type": "restaurant", "name": "Comidas de prueba", "currency": "COP", "taxRate": 0,
    "features": {"inventory": True, "pos": True, "reservations": False, "tables": False, "rooms": False, "warehouse": False, "services": False, "delivery": False},
    "foodConfig": {"serviceModes": ["mostrador"], "foodTypes": ["hamburguesas"], "activeModules": ["menu", "caja", "inventario", "pedidos"], "displayLabel": "Negocio de comidas"},
}


def register(client: TestClient, email: str) -> tuple[dict, dict]:
    rate_limit.reset_all()
    response = client.post("/api/auth/register", json={"name": "Dueña", "email": email, "password": PASSWORD})
    assert response.status_code == 201, response.text
    owner = {"Authorization": f"Bearer {response.json()['access_token']}"}
    configured = client.put("/api/business/config", headers=owner, json=CONFIG)
    assert configured.status_code == 200, configured.text
    return owner, response.json()["user"]


def expire(business_id: str) -> None:
    past = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat(timespec="seconds")
    with connection() as conn:
        conn.execute("UPDATE business_subscriptions SET expires_at=? WHERE business_id=?", (past, business_id))


def new_product(client: TestClient, owner: dict, name: str):
    return client.post("/api/products", headers=owner, json={"name": name, "category": "Hamburguesas", "price": 1000, "cost": 500, "stock": 5, "minStock": 1})


def run() -> None:
    with TestClient(app) as client:
        with connection() as conn:
            conn.execute("INSERT INTO auth_users (id,business_id,full_name,email,password_hash,role) VALUES ('SA-TRIAL',NULL,'Plataforma','sa@trial.local',?,'superadmin')", (hash_password(PASSWORD),))
        sa = login(client, "sa@trial.local")

        # Al registrarse empieza la prueba de 30 días y se avisa la fecha.
        owner, user = register(client, "prueba@trial.local")
        business = user["businessId"]
        in_30_days = datetime.now(timezone.utc) + timedelta(days=30)
        assert user["readOnly"] is False and close_to(user["trialEndsAt"], in_30_days), user
        current = client.get("/api/subscription", headers=owner).json()
        assert current["plan"]["id"] == "trial" and current["status"] == "active" and current["readOnly"] is False, current
        assert close_to(current["expiresAt"], in_30_days)

        # La lista de planes solo ofrece planes de pago: no hay plan gratis para siempre.
        assert {plan["id"] for plan in client.get("/api/subscription/plans").json()} == {"entrepreneur", "business", "enterprise"}
        assert client.put("/api/subscription", headers=owner, json={"planId": "free"}).status_code == 422

        # Durante la prueba se trabaja normal, con usuarios de más (límites del plan Negocio).
        created = new_product(client, owner, "Arroz de la prueba")
        assert created.status_code in (200, 201), created.text
        staff = client.post("/api/users", headers=owner, json={"name": "Cajera", "email": "cajera@trial.local", "password": PASSWORD, "role": "cashier"})
        assert staff.status_code in (200, 201), staff.text

        # Vence sin pagar: solo consulta. No se borra nada.
        expire(business)
        products = client.get("/api/products", headers=owner)
        assert products.status_code == 200 and any(p["name"] == "Arroz de la prueba" for p in products.json()), "the data must stay readable"
        blocked = new_product(client, owner, "No debería crearse")
        assert blocked.status_code == 403 and blocked.json()["code"] == "SUBSCRIPTION_READ_ONLY", blocked.text
        cashier = login(client, "cajera@trial.local")
        assert client.get("/api/products", headers=cashier).status_code == 200
        assert new_product(client, cashier, "Tampoco").status_code == 403
        me = client.get("/api/auth/me", headers=owner).json()
        assert me["readOnly"] is True, me
        # Lo de la cuenta y la suscripción sigue disponible para poder pagar.
        assert client.put("/api/auth/me/preferences", headers=owner, json={"hiddenNav": []}).status_code == 200
        requested = client.put("/api/subscription", headers=owner, json={"planId": "entrepreneur"})
        assert requested.status_code == 200 and requested.json()["readOnly"] is True, "requesting a plan does not unlock it"
        assert new_product(client, owner, "Aún no").status_code == 403

        # Al confirmarse el pago vuelve todo, con los mismos datos.
        confirmed = client.patch(f"/api/platform/subscriptions/{business}", headers=sa, json={"action": "confirm_payment", "paymentReference": "MP-TRIAL-1"})
        assert confirmed.status_code == 200 and confirmed.json()["plan"]["id"] == "entrepreneur", confirmed.text
        assert new_product(client, owner, "Después de pagar").status_code in (200, 201)
        names = {p["name"] for p in client.get("/api/products", headers=owner).json()}
        assert {"Arroz de la prueba", "Después de pagar"} <= names
        assert client.get("/api/auth/me", headers=owner).json()["readOnly"] is False

        # Un plan pagado que vence sin renovar también deja el negocio en solo consulta.
        expire(business)
        assert new_product(client, owner, "Plan vencido").status_code == 403

        # Negocios que ya existían con el plan Gratis: su prueba de 30 días empieza al publicar este cambio.
        legacy_owner, legacy_user = register(client, "antiguo@trial.local")
        with connection() as conn:
            conn.execute("UPDATE business_subscriptions SET plan_id='free',status='active',expires_at=NULL WHERE business_id=?", (legacy_user["businessId"],))
            normalize_all_subscriptions(conn)
        legacy = client.get("/api/subscription", headers=legacy_owner).json()
        assert legacy["plan"]["id"] == "trial" and close_to(legacy["expiresAt"], datetime.now(timezone.utc) + timedelta(days=30)), legacy
        assert new_product(client, legacy_owner, "Negocio antiguo").status_code in (200, 201)

        # Una prueba vencida no vuelve a empezar al reiniciar el servidor.
        expire(legacy_user["businessId"])
        with connection() as conn:
            normalize_all_subscriptions(conn)
            normalize_all_subscriptions(conn)
        assert client.get("/api/subscription", headers=legacy_owner).json()["readOnly"] is True
        # Ni aunque tuviera una solicitud de pago pendiente cuando venció.
        assert client.put("/api/subscription", headers=legacy_owner, json={"planId": "business"}).status_code == 200
        with connection() as conn:
            normalize_all_subscriptions(conn)
        assert new_product(client, legacy_owner, "Sin pagar").status_code == 403
    print("OK: 30-day trial, paid plans only, read-only after expiry, data kept after paying, legacy businesses get a trial once.")
    TEMP.cleanup()


if __name__ == "__main__":
    run()
