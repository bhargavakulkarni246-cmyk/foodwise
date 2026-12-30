# FoodWise Multilingual Voice Assistant Setup (EN / HI / KN)

## What Works Immediately (Out of the Box in Expo Go)
- **Floating Microphone Button & Animated Waveform UI** across all main tabs and sub-screens (`components/VoiceAssistant.tsx` + `components/VoiceWaveform.tsx`).
- **Automatic Language Detection**: Detects **English (`en`)**, **Hindi (`hi` — Devanagari + Hinglish)**, and **Kannada (`kn` — Kannada script + Kanglish)** automatically with no manual selector.
- **Natural Same-Language Voice Output (TTS)**: Uses `expo-speech` (`en-IN`, `hi-IN`, `kn-IN`) with automatic best-voice selection.
- **Predefined, Validated Action Engine**: Navigation, search, category/status filtering, adding items, consuming/donating, waste/delete (with confirmation), logout (with confirmation), expiring items check, rescue stats, nearest NGOs, rescue recipes, theme switching, and Sage AI Q&A.
- **Zero Fake Transcription**: Audio clips are recorded in memory with `expo-audio` and never stored on disk. If no STT key is configured on the Flask backend, the app honestly informs you while still allowing full EN/HI/KN testing via text/chips.

## Enable Live Speech-to-Text (Expo Go Compatible)
Set **one** of these environment variables on your **Flask backend** (never in the mobile app) and restart Flask:
- `GROQ_API_KEY=<key>` — Recommended fast free-tier Whisper (`whisper-large-v3-turbo`), auto-detects EN / HI / KN / mixed.
- `OPENAI_API_KEY=<key>` — OpenAI Whisper (`whisper-1`) + optional `gpt-4o-mini` intent routing.
- `GEMINI_API_KEY=<key>` — Google Gemini (`gemini-2.5-flash`) multimodal audio STT + structured intent routing (great for Hinglish & Kanglish).
- `ANTHROPIC_API_KEY=<key>` — Optional Claude intent routing & Sage AI replies (pair with `GROQ_API_KEY` or `OPENAI_API_KEY` for audio transcription).

## Optional: On-Device Streaming Speech Recognition (Custom Dev Build)
`expo-speech-recognition` requires native code and **does not run inside standard Expo Go**. To enable on-device live partial transcripts:
1. Install it in `FoodWise/mobile`:
   ```bash
   npx expo install expo-speech-recognition -- --legacy-peer-deps
   ```
2. Add the plugin to `app.json` under `plugins`:
   ```json
   [
     "expo-speech-recognition",
     {
       "microphonePermission": "Allow FoodWise to use the microphone for voice commands.",
       "speechRecognitionPermission": "Allow FoodWise to recognize speech."
     }
   ]
   ```
3. Build a development client with EAS:
   ```bash
   eas build --profile development --platform android
   eas build --profile development --platform ios
   ```
4. Launch Metro targeting your dev build: `npx expo start --dev-client`.
