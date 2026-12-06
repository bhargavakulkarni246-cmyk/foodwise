# FoodWise

FoodWise is a multi-user smart kitchen inventory, 5-day expiry reminder, waste analytics, and surplus donation web app featuring **Sage** (your AI Kitchen Guide).

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/bhargavakulkarni246-cmyk/foodwise)

## Key Features
- **Multi-User Accounts & Isolation**: Sign up at `/register` or sign in at `/login`. Each user gets an isolated inventory, waste log, donation list, kitchen goals, Sage 5-day reminders, and Sage chat history.
- **High-Tech Overview Dashboard (`/`)**: Live freshness telemetry, one-click `Use / Donate / Waste` with **Undo**, inline quantity steppers, live queue search/category filters, animated Rescue Ring, and 7-day kitchen pulse chart.
- **Sage AI Kitchen Guide (`/assistant` & floating drawer)**: Proactive **5-day expiry reminders** (`agent_reminders`) and interactive meal, storage, and zero-waste coaching (`agent_messages`).
- **Inventory (`/inventory`) & Expiry Tracker (`/expiry`)**: Live search, status chips, sorting, and one-click rescue actions.
- **Waste Analytics (`/analytics`) & Donations (`/donations`)**: Category & reason breakdowns, nearby NGO distance matching, and At-Risk rescue alerts (`/at-risk`).

---

## How to Launch

### Option 1: One-Click Launch (Windows)
1. Double-click `start_foodwise.bat` inside the `FoodWise` folder (or run `start_foodwise.bat` in terminal).
2. Open the **Local URL** (`http://127.0.0.1:5000`) on your computer.
3. Share the **Network URL** printed in the console (`http://<your-lan-ip>:5000`) so **multiple users** on the same Wi-Fi/LAN can open it simultaneously and create their own accounts at `/register`.

### Option 2: Run Manually via Python
1. Install Python 3.10+ and run:
   ```bash
   pip install -r requirements.txt
   python app.py
   ```
2. Open `http://127.0.0.1:5000`.
3. To require login before viewing any page (recommended when hosting publicly for multiple users), set:
   - `REQUIRE_LOGIN=1`
   - `SECRET_KEY=<strong-random-secret>`

### Option 3: One-Click Cloud Deployment (Render Blueprint)
The repo root includes a Render Blueprint in [`render.yaml`](render.yaml) and [`Procfile`](Procfile) (`gunicorn app:app --preload --workers 1 --threads 4 --bind 0.0.0.0:$PORT`).

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/bhargavakulkarni246-cmyk/foodwise)

1. Click **Deploy to Render** above (or connect your fork in Render via **New + → Blueprint**).
2. Render automatically provisions the `foodwise` Python web service with:
   - Health check at `/health`
   - Auto-generated `SECRET_KEY`
   - `REQUIRE_LOGIN=1`, `WEB_CONCURRENCY=1`, `FORCE_HTTPS=1`, and default `USER_LAT` / `USER_LNG`
3. **Database persistence (SQLite)**: On Render's `free` plan, local disk storage is ephemeral. To persist `foodwise.db` across deploys and restarts, upgrade `plan` to `starter` (or higher) and uncomment `FOODWISE_DB_PATH` and the `disk:` block in `render.yaml`.
4. **Optional AI & Email**: In the Render Dashboard (**Environment** tab), add `ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_MODEL`) for Claude-powered Sage replies, and `SMTP_USER` / `SMTP_PASS` for NGO email alerts.
