import csv
import io
from datetime import datetime, timezone
from flask import Blueprint, Response, g, jsonify, request

from app.extensions import db
from app.models.donation import Donation
from app.models.operations import ReviewReport
from app.models.user import UserRole
from app.services.analytics import compute_wastepredict_analytics
from app.services.audit import log_audit
from app.utils.auth import auth_required, roles_required
from app.utils.errors import api_error

analytics_bp = Blueprint("analytics", __name__, url_prefix="/api/v1")


@analytics_bp.get("/analytics/wastepredict")
@roles_required(UserRole.DONOR, UserRole.NGO, UserRole.ADMIN)
def wastepredict():
    return jsonify(compute_wastepredict_analytics())


@analytics_bp.get("/analytics/export")
@roles_required(UserRole.ADMIN)
def export_impact_report():
    fmt = (request.args.get("format") or "csv").strip().lower()
    if fmt not in {"csv", "json"}:
        return api_error("format must be 'csv' or 'json'.", 400)

    donations = Donation.query.order_by(Donation.created_at.desc()).all()

    if fmt == "json":
        rows = [
            {
                "id": d.id,
                "title": d.title,
                "category": d.category.name if d.category else None,
                "quantity_meals": d.quantity_meals,
                "is_vegetarian": d.is_vegetarian,
                "storage_condition": d.storage_condition.value,
                "locality": d.locality,
                "city": d.city,
                "status": d.status.value,
                "is_demo": d.is_demo,
                "prepared_at": d.prepared_at.isoformat() if d.prepared_at else None,
                "pickup_deadline": d.pickup_deadline.isoformat() if d.pickup_deadline else None,
            }
            for d in donations
        ]
        log_audit(
            action="report.exported",
            entity_type="analytics",
            actor_user_id=g.current_user.id,
            details={"format": "json", "rows": len(rows)},
        )
        db.session.commit()
        return jsonify(
            {
                "exported_at": datetime.now(timezone.utc).isoformat(),
                "demo_data_notice": "Rows with is_demo=true are synthetic development records.",
                "records": rows,
            }
        )

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "id",
            "title",
            "category",
            "quantity_meals",
            "is_vegetarian",
            "storage_condition",
            "locality",
            "city",
            "status",
            "is_demo",
            "prepared_at",
            "pickup_deadline",
        ]
    )
    for d in donations:
        writer.writerow(
            [
                d.id,
                d.title,
                d.category.name if d.category else "",
                d.quantity_meals,
                d.is_vegetarian,
                d.storage_condition.value,
                d.locality,
                d.city,
                d.status.value,
                d.is_demo,
                d.prepared_at.isoformat() if d.prepared_at else "",
                d.pickup_deadline.isoformat() if d.pickup_deadline else "",
            ]
        )

    log_audit(
        action="report.exported",
        entity_type="analytics",
        actor_user_id=g.current_user.id,
        details={"format": "csv", "rows": len(donations)},
    )
    db.session.commit()

    return Response(
        buf.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=foodloop-impact-report.csv"},
    )


@analytics_bp.get("/reports")
@auth_required
def list_reports():
    user = g.current_user
    if user.role == UserRole.ADMIN:
        items = ReviewReport.query.order_by(ReviewReport.created_at.desc()).limit(100).all()
    else:
        items = (
            ReviewReport.query.filter_by(reporter_user_id=user.id)
            .order_by(ReviewReport.created_at.desc())
            .limit(50)
            .all()
        )
    return jsonify({"reports": [r.to_dict() for r in items]})


@analytics_bp.post("/reports")
@auth_required
def create_report():
    data = request.get_json(silent=True) or {}
    entry_type = (data.get("entry_type") or "report").strip().lower()
    if entry_type not in {"review", "report", "dispute"}:
        return api_error("entry_type must be review, report, or dispute.", 400)

    subject = (data.get("subject") or "").strip()
    details = (data.get("details") or "").strip()
    if len(subject) < 3 or len(details) < 5:
        return api_error("subject and details are required.", 400)

    rating = data.get("rating")
    if rating is not None:
        rating = max(1, min(5, int(rating)))

    report = ReviewReport(
        reporter_user_id=g.current_user.id,
        donation_id=data.get("donation_id"),
        organisation_id=data.get("organisation_id"),
        entry_type=entry_type,
        rating=rating,
        subject=subject,
        details=details,
        status="open",
    )
    db.session.add(report)
    db.session.flush()

    log_audit(
        action="report.created",
        entity_type="report",
        entity_id=report.id,
        actor_user_id=g.current_user.id,
        details={"entry_type": entry_type},
    )
    db.session.commit()
    return jsonify({"report": report.to_dict()}), 201


@analytics_bp.patch("/reports/<int:report_id>")
@roles_required(UserRole.ADMIN)
def update_report(report_id: int):
    report = db.session.get(ReviewReport, report_id)
    if not report:
        return api_error("Report not found.", 404)

    data = request.get_json(silent=True) or {}
    new_status = (data.get("status") or "").strip().lower()
    if new_status not in {"open", "investigating", "resolved", "dismissed"}:
        return api_error("Invalid report status.", 400)

    report.status = new_status
    if "resolution_notes" in data:
        report.resolution_notes = (data.get("resolution_notes") or "").strip() or None
    if new_status in {"resolved", "dismissed"}:
        report.resolved_at = datetime.now(timezone.utc)

    log_audit(
        action="report.status_updated",
        entity_type="report",
        entity_id=report.id,
        actor_user_id=g.current_user.id,
        details={"status": new_status},
    )
    db.session.commit()
    return jsonify({"report": report.to_dict()})
