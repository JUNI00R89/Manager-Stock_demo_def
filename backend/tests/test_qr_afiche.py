"""The printed poster's QR always opens /qr/afiche; the superadmin changes where it leads without reprinting."""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="manager-stock-qr-")
os.environ["MANAGER_STOCK_DB"] = str(Path(TEMP.name) / "manager_stock_test.db")
os.environ["MANAGER_STOCK_SUPERADMIN_EMAIL"] = "plataforma@qr.local"
os.environ["MANAGER_STOCK_SUPERADMIN_PASSWORD"] = "ClaveDePrueba123!"
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app, connection  # noqa: E402


def run() -> None:
    with TestClient(app) as client:
        # Anyone can read it, without signing in: whoever scans the poster has no session.
        public = client.get("/api/public/qr/afiche")
        assert public.status_code == 200, public.text
        assert public.json() == {"destination": "/"}, public.json()
        assert client.get("/api/public/qr/no-existe").status_code == 404

        # Changing it needs the superadmin.
        assert client.put("/api/platform/qr-links/afiche", json={"destination": "/descargas"}).status_code == 401
        token = client.post("/api/auth/login", json={"email": "plataforma@qr.local", "password": "ClaveDePrueba123!"}).json()["access_token"]
        auth = {"Authorization": f"Bearer {token}"}

        listed = client.get("/api/platform/qr-links", headers=auth)
        assert listed.status_code == 200, listed.text
        assert [link["code"] for link in listed.json()] == ["afiche"], listed.json()

        changed = client.put("/api/platform/qr-links/afiche", json={"destination": "  https://ejemplo.com/feria  "}, headers=auth)
        assert changed.status_code == 200, changed.text
        assert changed.json()["destination"] == "https://ejemplo.com/feria"
        assert client.get("/api/public/qr/afiche").json() == {"destination": "https://ejemplo.com/feria"}

        assert client.put("/api/platform/qr-links/afiche", json={"destination": "/descargas"}, headers=auth).status_code == 200
        assert client.get("/api/public/qr/afiche").json() == {"destination": "/descargas"}

        # Destinations that would break the poster or send people somewhere unsafe are refused.
        for bad in ["", "descargas", "//otro.com", "/qr/afiche", "javascript:alert(1)", "http://sin-cifrar.com", "https://" + "a" * 600]:
            refused = client.put("/api/platform/qr-links/afiche", json={"destination": bad}, headers=auth)
            assert refused.status_code == 422, (bad, refused.status_code, refused.text)
        assert client.get("/api/public/qr/afiche").json() == {"destination": "/descargas"}
        assert client.put("/api/platform/qr-links/otro", json={"destination": "/"}, headers=auth).status_code == 404

    with connection() as conn:
        audit = conn.execute("SELECT action,entity_id FROM platform_audit WHERE action='qr_link_updated'").fetchall()
    assert len(audit) == 2 and all(row["entity_id"] == "afiche" for row in audit), [tuple(r) for r in audit]
    print("OK: QR del afiche con destino editable")


def test_qr_afiche() -> None:
    run()


if __name__ == "__main__":
    run()
