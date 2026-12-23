import os
import uuid
from datetime import datetime, timezone
from flask import Blueprint, current_app, g, jsonify, request, send_from_directory

from app.extensions import db
from app.models.donation import (
    Donation,
    DonationImage,
    DonationStatus,
    FoodCategory,
    StorageCondition,
)
from app.models.operations import Notification
from app.models.profiles import NGOProfile
from app.models.user import UserRole
from app.services.audit import log_audit
from app.services.state_machine import is_eligible_for_matching, validate_transition
from app.utils.auth import auth_required, roles_required
from app.utils.errors import api_error
from app.utils.validators import parse_iso_datetime, sanitize_filename_ext

donations_bp = Blueprint("donations", __name__, url_prefix="/api/v1")


@donations_bp.get("/categories")
def list_categories():
    categories = FoodCategory.query.order_by(FoodCategory.name.asc()).all()
    return jsonify({"categories": [c.to_dict() for c in categories]})


@donations_bp.get("/donations")
@auth_required
def list_donations():
    user = g.current_user
    status_filter = request.args.get("status")
    locality_filter = request.args.get("locality")
    category_slug = request.args.get("category")
    vegetarian_filter = request.args.get("vegetarian")
    search_q = request.args.get("search")

    query = Donation.query

    if user.role == UserRole.DONOR:
        if not user.donor_profile:
            return jsonify({"donations": []})
        query = query.filter_by(donor_profile_id=user.donor_profile.id)
    elif user.role == UserRole.NGO:
        if status_filter == "mine" and user.ngo_profile:
            query = query.filter_by(accepted_by_ngo_id=user.ngo_profile.id)
        else:
            query = query.filter(Donation.status == DonationStatus.AVAILABLE)
    elif user.role == UserRole.VOLUNTEER:
        query = query.filter(
            Donation.status.in_(
                [DonationStatus.ACCEPTED, DonationStatus.COLLECTION_ASSIGNED, DonationStatus.PICKED_UP]
            )
        )

    if status_filter and status_filter != "mine":
        try:
            query = query.filter_by(status=DonationStatus(status_filter))
        except ValueError:
            return api_error(f"Unknown status filter: {status_filter}", 400)

    if locality_filter:
        query = query.filter(Donation.locality.ilike(f"%{locality_filter.strip()}%"))

    if category_slug:
        query = query.join(FoodCategory).filter(FoodCategory.slug == category_slug.strip())

    if vegetarian_filter in {"true", "1"}:
        query = query.filter(Donation.is_vegetarian.is_(True))
    elif vegetarian_filter in {"false", "0"}:
        query = query.filter(Donation.is_vegetarian.is_(False))

    if search_q:
        like_term = f"%{search_q.strip()}%"
        query = query.filter(
            db.or_(Donation.title.ilike(like_term), Donation.description.ilike(like_term))
        )

    donations = query.order_by(Donation.created_at.desc()).limit(100).all()

    results = []
    for d in donations:
        can_see_private = (
            user.role == UserRole.ADMIN
            or (
                user.role == UserRole.DONOR
                and user.donor_profile
                and d.donor_profile_id == user.donor_profile.id
            )
            or (
                user.role == UserRole.NGO
                and user.ngo_profile
                and d.accepted_by_ngo_id == user.ngo_profile.id
            )
        )
        results.append(d.to_dict(include_private_location=bool(can_see_private)))

    return jsonify({"donations": results})


@donations_bp.post("/donations")
@roles_required(UserRole.DONOR)
def create_donation():
    user = g.current_user
    if not user.donor_profile:
        return api_error("Donor profile not found.", 404)

    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    if len(title) < 3:
        return api_error("Donation title must be at least 3 characters.", 400)

    category_id = data.get("category_id")
    category = db.session.get(FoodCategory, category_id) if category_id else None
    if not category:
        return api_error("A valid food category is required.", 400)

    try:
        quantity_meals = int(data.get("quantity_meals") or 0)
    except (ValueError, TypeError):
        quantity_meals = 0
    if quantity_meals <= 0:
        return api_error("quantity_meals must be a positive integer.", 400)

    try:
        prepared_at = parse_iso_datetime(data.get("prepared_at"))
        pickup_deadline = parse_iso_datetime(data.get("pickup_deadline"))
    except ValueError:
        return api_error("prepared_at and pickup_deadline must be valid ISO timestamps.", 400)

    if not prepared_at or not pickup_deadline:
        return api_error("prepared_at and pickup_deadline are required for FSSAI tracking.", 400)

    if pickup_deadline <= prepared_at:
        return api_error("pickup_deadline must be after prepared_at.", 400)

    try:
        storage_condition = StorageCondition(data.get("storage_condition", "ambient"))
    except ValueError:
        return api_error("Invalid storage_condition.", 400)

    donor_safety_declaration = bool(data.get("donor_safety_declaration", False))
    publish_now = bool(data.get("publish", False))
    if publish_now and not donor_safety_declaration:
        return api_error(
            "You must confirm the food safety responsibility declaration before publishing.",
            400,
        )

    if publish_now and pickup_deadline <= datetime.now(timezone.utc):
        return api_error("pickup_deadline must be in the future to publish.", 400)

    org = user.donor_profile.organisation
    donation = Donation(
        donor_profile_id=user.donor_profile.id,
        category_id=category.id,
        title=title,
        description=(data.get("description") or "").strip() or None,
        quantity_meals=quantity_meals,
        estimated_weight_kg=data.get("estimated_weight_kg"),
        is_vegetarian=bool(data.get("is_vegetarian", True)),
        allergens=data.get("allergens") or [],
        storage_condition=storage_condition,
        packaging_notes=(data.get("packaging_notes") or "").strip() or None,
        prepared_at=prepared_at,
        pickup_deadline=pickup_deadline,
        donor_safety_declaration=donor_safety_declaration,
        ai_assisted_entry=bool(data.get("ai_assisted_entry", False)),
        ai_fields_reviewed_by_human=bool(data.get("ai_fields_reviewed_by_human", True)),
        pickup_address=(data.get("pickup_address") or (org.address_line if org else "")).strip(),
        locality=(data.get("locality") or (org.locality if org else "Bhubaneswar")).strip(),
        city=(data.get("city") or (org.city if org else "Bhubaneswar")).strip(),
        latitude=data.get("latitude") or (org.latitude if org else None),
        longitude=data.get("longitude") or (org.longitude if org else None),
        status=DonationStatus.AVAILABLE if publish_now else DonationStatus.DRAFT,
    )
    db.session.add(donation)
    db.session.flush()

    log_audit(
        action="donation.created",
        entity_type="donation",
        entity_id=donation.id,
        actor_user_id=user.id,
        details={"status": donation.status.value, "quantity_meals": donation.quantity_meals},
    )
    db.session.commit()
    return jsonify({"donation": donation.to_dict(include_private_location=True)}), 201


@donations_bp.get("/donations/<int:donation_id>")
@auth_required
def get_donation(donation_id: int):
    donation = db.session.get(Donation, donation_id)
    if not donation:
        return api_error("Donation not found.", 404)

    user = g.current_user
    can_see_private = (
        user.role == UserRole.ADMIN
        or (user.donor_profile and donation.donor_profile_id == user.donor_profile.id)
        or (user.ngo_profile and donation.accepted_by_ngo_id == user.ngo_profile.id)
    )
    return jsonify({"donation": donation.to_dict(include_private_location=bool(can_see_private))})


@donations_bp.post("/donations/<int:donation_id>/images")
@roles_required(UserRole.DONOR, UserRole.ADMIN)
def upload_donation_image(donation_id: int):
    donation = db.session.get(Donation, donation_id)
    if not donation:
        return api_error("Donation not found.", 404)

    user = g.current_user
    if user.role == UserRole.DONOR and (
        not user.donor_profile or donation.donor_profile_id != user.donor_profile.id
    ):
        return api_error("You can only upload images to your own donations.", 403)

    if "file" not in request.files:
        return api_error("No image file provided.", 400)

    file = request.files["file"]
    if not file.filename:
        return api_error("Empty filename.", 400)

    allowed = current_app.config["ALLOWED_IMAGE_EXTENSIONS"]
    ext = sanitize_filename_ext(file.filename, allowed)
    if not ext:
        return api_error(f"Unsupported file type. Allowed: {', '.join(sorted(allowed))}.", 400)

    if file.mimetype and not file.mimetype.startswith("image/"):
        return api_error("Invalid MIME type; only image uploads are allowed.", 400)

    safe_name = f"{uuid.uuid4().hex}.{ext}"
    upload_dir = current_app.config["UPLOAD_FOLDER"]
    os.makedirs(upload_dir, exist_ok=True)
    file.save(os.path.join(upload_dir, safe_name))

    img = DonationImage(
        donation_id=donation.id,
        file_path=f"/api/v1/uploads/{safe_name}",
        original_filename=file.filename[:255],
        mime_type=file.mimetype,
    )
    db.session.add(img)
    log_audit(
        action="donation.image_uploaded",
        entity_type="donation",
        entity_id=donation.id,
        actor_user_id=user.id,
        details={"filename": safe_name},
    )
    db.session.commit()
    return jsonify({"image": img.to_dict()}), 201


@donations_bp.get("/uploads/<path:filename>")
def serve_upload(filename: str):
    return send_from_directory(current_app.config["UPLOAD_FOLDER"], filename)


@donations_bp.patch("/donations/<int:donation_id>/status")
@auth_required
def update_donation_status(donation_id: int):
    donation = db.session.get(Donation, donation_id)
    if not donation:
        return api_error("Donation not found.", 404)

    user = g.current_user
    data = request.get_json(silent=True) or {}
    target_str = (data.get("status") or "").strip().lower()
    reason = (data.get("reason") or "").strip() or None

    try:
        target = DonationStatus(target_str)
    except ValueError:
        return api_error(f"Invalid donation status: {target_str}", 400)

    is_owner = user.donor_profile and donation.donor_profile_id == user.donor_profile.id
    if user.role == UserRole.DONOR and not is_owner:
        return api_error("You can only update your own donations.", 403)
    if user.role == UserRole.NGO and target not in {DonationStatus.ACCEPTED, DonationStatus.COMPLETED}:
        return api_error("NGOs can only accept or complete eligible donations.", 403)

    ok, err = validate_transition(donation, target)
    if not ok:
        return api_error(err or "Invalid status transition.", 409)

    if target == DonationStatus.ACCEPTED and user.role == UserRole.NGO:
        eligible, elig_err = is_eligible_for_matching(donation)
        if not eligible:
            return api_error(elig_err or "Donation is not eligible.", 409)
        ngo: NGOProfile | None = user.ngo_profile
        if not ngo:
            return api_error("NGO profile not found.", 404)
        donation.accepted_by_ngo_id = ngo.id
        ngo.current_reserved_meals += donation.quantity_meals

    previous = donation.status.value
    donation.status = target
    donation.status_reason = reason

    log_audit(
        action="donation.status_changed",
        entity_type="donation",
        entity_id=donation.id,
        actor_user_id=user.id,
        details={"from": previous, "to": target.value, "reason": reason},
    )
    db.session.commit()
    return jsonify({"donation": donation.to_dict(include_private_location=True)})


@donations_bp.get("/notifications")
@auth_required
def list_notifications():
    items = (
        Notification.query.filter_by(user_id=g.current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(30)
        .all()
    )
    return jsonify({"notifications": [n.to_dict() for n in items]})
