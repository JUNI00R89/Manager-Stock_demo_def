"""El empleado base (sin rol personalizado) puede hacer su trabajo en cada tipo de negocio:
recepción en el hotel, profesional en servicios y operario en bodega. No puede cambiar la
configuración del negocio (habitaciones, catálogo de servicios, ajustes de inventario)."""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="manager-stock-empleado-")
os.environ["MANAGER_STOCK_DB"] = str(Path(TEMP.name) / "manager_stock_test.db")
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402

from backend.core.db import connection  # noqa: E402
from backend.main import app  # noqa: E402

PASSWORD = "EmpleadoSeguro123!"
FEATURES = {"inventory": True, "pos": True, "reservations": False, "tables": False, "rooms": False,
            "warehouse": False, "services": False, "delivery": False}
CONFIGS = {
    "retail": {**FEATURES},
    "hotel": {**FEATURES, "rooms": True, "reservations": True},
    "services": {**FEATURES, "services": True, "reservations": True},
    "warehouse": {**FEATURES, "pos": False, "warehouse": True},
}


def business(client, kind: str):
    email = f"{kind}@empleado.local"
    owner = client.post("/api/auth/register", json={"name": f"Dueña {kind}", "email": f"dueña-{email}", "password": "PruebaSegura123!"}).json()
    h = {"Authorization": f"Bearer {owner['access_token']}"}
    assert client.put("/api/business/config", headers=h, json={"type": kind, "name": f"Negocio {kind}", "currency": "COP", "taxRate": 0, "features": CONFIGS[kind]}).status_code == 200
    with connection() as conn:
        conn.execute("INSERT INTO business_subscriptions (business_id,plan_id,status) VALUES (?, 'enterprise','active') ON CONFLICT(business_id) DO UPDATE SET plan_id='enterprise',status='active'", (owner["user"]["businessId"],))
    created = client.post("/api/users", headers=h, json={"name": f"Empleado {kind}", "email": email, "password": PASSWORD, "role": "cashier"})
    assert created.status_code == 201, created.text
    staff = {"Authorization": "Bearer " + client.post("/api/auth/login", json={"email": email, "password": PASSWORD}).json()["access_token"]}
    return h, staff


def run() -> None:
    with TestClient(app) as client:
        # Hotel: recepción ve habitaciones y reservas y marca la limpieza; no crea habitaciones.
        owner, staff = business(client, "hotel")
        room = client.post("/api/hotel/rooms", headers=owner, json={"roomNumber": "101", "roomType": "double", "pricePerNight": 120000}).json()
        assert client.get("/api/hotel/rooms", headers=staff).status_code == 200
        assert client.get("/api/hotel/reservations", headers=staff).status_code == 200
        clean = client.patch(f"/api/hotel/rooms/{room['id']}/housekeeping", headers=staff, json={"cleaningStatus": "lista", "cleaningAssignee": "Ana"})
        assert clean.status_code == 200, clean.text
        assert client.post("/api/hotel/rooms", headers=staff, json={"roomNumber": "999"}).status_code == 403
        assert client.put(f"/api/hotel/rooms/{room['id']}", headers=staff, json={"roomNumber": "101", "pricePerNight": 1}).status_code == 403
        assert client.get("/api/hotel/reports/income", headers=staff).status_code == 403
        assert "hotel.view" in client.get("/api/auth/me", headers=staff).json()["permissions"]

        # Servicios: el profesional ve y maneja la agenda; no edita el catálogo ni los profesionales.
        owner, staff = business(client, "services")
        assert client.get("/api/services/appointments", headers=staff).status_code == 200
        assert client.get("/api/services/catalog", headers=staff).status_code == 200
        assert client.post("/api/services/catalog", headers=staff, json={"name": "Corte", "price": 10000, "durationMinutes": 30}).status_code == 403
        assert client.post("/api/services/professionals", headers=staff, json={"name": "Otro"}).status_code == 403

        # Bodega: el operario ve el inventario y registra entradas; no hace ajustes ni cambia la configuración.
        owner, staff = business(client, "warehouse")
        client.post("/api/product-categories", headers=owner, json={"name": "General"})
        product = client.post("/api/products", headers=owner, json={"name": "Caja", "sku": "CJ1", "category": "General", "price": 1000, "cost": 500, "stock": 0, "minStock": 0}).json()
        assert client.get("/api/inventory/movements?limit=5&offset=0", headers=staff).status_code == 200
        assert client.get("/api/dashboard", headers=staff).status_code == 200
        entry = client.post("/api/inventory/entries", headers=staff, json={"items": [{"productId": product["id"], "quantity": 4}]})
        assert entry.status_code == 201, entry.text
        assert client.post("/api/inventory/adjustments", headers=staff, json={"reason": "x", "items": [{"productId": product["id"], "quantity": 1}]}).status_code == 403
        assert client.put("/api/inventory/settings", headers=staff, json={}).status_code == 403

        # Tienda: el cajero sigue igual que antes (caja y ventas, sin inventario).
        owner, staff = business(client, "retail")
        assert client.get("/api/sales", headers=staff).status_code == 200
        assert client.get("/api/inventory/movements?limit=5&offset=0", headers=staff).status_code == 403
        assert client.get("/api/auth/me", headers=staff).json()["permissions"] == []

    print("OK: recepción, profesional y operario de bodega pueden trabajar; el cajero de tienda sigue igual.")
    TEMP.cleanup()


if __name__ == "__main__":
    run()
