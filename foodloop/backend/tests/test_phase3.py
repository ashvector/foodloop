from datetime import datetime, timedelta, timezone
import pytest
from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db
from app.models import FoodCategory, Organisation, User, UserRole, VerificationStatus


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
                email="admin@p3.local",
                password_hash=generate_password_hash("AdminPass123"),
                full_name="Admin",
                role=UserRole.ADMIN,
            )
        )
        db.session.commit()
        with app.test_client() as c:
            yield c, app
        db.session.remove()
        db.drop_all()


def _reg(c, email, role, org_name="Org"):
    resp = c.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123",
            "full_name": f"User {role}",
            "role": role,
            "organisation_name": org_name,
            "locality": "Saheed Nagar",
            "supported_categories": ["cooked-meals"],
            "storage_capabilities": ["hot_insulated", "ambient"],
            "collection_capacity_meals": 100,
            "fssai_declaration_accepted": True,
        },
    )
    assert resp.status_code == 201
    return resp.get_json()


def test_full_end_to_end_rescue_lifecycle_and_map(client):
    c, app = client
    donor = _reg(c, "d@p3.local", "donor", "Spice Kitchen")
    ngo = _reg(c, "n@p3.local", "ngo", "Seva Trust")
    vol = _reg(c, "v@p3.local", "volunteer")

    with app.app_context():
        o = Organisation.query.filter_by(name="Seva Trust").first()
        o.verification_status = VerificationStatus.VERIFIED
        o.latitude, o.longitude = 20.2758, 85.8414
        db.session.commit()

    cat_id = c.get("/api/v1/categories").get_json()["categories"][0]["id"]
    now = datetime.now(timezone.utc)

    # 1. Donor publishes donation
    d = c.post(
        "/api/v1/donations",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
        json={
            "title": "30 Dal & Rice Meals",
            "category_id": cat_id,
            "quantity_meals": 30,
            "storage_condition": "hot_insulated",
            "prepared_at": (now - timedelta(hours=1)).isoformat(),
            "pickup_deadline": (now + timedelta(hours=3)).isoformat(),
            "donor_safety_declaration": True,
            "pickup_address": "Private Gate 4, Saheed Nagar",
            "latitude": 20.2896,
            "longitude": 85.8453,
            "publish": True,
        },
    ).get_json()["donation"]

    # 2. NGO accepts
    acc = c.post(
        f"/api/v1/donations/{d['id']}/accept",
        headers={"Authorization": f"Bearer {ngo['access_token']}"},
    )
    assert acc.status_code == 200

    # 3. Volunteer sees open task WITHOUT private address
    tasks = c.get(
        "/api/v1/volunteers/tasks",
        headers={"Authorization": f"Bearer {vol['access_token']}"},
    ).get_json()
    assert len(tasks["open_tasks"]) == 1
    assert "pickup_address" not in tasks["open_tasks"][0]

    # 4. Volunteer claims -> private pickup address revealed
    claimed = c.post(
        f"/api/v1/volunteers/tasks/{d['id']}/claim",
        headers={"Authorization": f"Bearer {vol['access_token']}"},
    )
    assert claimed.status_code == 200
    assert claimed.get_json()["task"]["status"] == "collection_assigned"
    assert claimed.get_json()["task"]["pickup_address"] == "Private Gate 4, Saheed Nagar"

    # 5. Volunteer marks picked up -> delivered
    pu = c.post(
        f"/api/v1/volunteers/tasks/{d['id']}/pickup",
        headers={"Authorization": f"Bearer {vol['access_token']}"},
    )
    assert pu.status_code == 200
    assert pu.get_json()["task"]["status"] == "picked_up"

    dl = c.post(
        f"/api/v1/volunteers/tasks/{d['id']}/deliver",
        headers={"Authorization": f"Bearer {vol['access_token']}"},
    )
    assert dl.status_code == 200
    assert dl.get_json()["task"]["status"] == "delivered"

    # 6. NGO confirms receipt & distribution -> completed
    conf = c.post(
        f"/api/v1/donations/{d['id']}/confirm-receipt",
        headers={"Authorization": f"Bearer {ngo['access_token']}"},
        json={"meals_received": 30, "meals_distributed": 30, "condition_notes": "Warm and sealed"},
    )
    assert conf.status_code == 200
    assert conf.get_json()["donation"]["status"] == "completed"

    # 7. Notifications readable & mark-all-read works
    notifs = c.get(
        "/api/v1/notifications",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
    ).get_json()["notifications"]
    assert len(notifs) >= 2
    mr = c.post(
        "/api/v1/notifications/read-all",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
    )
    assert mr.status_code == 200

    # 8. Map locations endpoint returns verified NGO pin
    pins = c.get(
        "/api/v1/map/locations",
        headers={"Authorization": f"Bearer {vol['access_token']}"},
    ).get_json()
    assert len(pins["ngos"]) == 1
    assert pins["center"]["lat"] == 20.2961
