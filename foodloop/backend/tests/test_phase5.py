from datetime import datetime, timedelta, timezone
import pytest
from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db
from app.models import FoodCategory, User, UserRole


@pytest.fixture()
def client():
    app = create_app("testing")
    with app.app_context():
        db.create_all()
        db.session.add(
            FoodCategory(slug="cooked-meals", name="Cooked Meals", default_shelf_life_hours=4)
        )
        db.session.add(
            User(
                email="admin@p5.local",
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


def _login_admin(c):
    return c.post(
        "/api/v1/auth/login", json={"email": "admin@p5.local", "password": "AdminPass123"}
    ).get_json()["access_token"]


def _reg_donor(c):
    return c.post(
        "/api/v1/auth/register",
        json={
            "email": "donor@p5.local",
            "password": "Password123",
            "full_name": "Donor",
            "role": "donor",
            "organisation_name": "Kitchen",
            "locality": "Patia",
        },
    ).get_json()["access_token"]


def test_wastepredict_warns_on_insufficient_data(client):
    donor_token = _reg_donor(client)
    cat_id = client.get("/api/v1/categories").get_json()["categories"][0]["id"]
    now = datetime.now(timezone.utc)

    client.post(
        "/api/v1/donations",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={
            "title": "Sample Meal",
            "category_id": cat_id,
            "quantity_meals": 20,
            "prepared_at": (now - timedelta(hours=1)).isoformat(),
            "pickup_deadline": (now + timedelta(hours=3)).isoformat(),
            "donor_safety_declaration": True,
            "locality": "Patia",
            "publish": True,
        },
    )

    res = client.get(
        "/api/v1/analytics/wastepredict",
        headers={"Authorization": f"Bearer {donor_token}"},
    )
    assert res.status_code == 200
    data = res.get_json()
    assert data["data_quality"]["forecast_status"] == "insufficient_real_data"
    assert data["forecast"] is None
    assert "insufficient real-world data" in data["data_quality"]["warning"].lower()
    assert data["frequently_wasted_categories"][0]["total_meals"] == 20


def test_reports_workflow_and_admin_export(client):
    donor_token = _reg_donor(client)
    admin_token = _login_admin(client)

    # Donor creates a dispute report
    r = client.post(
        "/api/v1/reports",
        headers={"Authorization": f"Bearer {donor_token}"},
        json={
            "entry_type": "dispute",
            "subject": "Late pickup inquiry",
            "details": "Volunteer arrived 20 minutes after agreed window.",
        },
    )
    assert r.status_code == 201
    report_id = r.get_json()["report"]["id"]

    # Non-admin cannot export CSV/JSON
    deny = client.get(
        "/api/v1/analytics/export?format=csv",
        headers={"Authorization": f"Bearer {donor_token}"},
    )
    assert deny.status_code == 403

    # Admin resolves report
    upd = client.patch(
        f"/api/v1/reports/{report_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"status": "resolved", "resolution_notes": "Spoke with both parties."},
    )
    assert upd.status_code == 200
    assert upd.get_json()["report"]["status"] == "resolved"
    assert upd.get_json()["report"]["resolved_at"] is not None

    # Admin exports CSV and JSON
    csv_res = client.get(
        "/api/v1/analytics/export?format=csv",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.content_type
    assert "is_demo" in csv_res.get_data(as_text=True)

    json_res = client.get(
        "/api/v1/analytics/export?format=json",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert json_res.status_code == 200
    assert "demo_data_notice" in json_res.get_json()
