from flask import Blueprint, g, jsonify, request

from app.extensions import db
from app.models.donation import Donation, DonationStatus
from app.models.operations import Notification
from app.models.profiles import NGOProfile
from app.models.user import UserRole, VerificationStatus
from app.services.audit import log_audit
from app.services.matching import compute_smart_matches
from app.services.state_machine import is_eligible_for_matching, validate_transition
from app.utils.auth import roles_required
from app.utils.errors import api_error

matching_bp = Blueprint("matching", __name__, url_prefix="/api/v1")


@matching_bp.get("/donations/<int:donation_id>/matches")
@roles_required(UserRole.DONOR, UserRole.ADMIN)
def get_donation_matches(donation_id: int):
    donation = db.session.get(Donation, donation_id)
    if not donation:
        return api_error("Donation not found.", 404)

    user = g.current_user
    if user.role == UserRole.DONOR and (
        not user.donor_profile or donation.donor_profile_id != user.donor_profile.id
    ):
        return api_error("You can only view matches for your own donations.", 403)

    result = compute_smart_matches(donation, persist=True)
    log_audit(
        action="smartmatch.computed",
        entity_type="donation",
        entity_id=donation.id,
        actor_user_id=user.id,
        details={"eligible": result["eligible"], "count": len(result["matches"])},
    )
    db.session.commit()
    return jsonify(result)


@matching_bp.post("/donations/<int:donation_id>/accept")
@roles_required(UserRole.NGO)
def accept_donation(donation_id: int):
    donation = db.session.get(Donation, donation_id)
    if not donation:
        return api_error("Donation not found.", 404)

    ngo: NGOProfile | None = g.current_user.ngo_profile
    if not ngo:
        return api_error("NGO profile not found.", 404)

    if ngo.organisation.verification_status != VerificationStatus.VERIFIED:
        return api_error(
            "Your organisation must be verified by an administrator before accepting donations.",
            403,
        )

    eligible, elig_err = is_eligible_for_matching(donation)
    if not eligible:
        return api_error(elig_err or "Donation is not eligible.", 409)

    ok, trans_err = validate_transition(donation, DonationStatus.ACCEPTED)
    if not ok:
        return api_error(trans_err or "Donation cannot be accepted.", 409)

    if ngo.available_capacity < donation.quantity_meals:
        return api_error(
            f"Insufficient collection capacity ({ngo.available_capacity} meals available).",
            409,
        )

    donation.status = DonationStatus.ACCEPTED
    donation.accepted_by_ngo_id = ngo.id
    ngo.current_reserved_meals += donation.quantity_meals

    # Notify donor
    if donation.donor:
        db.session.add(
            Notification(
                user_id=donation.donor.user_id,
                title="Donation accepted",
                message=f"{ngo.organisation.name} accepted '{donation.title}' ({donation.quantity_meals} meals).",
                category="match",
                related_donation_id=donation.id,
            )
        )

    log_audit(
        action="donation.accepted",
        entity_type="donation",
        entity_id=donation.id,
        actor_user_id=g.current_user.id,
        details={"ngo_profile_id": ngo.id, "ngo_name": ngo.organisation.name},
    )
    db.session.commit()
    return jsonify({"donation": donation.to_dict(include_private_location=True)})


@matching_bp.post("/donations/<int:donation_id>/decline")
@roles_required(UserRole.NGO)
def decline_donation(donation_id: int):
    donation = db.session.get(Donation, donation_id)
    if not donation:
        return api_error("Donation not found.", 404)

    ngo: NGOProfile | None = g.current_user.ngo_profile
    if not ngo:
        return api_error("NGO profile not found.", 404)

    data = request.get_json(silent=True) or {}
    reason = (data.get("reason") or "Declined by NGO").strip()

    log_audit(
        action="donation.declined",
        entity_type="donation",
        entity_id=donation.id,
        actor_user_id=g.current_user.id,
        details={"ngo_profile_id": ngo.id, "reason": reason},
    )
    db.session.commit()
    return jsonify({"status": "declined", "donation_id": donation.id, "reason": reason})
