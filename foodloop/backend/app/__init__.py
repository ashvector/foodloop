import os
from flask import Flask, jsonify
from dotenv import load_dotenv

from app.api import ALL_BLUEPRINTS
from app.config import CONFIG_MAP
from app.extensions import cors, db, limiter, migrate
from app.utils.errors import api_error


def create_app(config_name: str | None = None) -> Flask:
    load_dotenv()
    env = config_name or os.getenv("FLASK_ENV", "development")
    config_cls = CONFIG_MAP.get(env, CONFIG_MAP["development"])

    flask_app = Flask(__name__)
    flask_app.config.from_object(config_cls)

    if env == "production":
        for key in ("SECRET_KEY", "JWT_SECRET_KEY"):
            val = flask_app.config.get(key, "")
            if not val or "change-in-production" in val:
                raise RuntimeError(
                    f"{key} must be set to a strong random secret in production."
                )

    os.makedirs(flask_app.config["UPLOAD_FOLDER"], exist_ok=True)

    db.init_app(flask_app)
    migrate.init_app(flask_app, db)
    cors.init_app(
        flask_app,
        resources={r"/api/*": {"origins": flask_app.config["CORS_ORIGINS"]}},
        supports_credentials=True,
    )
    limiter.init_app(flask_app)

    # Ensure models are imported for SQLAlchemy metadata / Flask-Migrate
    with flask_app.app_context():
        import app.models  # noqa: F401

    for bp in ALL_BLUEPRINTS:
        flask_app.register_blueprint(bp)

    @flask_app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy", "geolocation=(self), microphone=(self)"
        )
        if not flask_app.debug and not flask_app.testing:
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response

    @flask_app.get("/api/v1/health")
    def health():
        return jsonify(
            {
                "status": "ok",
                "service": "FoodLoop API",
                "version": "1.0.0",
                "pilot_region": "Bhubaneswar, Odisha, India",
                "ai_configured": bool(flask_app.config.get("GEMINI_API_KEY")),
            }
        )

    @flask_app.errorhandler(404)
    def handle_404(_err):
        return api_error("Resource not found.", 404)

    @flask_app.errorhandler(405)
    def handle_405(_err):
        return api_error("Method not allowed.", 405)

    @flask_app.errorhandler(413)
    def handle_413(_err):
        return api_error("Uploaded file exceeds the maximum allowed size.", 413)

    @flask_app.errorhandler(429)
    def handle_429(_err):
        return api_error("Too many requests. Please slow down.", 429)

    @flask_app.errorhandler(500)
    def handle_500(_err):
        db.session.rollback()
        return api_error("An unexpected server error occurred.", 500)

    return flask_app
