from datetime import datetime, timedelta, timezone
import pytest

from app import create_app
from app.extensions import db
from app.models import FoodCategory, User, UserRole
from werkzeug.security import generate_password_hash


@pytest.fixture()
def client():
    app = create_app("testing")
    with app.app_context():
        db.create_all()
        db.session.add(
            FoodCategory(
                slug="cooked-meals",
                name="Cooked Meals",
                default_shelf_life_hours=4,
                requires_temperature_control=True,
            )
        )
        db.session.add(
            User(
                email="admin@test.local",
                password_hash=generate_password_hash("AdminPass123"),
                full_name="Test Admin",
                role=UserRole.ADMIN,
            )
        )
        db.session.commit()
        with app.test_client() as test_client:
            yield test_client
        db.session.remove()
        db.drop_all()


def _register_and_token(client, email, role, org_name=None):
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123",
            "full_name": f"Test {role}",
            "role": role,
            "organisation_name": org_name or f"{role} Org",
            "locality": "Saheed Nagar",
            "fssai_declaration_accepted": True,
        },
    )
    assert resp.status_code == 201, resp.get_json()
    return resp.get_json()["access_token"]


def _login_token(client, email, password):
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return resp.get_json()["access_token"]


def test_health(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.get_json()["status"] == "ok"


def test_auth_register_login_and_rbac(client):
    donor_token = _register_and_token(client, "donor@test.local", "donor", "Spice House")
    me_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {donor_token}"})
    assert me_res.status_code == 200
    assert me_res.get_json()["user"]["role"] == "donor"

    # Donor cannot access admin endpoints
    admin_res = client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {donor_token}"})
    assert admin_res.status_code == 403

    # Admin can access admin overview
    admin_token = _login_token(client, "admin@test.local", "AdminPass123")
    ok_res = client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {admin_token}"})
    assert ok_res.status_code == 200
    assert ok_res.get_json()["metrics"]["total_donors"] == 1


def test_donation_lifecycle_and_safety_declaration(client):
    donor_token = _register_and_token(client, "donor2@test.local", "donor", "Green Bakery")
    ngo_token = _register_and_token(client, "ngo2@test.local", "ngo", "Care Trust")

    cats = client.get("/api/v1/categories").get_json()["categories"]
    cat_id = cats[0]["id"]
    now = datetime.now(timezone.utc)

    # Publishing without safety declaration must fail
    bad = client.post(
        "/api/v1/donations",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={
            "title": "Rice Packets",
            "category_id": cat_id,
            "quantity_meals": 20,
            "prepared_at": (now - timedelta(hours=1)).isoformat(),
            "pickup_deadline": (now + timedelta(hours=2)).isoformat(),
            "donor_safety_declaration": False,
            "publish": True,
        },
    )
    assert bad.status_code == 400

    # Valid published donation
    good = client.post(
        "/api/v1/donations",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={
            "title": "20 Veg Rice Packets",
            "category_id": cat_id,
            "quantity_meals": 20,
            "prepared_at": (now - timedelta(hours=1)).isoformat(),
            "pickup_deadline": (now + timedelta(hours=3)).isoformat(),
            "donor_safety_declaration": True,
            "pickup_address": "Secret Street 123, Saheed Nagar",
            "locality": "Saheed Nagar",
            "publish": True,
        },
    )
    assert good.status_code == 201
    donation_id = good.get_json()["donation"]["id"]

    # NGO discovery hides exact pickup_address prior to acceptance
    ngo_list = client.get("/api/v1/donations", headers={"Authorization": f"Bearer {ngo_token}"})
    assert ngo_list.status_code == 200
    listed = ngo_list.get_json()["donations"][0]
    assert "pickup_address" not in listed
    assert listed["locality"] == "Saheed Nagar"

    # Invalid state jump (available -> completed) must be rejected
    invalid = client.patch(
        f"/api/v1/donations/{donation_id}/status",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={"status": "completed"},
    )
    assert invalid.status_code == 409

    # Valid transition (available -> accepted) succeeds and reveals pickup_address
    accepted = client.patch(
        f"/api/v1/donations/{donation_id}/status",
        headers={"Authorization": f"Bearer {ngo_token}"},
        json={"status": "accepted"},
    )
    assert accepted.status_code == 200
    assert accepted.get_json()["donation"]["status"] == "accepted"
    assert accepted.get_json()["donation"]["pickup_address"] == "Secret Street 123, Saheed Nagar"


def test_admin_verify_organisation(client):
    _register_and_token(client, "ngo3@test.local", "ngo", "Pending NGO")
    admin_token = _login_token(client, "admin@test.local", "AdminPass123")

    orgs = client.get(
        "/api/v1/admin/organisations?status=pending",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).get_json()["organisations"]
    assert len(orgs) == 1

    verify = client.patch(
        f"/api/v1/admin/organisations/{orgs[0]['id']}/verify",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"verification_status": "verified", "notes": "Documents checked"},
    )
    assert verify.status_code == 200
    assert verify.get_json()["organisation"]["verification_status"] == "verified"
