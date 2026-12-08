# Steel Inventory AI — Cloud Deployment Guide

In production, Steel Inventory AI runs as a **single Docker container** where FastAPI serves both the `/api/*` backend and the compiled React frontend (`frontend/dist`), backed by **PostgreSQL** and a persistent uploads volume.

---

## Option 1: 1-Click Deploy on Render (Recommended)

`render.yaml` is already configured with the Docker web service, managed PostgreSQL database, persistent disk (`/app/data/uploads`), health check (`/api/health`), and auto-generated `JWT_SECRET_KEY`.

1. Commit and push your latest code to GitHub (`tushantthakur2003/steel-inventory-ai`).
2. Sign in to [render.com](https://render.com) → **New +** → **Blueprint**.
3. Connect your GitHub repository and select `steel-inventory-ai`.
4. Click **Apply** — Render will provision:
   - `steel-inventory-db` (Managed PostgreSQL)
   - `steel-inventory-ai` (HTTPS Web Service built from `Dockerfile`)
5. Once live, open your `https://steel-inventory-ai.onrender.com` URL.
6. Complete the **Initial Admin Setup** screen to create your primary company administrator account.

---

## Option 2: Deploy on Railway

1. Sign in to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo** → select `steel-inventory-ai`.
2. Click **+ New** → **Database** → **Add PostgreSQL**.
3. Open your web service → **Variables** and set:
   - `APP_ENV` = `production`
   - `ALLOW_DEMO_RESET` = `false`
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `JWT_SECRET_KEY` = *(generate a 48-char secret with `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`) *
   - `UPLOAD_DIR` = `/app/data/uploads`
4. Attach a **Volume** mounted at `/app/data/uploads`.
5. Under **Settings → Networking**, click **Generate Domain** for automatic HTTPS.

---

## Option 3: Self-Host on a VPS or Local Server (Docker Compose)

1. Copy `.env.example` to `.env` and set strong values for `JWT_SECRET_KEY` and `POSTGRES_PASSWORD`.
2. Start the full production stack:
   ```bash
   docker compose up --build -d
   ```
3. Visit `http://localhost:8000` (put behind Nginx / Caddy / Cloudflare Tunnel for HTTPS on a custom domain).

---

## Post-Deployment Production Checklist

- [ ] Open the live URL and create the **Initial Admin** account.
- [ ] Go to **Settings → Team & Role Management** to add `Manager` (can upload Excel & edit stock) and `Viewer` (read & export only) accounts.
- [ ] Verify **Settings → Architecture & Environment** shows `PRODUCTION` and `PostgreSQL`.
- [ ] Upload your real company Excel/CSV stock & historical consumption files.
- [ ] Enable automated daily PostgreSQL backups in your cloud provider dashboard.
