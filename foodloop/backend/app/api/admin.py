from datetime import datetime, timezone
from flask import Blueprint, g, jsonify, request

from app.extensions import db
from app.models.donation import Donation, DonationStatus
from app.models.operations import AuditLog, ReviewReport
from app.models.profiles import NGOProfile
from app.models.user import Organisation, User, UserRole, VerificationStatus
from app.services.audit import log_audit
from app.utils.auth import roles_required
from app.utils.errors import api_error

admin_bp = Blueprint("admin", __name__, url_prefix="/api/v1/admin")


@admin_bp.get("/overview")
@roles_required(UserRole.ADMIN)
def overview():
    return jsonify(
        {
            "metrics": {
                "total_users": User.query.count(),
                "total_donors": User.query.filter_by(role=UserRole.DONOR).count(),
                "total_ngos": User.query.filter_by(role=UserRole.NGO).count(),
                "total_volunteers": User.query.filter_by(role=UserRole.VOLUNTEER).count(),
                "pending_verifications": Organisation.query.filter_by(
                    verification_status=VerificationStatus.PENDING
                ).count(),
                "active_donations": Donation.query.filter(
                    Donation.status.in_(
                        [
                            DonationStatus.AVAILABLE,
                            DonationStatus.ACCEPTED,
                            DonationStatus.COLLECTION_ASSIGNED,
                            DonationStatus.PICKED_UP,
                        ]
                    )
                ).count(),
                "completed_donations": Donation.query.filter_by(
                    status=DonationStatus.COMPLETED
                ).count(),
                "open_reports": ReviewReport.query.filter_by(status="open").count(),
            },
            "demo_data_notice": "Counts include clearly labelled demo seed records until live pilot data is collected.",
        }
    )


@admin_bp.get("/organisations")
@roles_required(UserRole.ADMIN)
def list_organisations():
    status_filter = request.args.get("status")
    query = Organisation.query
    if status_filter:
        try:
            query = query.filter_by(verification_status=VerificationStatus(status_filter))
        except ValueError:
            return api_error("Invalid verification status filter.", 400)
    orgs = query.order_by(Organisation.created_at.desc()).all()
    return jsonify({"organisations": [o.to_dict(include_private=True) for o in orgs]})


@admin_bp.patch("/organisations/<int:org_id>/verify")
@roles_required(UserRole.ADMIN)
def verify_organisation(org_id: int):
    org = db.session.get(Organisation, org_id)
    if not org:
        return api_error("Organisation not found.", 404)

    data = request.get_json(silent=True) or {}
    status_str = (data.get("verification_status") or "").strip().lower()
    notes = (data.get("notes") or "").strip() or None

    try:
        new_status = VerificationStatus(status_str)
    except ValueError:
        return api_error("Invalid verification_status.", 400)

    previous = org.verification_status.value
    org.verification_status = new_status
    org.verification_notes = notes
    if new_status == VerificationStatus.VERIFIED:
        org.verified_at = datetime.now(timezone.utc)
        org.verified_by_id = g.current_user.id

    log_audit(
        action="organisation.verification_updated",
        entity_type="organisation",
        entity_id=org.id,
        actor_user_id=g.current_user.id,
        details={"from": previous, "to": new_status.value, "notes": notes},
    )
    db.session.commit()
    return jsonify({"organisation": org.to_dict(include_private=True)})


@admin_bp.get("/audit-logs")
@roles_required(UserRole.ADMIN)
def list_audit_logs():
    logs = AuditLog.query.order_by(AuditLog.created_at.desc()).limit(100).all()
    return jsonify({"audit_logs": [l.to_dict() for l in logs]})


@admin_bp.get("/ngos/verified")
def list_verified_ngos():
    """Public-safe directory of verified NGOs (no private contact or street address)."""
    ngos = (
        NGOProfile.query.join(Organisation)
        .filter(Organisation.verification_status == VerificationStatus.VERIFIED)
        .all()
    )
    return jsonify({"ngos": [n.to_dict(include_private=False) for n in ngos]})
