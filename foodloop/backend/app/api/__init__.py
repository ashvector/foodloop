from app.api.admin import admin_bp
from app.api.ai import ai_bp
from app.api.analytics import analytics_bp
from app.api.auth import auth_bp
from app.api.donations import donations_bp
from app.api.matching import matching_bp
from app.api.profiles import profiles_bp
from app.api.volunteers import volunteers_bp

ALL_BLUEPRINTS = [
    auth_bp,
    profiles_bp,
    donations_bp,
    matching_bp,
    volunteers_bp,
    ai_bp,
    analytics_bp,
    admin_bp,
]
