from flask import Blueprint, g, jsonify, request

from app.extensions import db
from app.models.user import UserRole
from app.services.audit import log_audit
from app.utils.auth import auth_required
from app.utils.errors import api_error

profiles_bp = Blueprint("profiles", __name__, url_prefix="/api/v1/profiles")


@profiles_bp.get("/me")
@auth_required
def get_my_profile():
    user = g.current_user
    if user.role == UserRole.DONOR and user.donor_profile:
        return jsonify({"profile": user.donor_profile.to_dict(include_private=True)})
    if user.role == UserRole.NGO and user.ngo_profile:
        return jsonify({"profile": user.ngo_profile.to_dict(include_private=True)})
    if user.role == UserRole.VOLUNTEER and user.volunteer_profile:
        return jsonify({"profile": user.volunteer_profile.to_dict(include_private=True)})
    return jsonify({"profile": None})


@profiles_bp.patch("/me")
@auth_required
def update_my_profile():
    user = g.current_user
    data = request.get_json(silent=True) or {}

    if "full_name" in data and len(str(data["full_name"]).strip()) >= 2:
        user.full_name = str(data["full_name"]).strip()
    if "phone" in data:
        user.phone = str(data["phone"]).strip() or None

    if user.role == UserRole.DONOR and user.donor_profile:
        p = user.donor_profile
        if "default_pickup_instructions" in data:
            p.default_pickup_instructions = str(data["default_pickup_instructions"]).strip() or None
        if "fssai_declaration_accepted" in data:
            p.fssai_declaration_accepted = bool(data["fssai_declaration_accepted"])
        profile_dict = p.to_dict(include_private=True)
    elif user.role == UserRole.NGO and user.ngo_profile:
        p = user.ngo_profile
        if "collection_capacity_meals" in data:
            val = int(data["collection_capacity_meals"])
            if val < 1:
                return api_error("collection_capacity_meals must be positive.", 400)
            p.collection_capacity_meals = val
        if "supported_categories" in data and isinstance(data["supported_categories"], list):
            p.supported_categories = data["supported_categories"]
        if "storage_capabilities" in data and isinstance(data["storage_capabilities"], list):
            p.storage_capabilities = data["storage_capabilities"]
        if "accepting_donations" in data:
            p.accepting_donations = bool(data["accepting_donations"])
        if "operating_hours" in data:
            p.operating_hours = str(data["operating_hours"]).strip() or None
        profile_dict = p.to_dict(include_private=True)
    elif user.role == UserRole.VOLUNTEER and user.volunteer_profile:
        p = user.volunteer_profile
        if "vehicle_type" in data:
            p.vehicle_type = str(data["vehicle_type"]).strip()
        if "locality" in data:
            p.locality = str(data["locality"]).strip()
        if "is_available" in data:
            p.is_available = bool(data["is_available"])
        if "has_insulated_bag" in data:
            p.has_insulated_bag = bool(data["has_insulated_bag"])
        profile_dict = p.to_dict(include_private=True)
    else:
        profile_dict = None

    log_audit(action="profile.updated", entity_type="user", entity_id=user.id, actor_user_id=user.id)
    db.session.commit()
    return jsonify({"user": user.to_dict(include_private=True), "profile": profile_dict})


@profiles_bp.post("/location")
@auth_required
def update_my_location():
    """Update live GPS coordinates for the authenticated Donor, NGO, or Volunteer."""
    user = g.current_user
    data = request.get_json(silent=True) or {}
    try:
        lat = float(data.get("latitude"))
        lng = float(data.get("longitude"))
    except (TypeError, ValueError):
        return api_error("Valid numeric latitude and longitude are required.", 400)
    if not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
        return api_error("Latitude or longitude out of valid range.", 400)

    if user.role == UserRole.DONOR and user.donor_profile and user.donor_profile.organisation:
        user.donor_profile.organisation.latitude = lat
        user.donor_profile.organisation.longitude = lng
    elif user.role == UserRole.NGO and user.ngo_profile and user.ngo_profile.organisation:
        user.ngo_profile.organisation.latitude = lat
        user.ngo_profile.organisation.longitude = lng
    elif user.role == UserRole.VOLUNTEER and user.volunteer_profile:
        user.volunteer_profile.latitude = lat
        user.volunteer_profile.longitude = lng
    else:
        return api_error("No location-enabled profile found for this user.", 400)

    db.session.commit()
    return jsonify({"status": "ok", "latitude": lat, "longitude": lng})
