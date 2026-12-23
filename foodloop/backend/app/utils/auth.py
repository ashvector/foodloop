from datetime import datetime, timedelta, timezone
from functools import wraps
import jwt
from flask import current_app, g, request
from app.extensions import db
from app.models.user import User, UserRole
from app.utils.errors import api_error


def create_token(user: User, token_type: str = "access") -> str:
    now = datetime.now(timezone.utc)
    expires_delta: timedelta = (
        current_app.config["JWT_ACCESS_EXPIRES"]
        if token_type == "access"
        else current_app.config["JWT_REFRESH_EXPIRES"]
    )
    payload = {
        "sub": str(user.id),
        "role": user.role.value,
        "type": token_type,
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
    }
    return jwt.encode(payload, current_app.config["JWT_SECRET_KEY"], algorithm="HS256")


def decode_token(token: str) -> dict:
    return jwt.decode(token, current_app.config["JWT_SECRET_KEY"], algorithms=["HS256"])


def _extract_bearer_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    return auth_header.split(" ", 1)[1].strip()


def auth_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = _extract_bearer_token()
        if not token:
            return api_error("Authentication token required.", 401)
        try:
            payload = decode_token(token)
            if payload.get("type") != "access":
                return api_error("Invalid token type.", 401)
            user_id = int(payload["sub"])
        except jwt.ExpiredSignatureError:
            return api_error("Authentication token has expired.", 401)
        except (jwt.InvalidTokenError, KeyError, ValueError):
            return api_error("Invalid authentication token.", 401)

        user = db.session.get(User, user_id)
        if not user or not user.is_active:
            return api_error("Account is inactive or not found.", 401)

        g.current_user = user
        return fn(*args, **kwargs)

    return wrapper


def roles_required(*allowed_roles: UserRole):
    def decorator(fn):
        @wraps(fn)
        @auth_required
        def wrapper(*args, **kwargs):
            user: User = g.current_user
            if user.role not in allowed_roles:
                return api_error("You do not have permission to perform this action.", 403)
            return fn(*args, **kwargs)

        return wrapper

    return decorator
