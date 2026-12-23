from flask import Blueprint, g, request, jsonify
from werkzeug.security import check_password_hash, generate_password_hash
import jwt

from app.extensions import db, limiter
from app.models.user import Organisation, User, UserRole, VerificationStatus
from app.models.profiles import DonorProfile, NGOProfile, VolunteerProfile
from app.services.audit import log_audit
from app.utils.auth import auth_required, create_token, decode_token
from app.utils.errors import api_error
from app.utils.validators import validate_email, validate_password

auth_bp = Blueprint("auth", __name__, url_prefix="/api/v1/auth")


@auth_bp.post("/register")
@limiter.limit("10 per minute")
def register():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    full_name = (data.get("full_name") or "").strip()
    phone = (data.get("phone") or "").strip() or None
    role_str = (data.get("role") or "").strip().lower()

    if not validate_email(email):
        return api_error("Please provide a valid email address.", 400)

    pw_ok, pw_err = validate_password(password)
    if not pw_ok:
        return api_error(pw_err or "Invalid password.", 400)

    if len(full_name) < 2:
        return api_error("Full name is required.", 400)

    if role_str not in {"donor", "ngo", "volunteer"}:
        return api_error("Role must be one of: donor, ngo, volunteer.", 400)

    if User.query.filter_by(email=email).first():
        return api_error("An account with this email already exists.", 409)

    role = UserRole(role_str)
    user = User(
        email=email,
        password_hash=generate_password_hash(password),
        full_name=full_name,
        phone=phone,
        role=role,
        is_active=True,
    )
    db.session.add(user)
    db.session.flush()

    if role in {UserRole.DONOR, UserRole.NGO}:
        org_name = (data.get("organisation_name") or f"{full_name}'s Organisation").strip()
        locality = (data.get("locality") or "Saheed Nagar").strip()
        address_line = (data.get("address_line") or f"{locality}, Bhubaneswar").strip()
        org_type = (
            data.get("business_category") or "restaurant"
            if role == UserRole.DONOR
            else "ngo"
        )
        raw_lat = data.get("latitude")
        raw_lng = data.get("longitude")
        try:
            lat = float(raw_lat) if raw_lat is not None and raw_lat != "" else None
            lng = float(raw_lng) if raw_lng is not None and raw_lng != "" else None
            if lat is not None and not (-90 <= lat <= 90):
                lat = None
            if lng is not None and not (-180 <= lng <= 180):
                lng = None
        except (TypeError, ValueError):
            lat = lng = None

        org = Organisation(
            name=org_name,
            org_type=org_type,
            registration_number=(data.get("registration_number") or "").strip() or None,
            fssai_license_number=(data.get("fssai_license_number") or "").strip() or None,
            address_line=address_line,
            locality=locality,
            city=(data.get("city") or "Bhubaneswar").strip(),
            state=(data.get("state") or "Odisha").strip(),
            pincode=(data.get("pincode") or "").strip() or None,
            latitude=lat,
            longitude=lng,
            verification_status=VerificationStatus.PENDING,
        )
        db.session.add(org)
        db.session.flush()

        if role == UserRole.DONOR:
            db.session.add(
                DonorProfile(
                    user_id=user.id,
                    organisation_id=org.id,
                    business_category=org_type,
                    fssai_declaration_accepted=bool(data.get("fssai_declaration_accepted", False)),
                )
            )
        else:
            db.session.add(
                NGOProfile(
                    user_id=user.id,
                    organisation_id=org.id,
                    collection_capacity_meals=max(10, int(data.get("collection_capacity_meals") or 50)),
                    supported_categories=data.get("supported_categories") or ["cooked-meals", "bakery"],
                    storage_capabilities=data.get("storage_capabilities") or ["ambient"],
                )
            )
    else:
        raw_lat = data.get("latitude")
        raw_lng = data.get("longitude")
        try:
            vlat = float(raw_lat) if raw_lat is not None and raw_lat != "" else None
            vlng = float(raw_lng) if raw_lng is not None and raw_lng != "" else None
            if vlat is not None and not (-90 <= vlat <= 90):
                vlat = None
            if vlng is not None and not (-180 <= vlng <= 180):
                vlng = None
        except (TypeError, ValueError):
            vlat = vlng = None

        db.session.add(
            VolunteerProfile(
                user_id=user.id,
                vehicle_type=(data.get("vehicle_type") or "two_wheeler").strip(),
                locality=(data.get("locality") or "Patia").strip(),
                city=(data.get("city") or "Bhubaneswar").strip(),
                latitude=vlat,
                longitude=vlng,
                has_insulated_bag=bool(data.get("has_insulated_bag", False)),
            )
        )

    log_audit(
        action="user.registered",
        entity_type="user",
        entity_id=user.id,
        actor_user_id=user.id,
        details={"role": role.value},
    )
    db.session.commit()

    return jsonify(
        {
            "user": _serialize_user_with_profile(user),
            "access_token": create_token(user, "access"),
            "refresh_token": create_token(user, "refresh"),
        }
    ), 201


@auth_bp.post("/login")
@limiter.limit("20 per minute")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return api_error("Email and password are required.", 400)

    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.password_hash, password):
        return api_error("Invalid email or password.", 401)
    if not user.is_active:
        return api_error("This account has been deactivated.", 403)

    log_audit(action="user.login", entity_type="user", entity_id=user.id, actor_user_id=user.id)
    db.session.commit()

    return jsonify(
        {
            "user": _serialize_user_with_profile(user),
            "access_token": create_token(user, "access"),
            "refresh_token": create_token(user, "refresh"),
        }
    )


@auth_bp.post("/refresh")
def refresh():
    data = request.get_json(silent=True) or {}
    token = data.get("refresh_token") or ""
    if not token:
        return api_error("Refresh token is required.", 400)
    try:
        payload = decode_token(token)
        if payload.get("type") != "refresh":
            return api_error("Invalid token type.", 401)
        user_id = int(payload["sub"])
    except (jwt.ExpiredSignatureError, jwt.InvalidTokenError, KeyError, ValueError):
        return api_error("Invalid or expired refresh token.", 401)

    user = db.session.get(User, user_id)
    if not user or not user.is_active:
        return api_error("Account is inactive or not found.", 401)

    return jsonify({"access_token": create_token(user, "access")})


@auth_bp.get("/me")
@auth_required
def me():
    return jsonify({"user": _serialize_user_with_profile(g.current_user)})


def _serialize_user_with_profile(user: User) -> dict:
    payload = user.to_dict(include_private=True)
    if user.role == UserRole.DONOR and user.donor_profile:
        payload["profile"] = user.donor_profile.to_dict(include_private=True)
    elif user.role == UserRole.NGO and user.ngo_profile:
        payload["profile"] = user.ngo_profile.to_dict(include_private=True)
    elif user.role == UserRole.VOLUNTEER and user.volunteer_profile:
        payload["profile"] = user.volunteer_profile.to_dict(include_private=True)
    else:
        payload["profile"] = None
    return payload
