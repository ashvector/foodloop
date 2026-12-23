import pytest
from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db
from app.models import User, UserRole


@pytest.fixture()
def client():
    app = create_app("testing")
    with app.app_context():
        db.create_all()
        db.session.add(
            User(
                email="admin@p6.local",
                password_hash=generate_password_hash("AdminPass123"),
                full_name="Admin",
                role=UserRole.ADMIN,
            )
        )
        db.session.commit()
        with app.test_client() as c:
            yield c
        db.session.remove()
        db.drop_all()


def test_security_headers_present(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"


def test_audit_logs_rbac_protected(client):
    # Unauthenticated rejected
    assert client.get("/api/v1/admin/audit-logs").status_code == 401

    # Non-admin rejected
    donor_token = client.post(
        "/api/v1/auth/register",
        json={
            "email": "d@p6.local",
            "password": "Password123",
            "full_name": "Donor",
            "role": "donor",
            "organisation_name": "Cafe",
            "locality": "Patia",
        },
    ).get_json()["access_token"]
    assert (
        client.get(
            "/api/v1/admin/audit-logs",
            headers={"Authorization": f"Bearer {donor_token}"},
        ).status_code
        == 403
    )

    # Admin can view audit trail containing the donor registration event
    admin_token = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@p6.local", "password": "AdminPass123"},
    ).get_json()["access_token"]
    logs_res = client.get(
        "/api/v1/admin/audit-logs",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert logs_res.status_code == 200
    actions = [entry["action"] for entry in logs_res.get_json()["audit_logs"]]
    assert "user.registered" in actions
