import io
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
        db.session.add_all(
            [
                FoodCategory(
                    slug="cooked-meals",
                    name="Cooked Meals",
                    default_shelf_life_hours=4,
                    requires_temperature_control=True,
                ),
                FoodCategory(
                    slug="bakery",
                    name="Bakery & Bread",
                    default_shelf_life_hours=24,
                    requires_temperature_control=False,
                ),
            ]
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
            yield test_client, app
        db.session.remove()
        db.drop_all()


def _register(client, email, role, org_name, locality="Saheed Nagar"):
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123",
            "full_name": f"User {role}",
            "role": role,
            "organisation_name": org_name,
            "locality": locality,
            "supported_categories": ["cooked-meals", "bakery"],
            "storage_capabilities": ["ambient", "hot_insulated"],
            "collection_capacity_meals": 80,
            "fssai_declaration_accepted": True,
        },
    )
    assert resp.status_code == 201
    return resp.get_json()


def test_smartmatch_requires_verified_ngo_and_ranks_matches(client):
    c, app = client
    donor = _register(c, "donor@m.local", "donor", "Donor Kitchen")
    ngo1 = _register(c, "ngo1@m.local", "ngo", "Near Trust", "Saheed Nagar")
    ngo2 = _register(c, "ngo2@m.local", "ngo", "Far Trust", "Patia")

    # Verify only ngo1 initially with coordinates
    with app.app_context():
        o1 = Organisation.query.filter_by(name="Near Trust").first()
        o1.verification_status = VerificationStatus.VERIFIED
        o1.latitude, o1.longitude = 20.2850, 85.8440
        o2 = Organisation.query.filter_by(name="Far Trust").first()
        o2.latitude, o2.longitude = 20.3533, 85.8266
        db.session.commit()

    cats = c.get("/api/v1/categories").get_json()["categories"]
    cat_id = cats[0]["id"]
    now = datetime.now(timezone.utc)
    d = c.post(
        "/api/v1/donations",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
        json={
            "title": "30 Rice Meal Boxes",
            "category_id": cat_id,
            "quantity_meals": 30,
            "storage_condition": "hot_insulated",
            "prepared_at": (now - timedelta(hours=1)).isoformat(),
            "pickup_deadline": (now + timedelta(hours=2)).isoformat(),
            "donor_safety_declaration": True,
            "latitude": 20.2896,
            "longitude": 85.8453,
            "publish": True,
        },
    ).get_json()["donation"]

    # SmartMatch should only return verified ngo1
    res = c.get(
        f"/api/v1/donations/{d['id']}/matches",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
    )
    assert res.status_code == 200
    matches = res.get_json()["matches"]
    assert len(matches) == 1
    assert matches[0]["ngo_name"] == "Near Trust"
    assert matches[0]["eligibility_passed"] is True
    assert matches[0]["distance_km"] < 1.0
    assert "Verified partner" in matches[0]["explanation"]

    # Unverified ngo2 cannot accept
    deny = c.post(
        f"/api/v1/donations/{d['id']}/accept",
        headers={"Authorization": f"Bearer {ngo2['access_token']}"},
    )
    assert deny.status_code == 403

    # Verified ngo1 accepts -> capacity reduced & donor notified
    accept = c.post(
        f"/api/v1/donations/{d['id']}/accept",
        headers={"Authorization": f"Bearer {ngo1['access_token']}"},
    )
    assert accept.status_code == 200
    assert accept.get_json()["donation"]["status"] == "accepted"

    notifs = c.get(
        "/api/v1/notifications",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
    ).get_json()["notifications"]
    assert len(notifs) == 1
    assert "accepted" in notifs[0]["message"].lower()


def test_image_upload_validation_and_discovery_filters(client):
    c, _app = client
    donor = _register(c, "donor_img@m.local", "donor", "Bakery Co")
    ngo = _register(c, "ngo_img@m.local", "ngo", "Bread Trust")
    cats = {x["slug"]: x["id"] for x in c.get("/api/v1/categories").get_json()["categories"]}
    now = datetime.now(timezone.utc)

    d = c.post(
        "/api/v1/donations",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
        json={
            "title": "15 Bread Loaves",
            "category_id": cats["bakery"],
            "quantity_meals": 15,
            "is_vegetarian": True,
            "prepared_at": (now - timedelta(hours=1)).isoformat(),
            "pickup_deadline": (now + timedelta(hours=6)).isoformat(),
            "donor_safety_declaration": True,
            "publish": True,
        },
    ).get_json()["donation"]

    # Reject non-image file
    bad = c.post(
        f"/api/v1/donations/{d['id']}/images",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
        data={"file": (io.BytesIO(b"not an image"), "notes.txt")},
        content_type="multipart/form-data",
    )
    assert bad.status_code == 400

    # Accept valid PNG image
    ok = c.post(
        f"/api/v1/donations/{d['id']}/images",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
        data={"file": (io.BytesIO(b"\x89PNG\r\n\x1a\nfake"), "meal.png")},
        content_type="multipart/form-data",
    )
    assert ok.status_code == 201
    assert ok.get_json()["image"]["file_path"].startswith("/api/v1/uploads/")

    # Discovery filter by category
    found = c.get(
        "/api/v1/donations?category=bakery&vegetarian=true&search=Bread",
        headers={"Authorization": f"Bearer {ngo['access_token']}"},
    ).get_json()["donations"]
    assert len(found) == 1

    empty = c.get(
        "/api/v1/donations?category=cooked-meals",
        headers={"Authorization": f"Bearer {ngo['access_token']}"},
    ).get_json()["donations"]
    assert len(empty) == 0
