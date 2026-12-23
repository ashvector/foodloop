# FoodLoop — Go-Live Deployment Guide

This guide deploys **FoodLoop** publicly with **PostgreSQL 16**, **live Gemini AI**, and **HTTPS** using Render (backend + database) and Vercel (frontend).

## 1. Push the project to GitHub
Create a **private or public** repository on GitHub (e.g., `foodloop`), then inside the extracted `foodloop/` folder run:
```bash
git init
git add .
git commit -m "FoodLoop v1.0 production ready"
git branch -M main
git remote add origin https://github.com/<your-username>/foodloop.git
git push -u origin main
```
*(Double-check that no `.env` or `*.db` files are committed.)*

## 2. Deploy Backend + PostgreSQL on Render
1. Sign in to [Render](https://render.com) → **New** → **Blueprint**.
2. Select your `foodloop` GitHub repo — Render detects `render.yaml` automatically.
3. Fill in the prompted environment values (kept strictly server-side):
   - `GEMINI_API_KEY`: your key from [Google AI Studio](https://aistudio.google.com/) (optional; offline fallback stays active if blank)
   - `ADMIN_EMAIL` & `ADMIN_PASSWORD`: your real admin login (used once by `init_prod.py`; no demo data is seeded)
   - `CORS_ORIGINS`: temporarily enter `https://placeholder.vercel.app` (you'll update this right after step 3)
4. Click **Apply**. Once live, copy your backend URL (e.g., `https://foodloop-api.onrender.com`) and verify:
   `https://foodloop-api.onrender.com/api/v1/health` → should return `"status": "ok"` and `"ai_configured": true`.

## 3. Deploy Frontend on Vercel
1. Sign in to [Vercel](https://vercel.com) → **Add New Project** → import your `foodloop` repo.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://foodloop-api.onrender.com/api/v1` *(use your exact Render URL + `/api/v1`)*
4. Click **Deploy**. Copy your live Vercel URL (e.g., `https://foodloop.vercel.app`).

## 4. Connect CORS (final 30-second step)
1. Back in Render → `foodloop-api` → **Environment**.
2. Set `CORS_ORIGINS` = `https://foodloop.vercel.app` *(no trailing slash)* and save to trigger a quick restart.

## 5. Onboard real Bhubaneswar pilot partners
1. Sign in at `https://foodloop.vercel.app/login` with your `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
2. Ask restaurants/bakeries to register as **Donor** and NGOs as **NGO**.
3. Verify NGO documents and approve them from the **Admin Dashboard → Organisation Verification Queue**.
4. Invite volunteers to register and claim accepted pickups.
