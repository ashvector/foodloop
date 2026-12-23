from flask import request
from app.extensions import db
from app.models.operations import AuditLog


def log_audit(
    action: str,
    entity_type: str,
    entity_id: int | None = None,
    actor_user_id: int | None = None,
    details: dict | None = None,
) -> AuditLog:
    ip = None
    try:
        ip = request.headers.get("X-Forwarded-For", request.remote_addr)
    except RuntimeError:
        ip = None

    entry = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details or {},
        ip_address=ip,
    )
    db.session.add(entry)
    return entry
