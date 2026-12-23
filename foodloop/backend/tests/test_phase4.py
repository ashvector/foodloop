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
                FoodCategory(slug="cooked-meals", name="Cooked Meals", default_shelf_life_hours=4),
                FoodCategory(slug="bakery", name="Bakery & Bread", default_shelf_life_hours=24),
            ]
        )
        db.session.add(
            User(
                email="admin@p4.local",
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
            "supported_categories": ["cooked-meals", "bakery"],
            "storage_capabilities": ["hot_insulated", "ambient"],
            "collection_capacity_meals": 100,
            "fssai_declaration_accepted": True,
        },
    )
    assert resp.status_code == 201
    return resp.get_json()


def test_ai_status_and_offline_fallback(client):
    c, _app = client
    donor = _reg(c, "d@p4.local", "donor", "Spice Kitchen")
    res = c.get("/api/v1/ai/status", headers={"Authorization": f"Bearer {donor['access_token']}"})
    assert res.status_code == 200
    data = res.get_json()
    assert data["gemini_configured"] is False
    assert data["fallback_active"] is True
    assert "Human review is mandatory" in data["safety_policy"]


def test_voiceloop_parses_transcript_with_human_review(client):
    c, _app = client
    donor = _reg(c, "dv@p4.local", "donor", "Rice House")
    res = c.post(
        "/api/v1/ai/voiceloop",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
        json={
            "transcript": "I have 25 packets of vegetarian rice meals available for collection before 7 PM."
        },
    )
    assert res.status_code == 200
    payload = res.get_json()
    assert payload["mode"] == "offline_fallback"
    assert payload["requires_human_review"] is True
    ext = payload["extracted"]
    assert ext["quantity_meals"] == 25
    assert ext["is_vegetarian"] is True
    assert ext["category_slug"] == "cooked-meals"
    assert ext["pickup_deadline_hint"] == "7 pm"
    assert ext["suggested_deadline_iso"] is not None


def test_foodvision_disclaimer_and_validation(client):
    c, _app = client
    donor = _reg(c, "df@p4.local", "donor", "Bread Co")

    bad = c.post(
        "/api/v1/ai/foodvision",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
        data={"file": (io.BytesIO(b"text"), "notes.txt")},
        content_type="multipart/form-data",
    )
    assert bad.status_code == 400

    ok = c.post(
        "/api/v1/ai/foodvision",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
        data={"file": (io.BytesIO(b"\x89PNG\r\n\x1a\nfake"), "fresh_bread_loaves.png")},
        content_type="multipart/form-data",
    )
    assert ok.status_code == 200
    payload = ok.get_json()
    assert payload["requires_human_review"] is True
    assert payload["likely_category_slug"] == "bakery"
    assert "cannot determine whether food is safe" in payload["safety_disclaimer"].lower()


def test_rescue_agent_detects_urgent_and_unassigned(client):
    c, app = client
    donor = _reg(c, "dr@p4.local", "donor", "Hotel Kalinga")
    ngo = _reg(c, "nr@p4.local", "ngo", "Trust One")
    with app.app_context():
        o = Organisation.query.filter_by(name="Trust One").first()
        o.verification_status = VerificationStatus.VERIFIED
        db.session.commit()

    cat_id = c.get("/api/v1/categories").get_json()["categories"][0]["id"]
    now = datetime.now(timezone.utc)
    d = c.post(
        "/api/v1/donations",
        headers={"Authorization": f"Bearer {donor['access_token']}"},
        json={
            "title": "Urgent Lunch Surplus",
            "category_id": cat_id,
            "quantity_meals": 20,
            "storage_condition": "hot_insulated",
            "prepared_at": (now - timedelta(hours=1)).isoformat(),
            "pickup_deadline": (now + timedelta(minutes=75)).isoformat(),
            "donor_safety_declaration": True,
            "publish": True,
        },
    ).get_json()["donation"]

    # NGO accepts -> now both urgent AND unassigned
    c.post(
        f"/api/v1/donations/{d['id']}/accept",
        headers={"Authorization": f"Bearer {ngo['access_token']}"},
    )

    summary = c.get(
        "/api/v1/ai/rescue-agent/summary",
        headers={"Authorization": f"Bearer {ngo['access_token']}"},
    )
    assert summary.status_code == 200
    data = summary.get_json()
    assert len(data["approaching_deadlines"]) == 1
    assert len(data["unassigned_accepted"]) == 1
    assert all(a["requires_human_approval"] is True for a in data["proposed_actions"])
