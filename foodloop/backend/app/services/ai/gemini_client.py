from flask import current_app


def get_gemini_model():
    """
    Lazily initialize the server-side Gemini model if GEMINI_API_KEY is configured
    and the google-generativeai package is installed. Returns None otherwise so
    callers fall back gracefully without failing.
    """
    api_key = current_app.config.get("GEMINI_API_KEY") or ""
    if not api_key.strip():
        return None
    try:
        import google.generativeai as genai  # type: ignore

        genai.configure(api_key=api_key.strip())
        model_name = current_app.config.get("GEMINI_MODEL", "gemini-1.5-flash")
        return genai.GenerativeModel(model_name)
    except Exception:
        return None


def is_gemini_configured() -> bool:
    return bool((current_app.config.get("GEMINI_API_KEY") or "").strip())
