from datetime import datetime, timezone
from flask import Blueprint, current_app, g, jsonify, request

from app.extensions import db
from app.models.donation import Donation, DonationStatus
from app.models.matching import CollectionAssignment, DeliveryConfirmation
from app.models.operations import Notification
from app.models.profiles import NGOProfile
from app.models.user import Organisation, UserRole, VerificationStatus
from app.services.audit import log_audit
from app.services.freshness import compute_eta_risk, compute_freshness_metrics, estimate_nutrition_profile, haversine_km
from app.services.routing import compute_smart_routes
from app.services.state_machine import validate_transition
from app.utils.auth import auth_required, roles_required
from app.utils.errors import api_error

volunteers_bp = Blueprint("volunteers", __name__, url_prefix="/api/v1")


def _serialize_task(donation: Donation, include_private: bool = False) -> dict:
    data = donation.to_dict(include_private_location=include_private)
    ngo = donation.accepted_by_ngo
    data["ngo_locality"] = ngo.organisation.locality if ngo and ngo.organisation else None
    if include_private and ngo and ngo.organisation:
        data["ngo_address"] = ngo.organisation.address_line
        data["ngo_latitude"] = ngo.organisation.latitude
        data["ngo_longitude"] = ngo.organisation.longitude
    data["assignment"] = donation.assignment.to_dict() if donation.assignment else None
    return data


@volunteers_bp.get("/volunteers/tasks")
@roles_required(UserRole.VOLUNTEER, UserRole.ADMIN)
def list_volunteer_tasks():
    user = g.current_user
    vol = user.volunteer_profile

    open_donations = (
        Donation.query.filter_by(status=DonationStatus.ACCEPTED)
        .order_by(Donation.pickup_deadline.asc())
        .all()
    )
    open_tasks = [_serialize_task(d, include_private=False) for d in open_donations]

    my_tasks = []
    if vol:
        assigned = (
            Donation.query.join(CollectionAssignment)
            .filter(CollectionAssignment.volunteer_profile_id == vol.id)
            .order_by(Donation.updated_at.desc())
            .all()
        )
        my_tasks = [_serialize_task(d, include_private=True) for d in assigned]

    return jsonify({"open_tasks": open_tasks, "my_tasks": my_tasks})


@volunteers_bp.post("/volunteers/tasks/<int:donation_id>/claim")
@roles_required(UserRole.VOLUNTEER)
def claim_task(donation_id: int):
    vol = g.current_user.volunteer_profile
    if not vol:
        return api_error("Volunteer profile not found.", 404)

    donation = db.session.get(Donation, donation_id)
    if not donation:
        return api_error("Donation not found.", 404)

    ok, err = validate_transition(donation, DonationStatus.COLLECTION_ASSIGNED)
    if not ok:
        return api_error(err or "This donation is not available for pickup assignment.", 409)

    now = datetime.now(timezone.utc)
    assignment = donation.assignment
    if not assignment:
        assignment = CollectionAssignment(donation_id=donation.id)
        db.session.add(assignment)

    assignment.volunteer_profile_id = vol.id
    assignment.assigned_by_user_id = g.current_user.id
    assignment.status = "assigned"
    assignment.assigned_at = now
    donation.status = DonationStatus.COLLECTION_ASSIGNED

    if donation.donor:
        db.session.add(
            Notification(
                user_id=donation.donor.user_id,
                title="Volunteer assigned",
                message=f"{g.current_user.full_name} will pick up '{donation.title}'.",
                category="match",
                related_donation_id=donation.id,
            )
        )
    if donation.accepted_by_ngo:
        db.session.add(
            Notification(
                user_id=donation.accepted_by_ngo.user_id,
                title="Volunteer assigned",
                message=f"{g.current_user.full_name} claimed collection for '{donation.title}'.",
                category="match",
                related_donation_id=donation.id,
            )
        )

    log_audit(
        action="assignment.claimed",
        entity_type="donation",
        entity_id=donation.id,
        actor_user_id=g.current_user.id,
        details={"volunteer_profile_id": vol.id},
    )
    db.session.commit()
    return jsonify({"task": _serialize_task(donation, include_private=True)})


@volunteers_bp.post("/volunteers/tasks/<int:donation_id>/pickup")
@roles_required(UserRole.VOLUNTEER)
def confirm_pickup(donation_id: int):
    vol = g.current_user.volunteer_profile
    donation = db.session.get(Donation, donation_id)
    if not donation or not donation.assignment or not vol:
        return api_error("Assigned task not found.", 404)
    if donation.assignment.volunteer_profile_id != vol.id:
        return api_error("You are not assigned to this collection.", 403)

    ok, err = validate_transition(donation, DonationStatus.PICKED_UP)
    if not ok:
        return api_error(err or "Cannot mark picked up from current state.", 409)

    donation.status = DonationStatus.PICKED_UP
    donation.assignment.status = "picked_up"
    donation.assignment.picked_up_at = datetime.now(timezone.utc)

    if donation.accepted_by_ngo:
        db.session.add(
            Notification(
                user_id=donation.accepted_by_ngo.user_id,
                title="Donation picked up",
                message=f"'{donation.title}' is on the way with {g.current_user.full_name}.",
                category="info",
                related_donation_id=donation.id,
            )
        )

    log_audit(
        action="assignment.picked_up",
        entity_type="donation",
        entity_id=donation.id,
        actor_user_id=g.current_user.id,
    )
    db.session.commit()
    return jsonify({"task": _serialize_task(donation, include_private=True)})


@volunteers_bp.post("/volunteers/tasks/<int:donation_id>/deliver")
@roles_required(UserRole.VOLUNTEER)
def confirm_delivery(donation_id: int):
    vol = g.current_user.volunteer_profile
    donation = db.session.get(Donation, donation_id)
    if not donation or not donation.assignment or not vol:
        return api_error("Assigned task not found.", 404)
    if donation.assignment.volunteer_profile_id != vol.id:
        return api_error("You are not assigned to this collection.", 403)

    ok, err = validate_transition(donation, DonationStatus.DELIVERED)
    if not ok:
        return api_error(err or "Cannot mark delivered from current state.", 409)

    donation.status = DonationStatus.DELIVERED
    donation.assignment.status = "delivered"
    donation.assignment.delivered_at = datetime.now(timezone.utc)
    vol.completed_collections += 1

    if donation.accepted_by_ngo:
        db.session.add(
            Notification(
                user_id=donation.accepted_by_ngo.user_id,
                title="Delivery arrived — please confirm receipt",
                message=f"'{donation.title}' was delivered by {g.current_user.full_name}.",
                category="info",
                related_donation_id=donation.id,
            )
        )

    log_audit(
        action="assignment.delivered",
        entity_type="donation",
        entity_id=donation.id,
        actor_user_id=g.current_user.id,
    )
    db.session.commit()
    return jsonify({"task": _serialize_task(donation, include_private=True)})


@volunteers_bp.post("/donations/<int:donation_id>/confirm-receipt")
@roles_required(UserRole.NGO)
def confirm_receipt(donation_id: int):
    ngo: NGOProfile | None = g.current_user.ngo_profile
    donation = db.session.get(Donation, donation_id)
    if not donation or not ngo:
        return api_error("Donation not found.", 404)
    if donation.accepted_by_ngo_id != ngo.id:
        return api_error("Only the accepting NGO can confirm receipt.", 403)

    ok, err = validate_transition(donation, DonationStatus.COMPLETED)
    if not ok:
        return api_error(err or "Donation must be delivered before completion.", 409)

    data = request.get_json(silent=True) or {}
    meals_received = int(data.get("meals_received") or donation.quantity_meals)
    meals_distributed = int(data.get("meals_distributed") or meals_received)
    notes = (data.get("condition_notes") or "Received in good condition.").strip()

    now = datetime.now(timezone.utc)
    confirmation = DeliveryConfirmation(
        donation_id=donation.id,
        received_by_user_id=g.current_user.id,
        meals_received=max(0, meals_received),
        meals_distributed=max(0, meals_distributed),
        condition_notes=notes,
        received_at=now,
        distributed_at=now,
    )
    db.session.add(confirmation)

    donation.status = DonationStatus.COMPLETED
    ngo.current_reserved_meals = max(0, ngo.current_reserved_meals - donation.quantity_meals)
    ngo.total_meals_received += meals_received
    if donation.donor:
        donation.donor.total_meals_donated += meals_received
        db.session.add(
            Notification(
                user_id=donation.donor.user_id,
                title="Donation completed",
                message=f"{ngo.organisation.name} confirmed receipt of {meals_received} meals from '{donation.title}'.",
                category="info",
                related_donation_id=donation.id,
            )
        )

    log_audit(
        action="donation.completed",
        entity_type="donation",
        entity_id=donation.id,
        actor_user_id=g.current_user.id,
        details={"meals_received": meals_received, "meals_distributed": meals_distributed},
    )
    db.session.commit()
    return jsonify(
        {
            "donation": donation.to_dict(include_private_location=True),
            "confirmation": confirmation.to_dict(),
        }
    )


@volunteers_bp.patch("/notifications/<int:notif_id>/read")
@auth_required
def mark_notification_read(notif_id: int):
    notif = Notification.query.filter_by(id=notif_id, user_id=g.current_user.id).first()
    if not notif:
        return api_error("Notification not found.", 404)
    notif.is_read = True
    db.session.commit()
    return jsonify({"notification": notif.to_dict()})


@volunteers_bp.post("/notifications/read-all")
@auth_required
def mark_all_notifications_read():
    Notification.query.filter_by(user_id=g.current_user.id, is_read=False).update(
        {"is_read": True}
    )
    db.session.commit()
    return jsonify({"status": "ok"})


@volunteers_bp.post("/volunteers/location")
@roles_required(UserRole.VOLUNTEER)
def update_volunteer_location():
    """Record live GPS ping from a volunteer during active delivery."""
    vol = g.current_user.volunteer_profile
    if not vol:
        return api_error("Volunteer profile not found.", 404)
    data = request.get_json(silent=True) or {}
    try:
        lat = float(data.get("latitude"))
        lng = float(data.get("longitude"))
    except (TypeError, ValueError):
        return api_error("Valid numeric latitude and longitude are required.", 400)
    if not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
        return api_error("Latitude or longitude out of valid range.", 400)

    vol.latitude = lat
    vol.longitude = lng
    vol.updated_at = datetime.now(timezone.utc)
    db.session.commit()
    return jsonify(
        {
            "status": "ok",
            "latitude": lat,
            "longitude": lng,
            "updated_at": vol.updated_at.isoformat(),
        }
    )


@volunteers_bp.get("/donations/<int:donation_id>/freshness")
@auth_required
def donation_freshness(donation_id: int):
    """Live freshness decay score, nutrition estimate, and ETA delay-risk for a donation."""
    donation = db.session.get(Donation, donation_id)
    if not donation:
        return api_error("Donation not found.", 404)

    freshness = compute_freshness_metrics(donation)
    slug = donation.category.slug if donation.category else "cooked-meals"
    nutrition = estimate_nutrition_profile(slug, donation.is_vegetarian, donation.quantity_meals)

    distance_km = None
    if (
        donation.latitude is not None
        and donation.longitude is not None
        and donation.accepted_by_ngo
        and donation.accepted_by_ngo.organisation
        and donation.accepted_by_ngo.organisation.latitude is not None
        and donation.accepted_by_ngo.organisation.longitude is not None
    ):
        distance_km = haversine_km(
            donation.latitude,
            donation.longitude,
            donation.accepted_by_ngo.organisation.latitude,
            donation.accepted_by_ngo.organisation.longitude,
        )
    eta = compute_eta_risk(distance_km, freshness.get("minutes_left"))
    return jsonify({"freshness": freshness, "nutrition": nutrition, "eta": eta})


@volunteers_bp.get("/map/locations")
@auth_required
def map_locations():
    """Role-aware live pins including freshness decay scores and active courier coordinates."""
    user = g.current_user
    role = user.role.value

    my_location = None
    if user.role == UserRole.DONOR and user.donor_profile and user.donor_profile.organisation:
        org = user.donor_profile.organisation
        if org.latitude is not None and org.longitude is not None:
            my_location = {"lat": org.latitude, "lng": org.longitude, "label": org.name}
    elif user.role == UserRole.NGO and user.ngo_profile and user.ngo_profile.organisation:
        org = user.ngo_profile.organisation
        if org.latitude is not None and org.longitude is not None:
            my_location = {"lat": org.latitude, "lng": org.longitude, "label": org.name}
    elif user.role == UserRole.VOLUNTEER and user.volunteer_profile:
        vp = user.volunteer_profile
        if vp.latitude is not None and vp.longitude is not None:
            my_location = {"lat": vp.latitude, "lng": vp.longitude, "label": user.full_name}

    ngos = (
        NGOProfile.query.join(Organisation)
        .filter(Organisation.verification_status == VerificationStatus.VERIFIED)
        .all()
    )
    ngo_pins = [
        {
            "id": n.id,
            "name": n.organisation.name,
            "locality": n.organisation.locality,
            "lat": n.organisation.latitude,
            "lng": n.organisation.longitude,
            "available_capacity": n.available_capacity,
            "type": "ngo",
            "is_demo": n.organisation.is_demo,
        }
        for n in ngos
        if n.organisation.latitude is not None and n.organisation.longitude is not None
    ]

    donations = Donation.query.filter(
        Donation.status.in_(
            [
                DonationStatus.AVAILABLE,
                DonationStatus.ACCEPTED,
                DonationStatus.COLLECTION_ASSIGNED,
                DonationStatus.PICKED_UP,
            ]
        )
    ).all()

    donation_pins = []
    active_couriers = []
    for d in donations:
        freshness = compute_freshness_metrics(d)
        ngo_org = d.accepted_by_ngo.organisation if d.accepted_by_ngo else None
        if d.latitude is not None and d.longitude is not None:
            pin = {
                "id": d.id,
                "title": d.title,
                "locality": d.locality,
                "quantity_meals": d.quantity_meals,
                "status": d.status.value,
                "lat": d.latitude,
                "lng": d.longitude,
                "type": "donation",
                "is_demo": d.is_demo,
                "freshness": freshness,
                "ngo_lat": ngo_org.latitude if ngo_org else None,
                "ngo_lng": ngo_org.longitude if ngo_org else None,
                "ngo_name": ngo_org.name if ngo_org else None,
            }
            donation_pins.append(pin)

        if d.status in {DonationStatus.COLLECTION_ASSIGNED, DonationStatus.PICKED_UP} and d.assignment:
            vp = d.assignment.volunteer
            # Privacy: only expose active courier coordinates to authorized parties
            is_authorized = (
                user.role == UserRole.ADMIN
                or (user.role == UserRole.DONOR and user.donor_profile and d.donor_profile_id == user.donor_profile.id)
                or (user.role == UserRole.NGO and user.ngo_profile and d.accepted_by_ngo_id == user.ngo_profile.id)
                or (user.role == UserRole.VOLUNTEER and user.volunteer_profile and vp and vp.id == user.volunteer_profile.id)
            )
            if is_authorized and vp and vp.latitude is not None and vp.longitude is not None:
                dist = None
                if ngo_org and ngo_org.latitude is not None and ngo_org.longitude is not None:
                    dist = haversine_km(vp.latitude, vp.longitude, ngo_org.latitude, ngo_org.longitude)
                active_couriers.append(
                    {
                        "donation_id": d.id,
                        "donation_title": d.title,
                        "status": d.status.value,
                        "volunteer_name": vp.user.full_name if vp.user else "Volunteer",
                        "vehicle_type": vp.vehicle_type,
                        "lat": vp.latitude,
                        "lng": vp.longitude,
                        "updated_at": vp.updated_at.isoformat() if vp.updated_at else None,
                        "freshness": freshness,
                        "eta": compute_eta_risk(dist, freshness.get("minutes_left")),
                        "pickup_lat": d.latitude,
                        "pickup_lng": d.longitude,
                        "dropoff_lat": ngo_org.latitude if ngo_org else None,
                        "dropoff_lng": ngo_org.longitude if ngo_org else None,
                    }
                )

    center = my_location or {"lat": 20.2961, "lng": 85.8245}
    return jsonify(
        {
            "role": role,
            "center": {"lat": center["lat"], "lng": center["lng"]},
            "my_location": my_location,
            "ngos": ngo_pins,
            "donations": donation_pins,
            "active_couriers": active_couriers,
        }
    )


@volunteers_bp.get("/public/pulse")
def public_pulse():
    """Privacy-safe live aggregate stats for the public homepage Bento cards."""
    now = datetime.now(timezone.utc)
    verified_ngos = (
        NGOProfile.query.join(Organisation)
        .filter(Organisation.verification_status == VerificationStatus.VERIFIED)
        .count()
    )
    active_donations = Donation.query.filter(
        Donation.status.in_(
            [
                DonationStatus.AVAILABLE,
                DonationStatus.ACCEPTED,
                DonationStatus.COLLECTION_ASSIGNED,
                DonationStatus.PICKED_UP,
            ]
        )
    ).all()
    completed = Donation.query.filter_by(status=DonationStatus.COMPLETED).all()
    expired_count = Donation.query.filter_by(status=DonationStatus.EXPIRED).count()

    meals_rescued = sum(d.quantity_meals for d in completed)
    active_couriers = sum(
        1 for d in active_donations
        if d.status in {DonationStatus.COLLECTION_ASSIGNED, DonationStatus.PICKED_UP}
    )
    urgent_count = 0
    localities = []
    seen = set()
    for d in active_donations:
        f = compute_freshness_metrics(d, now=now)
        if f.get("level") == "urgent":
            urgent_count += 1
        loc = (d.locality or "").strip()
        if loc and loc not in seen:
            seen.add(loc)
            localities.append(loc)

    ai_configured = bool(current_app.config.get("GEMINI_API_KEY"))

    return jsonify(
        {
            "smartmatch": {
                "verified_ngos": verified_ngos,
                "active_donations": len(active_donations),
                "completed_rescues": len(completed),
                "meals_rescued": meals_rescued,
            },
            "dispatch": {
                "active_couriers_count": active_couriers,
                "active_localities": localities[:4],
                "status": "live" if active_couriers > 0 else "standby",
            },
            "voiceloop": {
                "ai_configured": ai_configured,
                "mode": "gemini" if ai_configured else "offline_fallback",
            },
            "safety": {
                "urgent_expiring_soon": urgent_count,
                "expired_blocked": expired_count,
                "active_monitored": len(active_donations),
            },
            "updated_at": now.isoformat(),
        }
    )


@volunteers_bp.post("/routing/smart-route")
@auth_required
def smart_route():
    """
    Calculate the fastest route with optional live traffic (TomTom / Google Maps)
    and automatic OSRM alternatives + Gemini dispatch recommendation.
    """
    data = request.get_json(silent=True) or {}
    try:
        origin_lat = float(data.get("origin_lat"))
        origin_lng = float(data.get("origin_lng"))
        dest_lat = float(data.get("dest_lat"))
        dest_lng = float(data.get("dest_lng"))
    except (TypeError, ValueError):
        return api_error("Valid origin_lat, origin_lng, dest_lat, and dest_lng are required.", 400)

    if not (-90 <= origin_lat <= 90 and -180 <= origin_lng <= 180 and -90 <= dest_lat <= 90 and -180 <= dest_lng <= 180):
        return api_error("Coordinates are out of valid bounds.", 400)

    minutes_left = None
    freshness_level = None
    donation_title = "Active Food Rescue"
    donation_id = data.get("donation_id")
    if donation_id is not None:
        try:
            d = db.session.get(Donation, int(donation_id))
            if d:
                donation_title = d.title
                f = compute_freshness_metrics(d)
                minutes_left = f.get("minutes_left")
                freshness_level = f.get("level")
        except (TypeError, ValueError):
            pass

    result = compute_smart_routes(
        origin_lat=origin_lat,
        origin_lng=origin_lng,
        dest_lat=dest_lat,
        dest_lng=dest_lng,
        minutes_left=minutes_left,
        freshness_level=freshness_level,
        donation_title=donation_title,
    )
    return jsonify(result)
