from flask import Blueprint, current_app, g, jsonify, request

from app.models.user import UserRole
from app.services.ai import (
    analyze_food_image,
    build_operational_summary,
    parse_voice_transcript,
)
from app.services.ai.gemini_client import is_gemini_configured
from app.services.audit import log_audit
from app.extensions import db
from app.utils.auth import auth_required, roles_required
from app.utils.errors import api_error
from app.utils.validators import sanitize_filename_ext

ai_bp = Blueprint("ai", __name__, url_prefix="/api/v1/ai")


@ai_bp.get("/status")
@auth_required
def ai_status():
    return jsonify(
        {
            "gemini_configured": is_gemini_configured(),
            "features": ["foodvision", "voiceloop", "rescue_agent"],
            "fallback_active": not is_gemini_configured(),
            "safety_policy": (
                "AI features assist drafting and coordination only. "
                "Human review is mandatory; AI never certifies food as safe."
            ),
        }
    )


@ai_bp.post("/foodvision")
@roles_required(UserRole.DONOR, UserRole.ADMIN)
def foodvision_endpoint():
    if "file" not in request.files:
        return api_error("Please upload an image file for FoodVision analysis.", 400)

    file = request.files["file"]
    if not file.filename:
        return api_error("Empty filename.", 400)

    allowed = current_app.config["ALLOWED_IMAGE_EXTENSIONS"]
    if not sanitize_filename_ext(file.filename, allowed):
        return api_error(f"Unsupported image format. Allowed: {', '.join(sorted(allowed))}.", 400)
    if file.mimetype and not file.mimetype.startswith("image/"):
        return api_error("Only image MIME types are allowed.", 400)

    image_bytes = file.read()
    result = analyze_food_image(image_bytes, file.mimetype or "image/jpeg", file.filename)

    log_audit(
        action="ai.foodvision_used",
        entity_type="ai",
        actor_user_id=g.current_user.id,
        details={"mode": result["mode"]},
    )
    db.session.commit()
    return jsonify(result)


@ai_bp.post("/voiceloop")
@roles_required(UserRole.DONOR, UserRole.ADMIN)
def voiceloop_endpoint():
    data = request.get_json(silent=True) or {}
    transcript = (data.get("transcript") or "").strip()
    if len(transcript) < 5:
        return api_error("Please provide a speech transcript (at least 5 characters).", 400)

    result = parse_voice_transcript(transcript)

    log_audit(
        action="ai.voiceloop_used",
        entity_type="ai",
        actor_user_id=g.current_user.id,
        details={"mode": result["mode"]},
    )
    db.session.commit()
    return jsonify(result)


@ai_bp.get("/rescue-agent/summary")
@roles_required(UserRole.NGO, UserRole.VOLUNTEER, UserRole.ADMIN)
def rescue_agent_summary():
    result = build_operational_summary()
    return jsonify(result)
