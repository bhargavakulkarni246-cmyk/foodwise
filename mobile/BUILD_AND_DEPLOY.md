# FoodWise Mobile (Android & iOS) — Build & Deployment Guide

## 1. Prerequisites
- Node.js 20+ & npm
- Running FoodWise Flask backend (`python app.py` locally or your Render URL)
- Free **Expo** account (`npx eas-cli login`) for EAS cloud builds & Expo Push Notifications
- For Google Play submission: **Google Play Console** developer account
- For TestFlight / App Store submission: **Apple Developer Program** membership (\$99/year)

## 2. Local Development
1. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL` to your Flask backend URL (or change it inside the app under **Profile → Kitchen & App Settings → Backend Server URL**).
2. Install dependencies and start Expo:
   ```bash
   cd FoodWise/mobile
   npm install
   npx expo start
   ```
3. Scan the QR code with **Expo Go** (or press `a` for Android Emulator / `i` for iOS Simulator).

## 3. Configure EAS Project (One-Time)
```bash
npm install -g eas-cli
eas login
cd FoodWise/mobile
eas init
```
`eas init` links your Expo project ID into `app.json` (`extra.eas.projectId`), which also enables remote **Expo Push Notifications** on physical devices.

## 4. Android Builds
- **Testing APK** (installable directly on Android phones):
  ```bash
  eas build --platform android --profile preview
  ```
- **Google Play Store AAB**:
  ```bash
  eas build --platform android --profile production
  eas submit --platform android --profile production
  ```

## 5. iOS Builds (TestFlight & App Store)
- **iOS Simulator build** (no Apple Developer membership required):
  ```bash
  eas build --platform ios --profile preview
  ```
- **TestFlight / App Store IPA** (requires Apple Developer Program account):
  ```bash
  eas build --platform ios --profile production
  eas submit --platform ios --profile production
  ```
