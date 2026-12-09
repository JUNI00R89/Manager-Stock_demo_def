"""Un traslado entre ubicaciones se crea, se envía y se recibe sin perder existencias."""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="manager-stock-transfers-test-")
os.environ["MANAGER_STOCK_DB"] = str(Path(TEMP.name) / "manager_stock_test.db")
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from backend.main import app  # noqa: E402

WAREHOUSE = {"type": "warehouse", "name": "Bodega Traslados", "currency": "COP", "taxRate": 0,
             "features": {"inventory": True, "pos": True, "warehouse": True}}


def run() -> None:
    with TestClient(app) as client:
        owner = client.post("/api/auth/register", json={"name": "Dueño", "email": "traslados@test.local", "password": "PruebaSegura123!"}).json()
        h = {"Authorization": f"Bearer {owner['access_token']}"}
        assert client.put("/api/business/config", headers=h, json=WAREHOUSE).status_code == 200
        origin = client.post("/api/inventory/locations", headers=h, json={"code": "A-1", "name": "Estante", "aisle": "1"}).json()["id"]
        destination = client.post("/api/inventory/locations", headers=h, json={"code": "B-1", "name": "Despacho", "aisle": "2"}).json()["id"]
        labels = {item["code"]: item["label"] for item in client.get("/api/inventory/locations", headers=h).json()}
        assert labels["A-1"] == "Estante · 1 · Nivel 1", f"el nombre se ve en las listas de ubicaciones: {labels}"
        product = client.post("/api/products", headers=h, json={"name": "Guantes", "sku": "GU1", "category": "Mercancía", "price": 5000, "cost": 2000, "stock": 10, "minStock": 0})
        assert product.status_code == 201, product.text
        product_id = product.json()["id"]

        created = client.post("/api/inventory/transfers", headers=h, json={
            "originLocationId": origin, "destinationLocationId": destination,
            "items": [{"productId": product_id, "quantity": 4}],
        })
        assert created.status_code == 201, created.text
        transfer = created.json()
        assert transfer["status"] == "draft" and transfer["totalUnits"] == 4 and transfer["totalCost"] == 8000, transfer

        listed = client.get("/api/inventory/transfers", headers=h)
        assert listed.status_code == 200 and [t["id"] for t in listed.json()] == [transfer["id"]], listed.text

        sent = client.post(f"/api/inventory/transfers/{transfer['id']}/send", headers=h)
        assert sent.status_code == 200 and sent.json()["status"] == "in_transit", sent.text
        received = client.post(f"/api/inventory/transfers/{transfer['id']}/receive", headers=h)
        assert received.status_code == 200 and received.json()["status"] == "received", received.text

        stock = next(p["stock"] for p in client.get("/api/products", headers=h).json() if p["id"] == product_id)
        assert float(stock) == 10, f"un traslado no cambia el total: {stock}"
        refused = client.post(f"/api/inventory/transfers/{transfer['id']}/cancel", headers=h)
        assert refused.status_code == 409, refused.text
    print("OK: traslado creado, enviado y recibido")


if __name__ == "__main__":
    run()
