# Deploying FoodWise to Replit (24/7 Cloud Hosting)

These config files make the FoodWise Flask backend, website, voice AI, and camera scanner ready to deploy on **Replit** so your PC never needs to stay on.

## Step 1: Push Your Code to GitHub
Your secrets (`.env`, `mobile/.env`, and `foodwise.db`) are already ignored by `.gitignore`.
Commit and push branch `feat/mobile-app` (or merge it into `main` first):
```bash
cd FoodWise
git add .
git commit -m "Add mobile app APIs, multilingual voice AI, camera scanner, and Replit config"
git push -u origin feat/mobile-app
```

## Step 2: Import into Replit
1. Go to https://replit.com and sign in.
2. Click **Create Repl → Import from GitHub**.
3. Select your repository (`bhargavakulkarni246-cmyk/foodwise`) and pick the branch you pushed (`feat/mobile-app` or `main`).
4. Replit automatically detects [`.replit`](.replit), [`replit.nix`](replit.nix), and [`requirements.txt`](requirements.txt).

## Step 3: Add Secrets in Replit (Never Commit Keys)
Open **Tools → Secrets** inside your Repl and add:
- `SECRET_KEY` = any long random secret string
- `GEMINI_API_KEY` = your Gemini API key *(enables English/Hindi/Kannada voice transcription, AI intent routing, and camera food scanning)*
- `REQUIRE_LOGIN` = `0` *(or `1` if you want mandatory login for public users)*
- Optional: `SMTP_USER` / `SMTP_PASS` for NGO pickup emails and password reset codes.

## Step 4: Deploy & Get Your Live URL
1. Click **Deploy** (top-right in Replit) → choose **Autoscale / Reserved VM**.
2. Once live, Replit gives you a permanent public HTTPS URL, e.g.:
   `https://foodwise-<yourname>.replit.app`
3. Verify it works by visiting:
   - Website: `https://foodwise-<yourname>.replit.app/`
   - Health check: `https://foodwise-<yourname>.replit.app/health`
   - Voice status: `https://foodwise-<yourname>.replit.app/api/voice/capabilities`

> **Database note:** SQLite (`foodwise.db`) is created and seeded automatically on first boot. For permanent data persistence across Autoscale cold restarts on Replit, use a **Reserved VM** deployment (or migrate to PostgreSQL / Replit DB).

## Step 5: Connect Mobile App to Your Live Replit Backend (No PC Needed)
Update `FoodWise/mobile/.env` to your Replit URL:
```env
EXPO_PUBLIC_API_URL=https://foodwise-<yourname>.replit.app
```
(Or paste it inside the app under **Profile → Kitchen & App Settings → Backend Server URL**.)

### Sharing the Mobile App When Your PC Is Off
- **For Android testers (recommended — no PC or Metro ever needed)**:
  ```bash
  cd FoodWise/mobile
  npx eas-cli login
  npx eas-cli init
  npx eas-cli build --platform android --profile preview
  ```
  Share the generated **APK download link / QR code** so anyone can install FoodWise directly on their Android phone!
- **For Expo Go sharing without your PC**:
  Run `npx eas-cli update --branch preview --message "Replit backend"` — or note that **Render** ([`render.yaml`](render.yaml)) is also pre-configured if you want an alternative cloud host for the backend.
