from flask import jsonify


def api_error(message: str, status_code: int = 400, details: dict | list | None = None):
    payload: dict = {"error": message, "status": status_code}
    if details is not None:
        payload["details"] = details
    return jsonify(payload), status_code
