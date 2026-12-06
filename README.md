# FoodWise

FoodWise is a multi-user smart kitchen inventory, 5-day expiry reminder, waste analytics, and surplus donation web app featuring **Sage** (your AI Kitchen Guide).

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

### Option 3: Cloud Deployment (Render / Gunicorn)
The project includes `Procfile` (`gunicorn app:app --workers 2 --threads 4 --bind 0.0.0.0:$PORT`) and `render.yaml`.
- Set `REQUIRE_LOGIN=1` and a strong `SECRET_KEY` in environment variables.
- Configure persistent disk storage and set `FOODWISE_DB_PATH` to the mounted path so `foodwise.db` persists across restarts.
- Optional AI & Email: set `ANTHROPIC_API_KEY` for Claude-powered Sage replies and `SMTP_USER` / `SMTP_PASS` for NGO email alerts.
