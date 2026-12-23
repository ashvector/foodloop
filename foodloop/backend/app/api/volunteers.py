from datetime import datetime, timezone
from flask import Blueprint, g, jsonify, request

from app.extensions import db
from app.models.donation import Donation, DonationStatus
from app.models.matching import CollectionAssignment, DeliveryConfirmation
from app.models.operations import Notification
from app.models.profiles import NGOProfile
from app.models.user import Organisation, UserRole, VerificationStatus
from app.services.audit import log_audit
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


@volunteers_bp.get("/map/locations")
@auth_required
def map_locations():
    """Return locality-safe pins for OpenStreetMap/Leaflet around Bhubaneswar."""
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
    donation_pins = [
        {
            "id": d.id,
            "title": d.title,
            "locality": d.locality,
            "quantity_meals": d.quantity_meals,
            "status": d.status.value,
            "lat": d.latitude,
            "lng": d.longitude,
            "type": "donation",
            "is_demo": d.is_demo,
        }
        for d in donations
        if d.latitude is not None and d.longitude is not None
    ]

    return jsonify(
        {
            "center": {"lat": 20.2961, "lng": 85.8245},
            "ngos": ngo_pins,
            "donations": donation_pins,
        }
    )
