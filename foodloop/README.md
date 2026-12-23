# FoodLoop — AI-Powered Food Rescue & Redistribution Platform

**Tagline:** *Every meal deserves a destination.*  
**Pilot region:** Bhubaneswar, Odisha, India

## Completed Phases (1–6)
1. **Foundation & Auth:** Flask + SQLAlchemy 14-model schema, JWT auth & RBAC (`donor`, `ngo`, `volunteer`, `admin`), FSSAI lifecycle state machine, and `[DEMO]` Bhubaneswar seed data.
2. **Creation, Discovery & `SmartMatch`:** 3-step `DonationWizard`, secure image upload validation, discovery filters, and deterministic Haversine + capacity/category/storage NGO matching with explanations.
3. **Coordination & Maps:** Volunteer task claim/pickup/deliver workflow, NGO receipt & distribution confirmation, address privacy gating, `NotificationBell` popover feed, and interactive OpenStreetMap/Leaflet `RescueMap`.
4. **Optional Gemini AI Services:** Server-side `FoodVision`, `VoiceLoop`, and `RescueAgent` adapters with mandatory human review, safety disclaimers, and full offline fallbacks when `GEMINI_API_KEY` is unset.
5. **Analytics, Reports & Exports:** `WastePredict` statistical breakdown with strict data-sufficiency/demo warning (`MIN_LIVE_RECORDS_FOR_FORECAST = 10`), reports/disputes resolution workflow, and Admin CSV/JSON exports.
6. **Hardening & Deployment:** HTTP security headers (`nosniff`, `DENY`, `Referrer-Policy`, `HSTS`), production secret enforcement, `wsgi.py` for Gunicorn, Admin `AuditLogPanel`, and expanded test suite.

## Local Development (Windows PowerShell)

### Terminal 1 — Backend (`http://localhost:5000`)
```powershell
cd backend
pip install Flask==3.0.3 Flask-SQLAlchemy==3.1.1 Flask-Migrate==4.0.7 Flask-CORS==4.0.1 Flask-Limiter==3.8.0 SQLAlchemy==2.0.36 PyJWT==2.9.0 Werkzeug==3.0.4 python-dotenv==1.0.1 marshmallow==3.22.0 pytest==8.3.3
python seed.py
python run.py
```
*(Skip `psycopg2-binary==2.9.9` while using the default local SQLite dev DB on Python 3.13. Create a `.env` file manually with `GEMINI_API_KEY=...` only if you want live Gemini AI responses.)*

### Terminal 2 — Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

### Demo Accounts (Password: `DemoPassword123!`)
- `donor@foodloop.demo` — `[DEMO] Kalinga Spice Kitchen` (Saheed Nagar)
- `ngo@foodloop.demo` — `[DEMO] Bhubaneswar Annadanam Trust` (Kharavel Nagar, verified)
- `ngo2@foodloop.demo` — `[DEMO] Kalinga Seva Foundation` (Patia, verified)
- `volunteer@foodloop.demo` — Demo Rescue Volunteer (Patia)
- `admin@foodloop.demo` — Demo Platform Admin

## Verification Tests
```bash
cd backend
python -m pytest -v
```

## Production Deployment Notes
1. Provision **PostgreSQL 16** and set `DATABASE_URL`, strong random `SECRET_KEY` and `JWT_SECRET_KEY`, `CORS_ORIGINS`, and optional server-side `GEMINI_API_KEY` in environment variables.
2. Run Flask backend with Gunicorn:
   ```bash
   gunicorn -w 4 -b 0.0.0.0:5000 wsgi:app
   ```
3. Build frontend static bundle (`npm run build`) and serve `frontend/dist/` behind HTTPS (Nginx, Vercel, Netlify, or Cloud Run) with `/api` proxied to the Flask backend.
4. For Docker Compose local stack (includes PostgreSQL 16):
   ```bash
   docker compose up --build
   ```

## Food Safety & AI Governance
- **No AI safety certification:** `FoodVision` and `VoiceLoop` only draft listing fields; donors must review and confirm every field and accept the FSSAI responsibility declaration before publishing.
- **Human-in-the-loop coordination:** `RescueAgent` never accepts donations, assigns volunteers, or sends escalations automatically.
- **Privacy by default:** Exact pickup street addresses and private contact details are withheld until an NGO accepts or a volunteer is assigned.
- **Honest analytics:** `WastePredict` refuses to produce forecasts until at least 10 live (non-demo) records exist.
