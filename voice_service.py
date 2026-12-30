import base64
import json
import os
import re
import urllib.error
import urllib.request
from datetime import date, timedelta

ALLOWED_ACTIONS = {
    "NAVIGATE",
    "SEARCH_INVENTORY",
    "FILTER_INVENTORY",
    "ADD_ITEM",
    "UPDATE_ITEM_QTY",
    "CONSUME_ITEM",
    "DONATE_ITEM",
    "WASTE_ITEM",
    "DELETE_ITEM",
    "GET_EXPIRING",
    "GET_STATS",
    "GET_NGOS",
    "GET_RECIPES",
    "ASK_SAGE",
    "SET_THEME",
    "LOGOUT",
    "HELP",
    "UNKNOWN",
}

ALLOWED_SCREENS = {
    "dashboard",
    "inventory",
    "surplus",
    "ngos",
    "donations",
    "sage",
    "profile",
    "notifications",
    "analytics",
    "at_risk",
    "settings",
    "camera",
}

DESTRUCTIVE_ACTIONS = {"DELETE_ITEM", "WASTE_ITEM", "LOGOUT"}

TTS_LOCALES = {
    "en": "en-IN",
    "hi": "hi-IN",
    "kn": "kn-IN",
}

LANGUAGE_LABELS = {
    "en": "English",
    "hi": "हिन्दी",
    "kn": "ಕನ್ನಡ",
}

HINGLISH_MARKERS = {
    "kholo", "khol", "dikhao", "dikha", "mera", "meri", "mere", "kya", "jodo", "jod",
    "add karo", "hatao", "hata", "mitao", "dalo", "daalo", "doodh", "dudh", "sabzi",
    "sabji", "tamatar", "aaloo", "aloo", "pyaz", "palak", "roti", "chawal", "paneer",
    "batao", "bata", "kitna", "kitne", "kahan", "kaha", "khana", "kharab", "expiry",
    "bacha", "bachao", "madad", "namaste", "kaise", "hai", "hain", "ko", "ke", "mein",
    "aaj", "kal", "karo", "kardo", "banao", "recipe batao", "daan", "band karo",
    "saaf", "khojo", "dhoondo", "dhundo", "nahi", "chahiye", "daal", "kela", "seb",
}

KANGLISH_MARKERS = {
    "tereyi", "tereyiri", "tere", "torisu", "torisi", "nanna", "namma", "yenu", "enu",
    "haaku", "haku", "haaki", "tege", "tegeyiri", "tagi", "haalu", "halu", "tarakari",
    "tarkari", "elli", "helu", "heli", "eshtu", "oota", "bega", "hogi", "sahaya",
    "namaskara", "kottu", "kodu", "maadu", "madu", "madi", "aagide", "ide", "illa",
    "banni", "nodona", "nodu", "nodi", "huduku", "huduki", "beja", "saaku", "kedu",
    "haagalu", "tomato", "akki", "bele", "hannu", "mosaru", "tuppada", "aduge",
    "yaavudu", "yavudu", "ivattu", "naale", "naadiddu", "tappu", "olleya", "mugisu",
}

CATEGORY_KEYWORDS = {
    "Dairy": ["milk", "doodh", "dudh", "दूध", "ಹಾಲು", "haalu", "curd", "dahi", "दही", "ಮೊಸರು", "mosaru", "paneer", "पनीर", "ಪನ್ನೀರ್", "cheese", "butter", "ghee", "yogurt"],
    "Vegetables": ["spinach", "palak", "पालक", "ಪಾಲಕ್", "tomato", "tamatar", "टमाटर", "ಟೊಮೆಟೊ", "potato", "aloo", "आलू", "ಆಲೂ", "onion", "pyaz", "प्याज", "ಈರುಳ್ಳಿ", "vegetable", "vegetables", "sabzi", "sabji", "सब्जी", "ಸಬ್ಜಿ", "ತರಕಾರಿ", "tarakari", "lettuce", "carrot", "beans"],
    "Fruits": ["apple", "apples", "seb", "सेब", "ಸೇಬು", "banana", "kela", "केला", "ಬಾಳೆಹಣ್ಣು", "mango", "aam", "आम", "ಮಾವು", "orange", "fruit", "fruits", "फल", "ಹಣ್ಣು"],
    "Bakery": ["bread", "roti", "रोटी", "ಬ್ರೆಡ್", "bun", "cake", "pastry", "toast", "bakery", "croissant"],
    "Grains": ["rice", "chawal", "चावल", "ಅಕ್ಕಿ", "akki", "wheat", "atta", "dal", "daal", "दाल", "ಬೇಳೆ", "grain", "grains", "oats", "pasta"],
    "Cooked Meals": ["meal", "meals", "curry", "sambhar", "sambar", "biryani", "cooked", "leftover", "khana", "खाना", "ಊಟ", "oota"],
}

COMMON_ITEM_TRANSLATIONS = {
    "दूध": ("Milk", "Dairy", "litre"),
    "ಹಾಲು": ("Milk", "Dairy", "litre"),
    "doodh": ("Milk", "Dairy", "litre"),
    "dudh": ("Milk", "Dairy", "litre"),
    "haalu": ("Milk", "Dairy", "litre"),
    "टमाटर": ("Tomatoes", "Vegetables", "pcs"),
    "ಟೊಮೆಟೊ": ("Tomatoes", "Vegetables", "pcs"),
    "tamatar": ("Tomatoes", "Vegetables", "pcs"),
    "पालक": ("Spinach", "Vegetables", "bunch"),
    "ಪಾಲಕ್": ("Spinach", "Vegetables", "bunch"),
    "palak": ("Spinach", "Vegetables", "bunch"),
    "पनीर": ("Paneer", "Dairy", "g"),
    "ಪನ್ನೀರ್": ("Paneer", "Dairy", "g"),
    "paneer": ("Paneer", "Dairy", "g"),
    "सेब": ("Apples", "Fruits", "pcs"),
    "ಸೇಬು": ("Apples", "Fruits", "pcs"),
    "seb": ("Apples", "Fruits", "pcs"),
    "केला": ("Bananas", "Fruits", "pcs"),
    "ಬಾಳೆಹಣ್ಣು": ("Bananas", "Fruits", "pcs"),
    "kela": ("Bananas", "Fruits", "pcs"),
    "ಬ್ರೆಡ್": ("Bread", "Bakery", "pack"),
    "ब्रेड": ("Bread", "Bakery", "pack"),
    "bread": ("Bread", "Bakery", "pack"),
    "चावल": ("Rice", "Grains", "kg"),
    "ಅಕ್ಕಿ": ("Rice", "Grains", "kg"),
    "chawal": ("Rice", "Grains", "kg"),
    "akki": ("Rice", "Grains", "kg"),
    "दही": ("Curd", "Dairy", "pack"),
    "ಮೊಸರು": ("Curd", "Dairy", "pack"),
    "dahi": ("Curd", "Dairy", "pack"),
    "mosaru": ("Curd", "Dairy", "pack"),
    "ಆಲೂಗಡ್ಡೆ": ("Potatoes", "Vegetables", "kg"),
    "आलू": ("Potatoes", "Vegetables", "kg"),
    "aloo": ("Potatoes", "Vegetables", "kg"),
    "प्याज": ("Onions", "Vegetables", "kg"),
    "ಈರುಳ್ಳಿ": ("Onions", "Vegetables", "kg"),
    "pyaz": ("Onions", "Vegetables", "kg"),
}

UNIT_ALIASES = {
    "kg": "kg", "kilo": "kg", "kilogram": "kg", "किलो": "kg", "ಕೆಜಿ": "kg",
    "g": "g", "gram": "g", "grams": "g", "ग्राम": "g", "ಗ್ರಾಂ": "g",
    "l": "litre", "litre": "litre", "liter": "litre", "litres": "litre", "liters": "litre", "लीटर": "litre", "ಲೀಟರ್": "litre",
    "ml": "ml", "एमएल": "ml",
    "pack": "pack", "packs": "pack", "packet": "pack", "पैकेट": "pack", "ಪ್ಯಾಕೆಟ್": "pack",
    "bunch": "bunch", "bunches": "bunch",
    "pcs": "pcs", "piece": "pcs", "pieces": "pcs", "pc": "pcs",
}


def get_voice_capabilities():
    if os.environ.get("GROQ_API_KEY"):
        stt_provider = "groq-whisper"
    elif os.environ.get("OPENAI_API_KEY"):
        stt_provider = "openai-whisper"
    elif os.environ.get("GEMINI_API_KEY"):
        stt_provider = "gemini-audio"
    else:
        stt_provider = None

    if os.environ.get("GEMINI_API_KEY"):
        llm_provider = "gemini"
    elif os.environ.get("OPENAI_API_KEY"):
        llm_provider = "openai"
    elif os.environ.get("ANTHROPIC_API_KEY"):
        llm_provider = "anthropic"
    else:
        llm_provider = None

    return {
        "stt_configured": stt_provider is not None,
        "stt_provider": stt_provider,
        "llm_configured": llm_provider is not None,
        "llm_provider": llm_provider,
        "fallback_intent_engine": "multilingual-rules",
        "supported_languages": ["en", "hi", "kn"],
        "auto_detect": True,
    }


def detect_language(text):
    """Detect English ('en'), Hindi ('hi'), or Kannada ('kn') including Hinglish/Kanglish."""
    if not text:
        return "en", False

    kn_chars = len(re.findall(r"[\u0C80-\u0CFF]", text))
    hi_chars = len(re.findall(r"[\u0900-\u097F]", text))
    lat_chars = len(re.findall(r"[A-Za-z]", text))

    if kn_chars > 0 and kn_chars >= hi_chars:
        return "kn", lat_chars > 2
    if hi_chars > 0:
        return "hi", lat_chars > 2

    lower = text.lower()
    tokens = set(re.findall(r"[a-z]+", lower))

    hi_score = sum(1 for m in HINGLISH_MARKERS if (" " in m and m in lower) or (m in tokens))
    kn_score = sum(1 for m in KANGLISH_MARKERS if (" " in m and m in lower) or (m in tokens))

    if kn_score > hi_score and kn_score >= 1:
        return "kn", True
    if hi_score > kn_score and hi_score >= 1:
        return "hi", True

    return "en", False


def _http_json(url, payload, headers, timeout=25):
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _http_multipart_audio(url, audio_bytes, filename, content_type, fields, auth_header, timeout=30):
    boundary = "----FoodWiseVoiceBoundary7MA4YWxkTrZu0gW"
    body = bytearray()
    for k, v in fields.items():
        body.extend(f"--{boundary}\r\n".encode("utf-8"))
        body.extend(f'Content-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode("utf-8"))

    body.extend(f"--{boundary}\r\n".encode("utf-8"))
    body.extend(
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n".encode("utf-8")
    )
    body.extend(audio_bytes)
    body.extend(f"\r\n--{boundary}--\r\n".encode("utf-8"))

    req = urllib.request.Request(
        url,
        data=bytes(body),
        headers={
            "Authorization": auth_header,
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _normalize_lang(code, text):
    if not code:
        return detect_language(text)[0]
    c = str(code).strip().lower()
    if c.startswith("kn") or "kannada" in c:
        return "kn"
    if c.startswith("hi") or "hindi" in c:
        return "hi"
    if c.startswith("en") or "english" in c:
        return detect_language(text)[0]
    return detect_language(text)[0]


def transcribe_audio_bytes(audio_bytes, filename="speech.m4a", mime_type="audio/m4a"):
    """Transcribe audio with automatic EN/HI/KN language detection via configured backend provider."""
    if not audio_bytes:
        raise ValueError("Empty audio recording.")

    groq_key = os.environ.get("GROQ_API_KEY")
    if groq_key:
        data = _http_multipart_audio(
            "https://api.groq.com/openai/v1/audio/transcriptions",
            audio_bytes,
            filename,
            mime_type,
            {
                "model": os.environ.get("GROQ_WHISPER_MODEL", "whisper-large-v3-turbo"),
                "response_format": "verbose_json",
                "prompt": "FoodWise kitchen assistant. Speech may be in English, Hindi, Kannada, Hinglish, or Kanglish.",
            },
            f"Bearer {groq_key}",
        )
        text = str(data.get("text", "")).strip()
        lang = _normalize_lang(data.get("language"), text)
        _, mixed = detect_language(text)
        return {"text": text, "language": lang, "mixed": mixed, "provider": "groq-whisper"}

    openai_key = os.environ.get("OPENAI_API_KEY")
    if openai_key:
        data = _http_multipart_audio(
            "https://api.openai.com/v1/audio/transcriptions",
            audio_bytes,
            filename,
            mime_type,
            {
                "model": os.environ.get("OPENAI_STT_MODEL", "whisper-1"),
                "response_format": "verbose_json",
                "prompt": "FoodWise kitchen assistant. Speech may be in English, Hindi, Kannada, Hinglish, or Kanglish.",
            },
            f"Bearer {openai_key}",
        )
        text = str(data.get("text", "")).strip()
        lang = _normalize_lang(data.get("language"), text)
        _, mixed = detect_language(text)
        return {"text": text, "language": lang, "mixed": mixed, "provider": "openai-whisper"}

    gemini_key = os.environ.get("GEMINI_API_KEY")
    if gemini_key:
        model = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
        b64 = base64.b64encode(audio_bytes).decode("ascii")
        prompt = (
            "Transcribe this audio accurately. The speaker may speak English, Hindi, Kannada, "
            "Hinglish (Hindi+English), or Kanglish (Kannada+English). Preserve the spoken language/script. "
            'Return ONLY valid JSON: {"text": "...", "language": "en"|"hi"|"kn", "mixed": true|false}.'
        )
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
        resp = _http_json(
            url,
            {
                "contents": [
                    {
                        "parts": [
                            {"text": prompt},
                            {"inline_data": {"mime_type": mime_type or "audio/mp4", "data": b64}},
                        ]
                    }
                ],
                "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
            },
            {"Content-Type": "application/json"},
        )
        raw = resp["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(raw)
        text = str(parsed.get("text", "")).strip()
        lang = _normalize_lang(parsed.get("language"), text)
        return {
            "text": text,
            "language": lang,
            "mixed": bool(parsed.get("mixed", False)),
            "provider": "gemini-audio",
        }

    raise RuntimeError("NO_STT_PROVIDER")


def _loc(lang, en, hi, kn):
    if lang == "hi":
        return hi
    if lang == "kn":
        return kn
    return en


def _extract_quantity_and_unit(text):
    lower = text.lower()
    m = re.search(r"(\d+(?:\.\d+)?)\s*(kg|kilo|kilogram|g|gram|grams|litre|liter|litres|liters|l|ml|pack|packs|packet|bunch|bunches|pcs|piece|pieces|pc|किलो|ग्राम|लीटर|पैकेट|ಕೆಜಿ|ಗ್ರಾಂ|ಲೀಟರ್|ಪ್ಯಾಕೆಟ್)?\b", lower)
    if not m:
        return 1.0, None
    qty = float(m.group(1))
    unit_raw = m.group(2)
    unit = UNIT_ALIASES.get(unit_raw) if unit_raw else None
    return max(0.25, qty), unit


def _extract_category(text):
    lower = text.lower()
    for cat, kws in CATEGORY_KEYWORDS.items():
        for kw in kws:
            if kw in lower:
                return cat
    return None


def _match_existing_item(text, items):
    lower = text.lower()
    best = None
    best_len = 0
    for it in items:
        nm = str(it.get("name", "")).strip()
        if not nm:
            continue
        if nm.lower() in lower and len(nm) > best_len:
            best = it
            best_len = len(nm)
    if best:
        return best
    # Also check multilingual translations (e.g., "दूध" or "ಹಾಲು" matching "Fresh milk")
    for token, (en_name, _, _) in COMMON_ITEM_TRANSLATIONS.items():
        if token in lower:
            en_base = en_name.lower().rstrip("s")
            for it in items:
                if en_base in str(it.get("name", "")).lower():
                    return it
    return None


def _extract_new_item_name(text):
    lower = text.lower()
    for token, (en_name, cat, default_unit) in COMMON_ITEM_TRANSLATIONS.items():
        if token in lower:
            return en_name, cat, default_unit

    cleaned = re.sub(
        r"\b(add|put|insert|save|new|item|to|my|inventory|fridge|kitchen|pantry|please|can|you|jodo|jod|dalo|daalo|karo|haaku|haku|haaki|मेरा|मेरे|मेरी|जोड़ो|डालो|जोड़|ऐड|करो|ನನ್ನ|ಹಾಕು|ಹಾಕಿ|ಸೇರಿಸು|ಸೇರಿಸಿ|ಇಡು)\b",
        " ",
        text,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r"\d+(?:\.\d+)?\s*(kg|kilo|g|gram|grams|litre|liter|l|ml|pack|packs|bunch|pcs|piece|pieces|किलो|ग्राम|लीटर|ಕೆಜಿ|ಗ್ರಾಂ|ಲೀಟರ್)?", " ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"[^\w\s\u0900-\u097F\u0C80-\u0CFF]", " ", cleaned)
    cleaned = " ".join(cleaned.split()).strip()
    if not cleaned:
        return "Grocery Item", "Other", "pcs"
    cat = _extract_category(cleaned) or "Other"
    default_unit = "litre" if cat == "Dairy" and "milk" in cleaned.lower() else "pcs"
    return cleaned[:40].title(), cat, default_unit


def _rule_based_intent(text, lang, items, ngos, recipes, stats, history):
    t = text.strip()
    lower = t.lower()

    def result(action, params, reply, requires_confirmation=False, confirm_label=None):
        return {
            "action": action,
            "params": params,
            "reply": reply,
            "language": lang,
            "tts_locale": TTS_LOCALES.get(lang, "en-IN"),
            "requires_confirmation": requires_confirmation,
            "confirm_label": confirm_label,
            "source": "multilingual-rules",
        }

    # --- Theme ---
    if any(k in lower for k in ["dark mode", "dark theme", "डार्क मोड", "डार्क थीम", "ಡಾರ್ಕ್ ಮೋಡ್"]):
        return result("SET_THEME", {"mode": "dark"}, _loc(lang, "Switching to dark mode.", "डार्क मोड चालू कर रहा हूँ।", "ಡಾರ್ಕ್ ಮೋಡ್‌ಗೆ ಬದಲಾಯಿಸುತ್ತಿದ್ದೇನೆ."))
    if any(k in lower for k in ["light mode", "light theme", "लाइट मोड", "ಲೈಟ್ ಮೋಡ್"]):
        return result("SET_THEME", {"mode": "light"}, _loc(lang, "Switching to light mode.", "लाइट मोड चालू कर रहा हूँ।", "ಲೈಟ್ ಮೋಡ್‌ಗೆ ಬದಲಾಯಿಸುತ್ತಿದ್ದೇನೆ."))

    # --- Logout (sensitive -> requires confirmation) ---
    if any(k in lower for k in ["log out", "logout", "sign out", "लॉग आउट", "साइन आउट", "ಲಾಗ್ ಔಟ್", "ಸೈನ್ ಔಟ್"]):
        return result(
            "LOGOUT",
            {},
            _loc(lang, "Are you sure you want to sign out of FoodWise?", "क्या आप वाकई FoodWise से साइन आउट करना चाहते हैं?", "ನೀವು FoodWise ನಿಂದ ಸೈನ್ ಔಟ್ ಮಾಡಲು ಖಚಿತವಾಗಿ ಬಯಸುತ್ತೀರಾ?"),
            requires_confirmation=True,
            confirm_label=_loc(lang, "Sign Out", "साइन आउट", "ಸೈನ್ ಔಟ್"),
        )

    # --- Navigation commands ---
    nav_targets = [
        ("camera", ["camera", "scan food", "take photo", "photo scan", "कैमरा", "फोटो", "स्कैन", "ಕ್ಯಾಮೆರಾ", "ಕ್ಯಾಮರಾ", "ಫೋಟೋ", "ಸ್ಕ್ಯಾನ್"],
         "Opening the food camera scanner.", "फूड कैमरा स्कैनर खोल रहा हूँ।", "ಫುಡ್ ಕ್ಯಾಮೆರಾ ಸ್ಕ್ಯಾನರ್ ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("dashboard", ["dashboard", "home", "overview", "डैशबोर्ड", "होम", "ओवरव्यू", "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್", "ಡ್ಯಾಶ್ಬೋರ್ಡ್", "ಹೋಮ್", "ಮುಖಪುಟ"],
         "Opening your dashboard.", "आपका डैशबोर्ड खोल रहा हूँ।", "ನಿಮ್ಮ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("notifications", ["notification", "notifications", "alert", "alerts", "reminder", "reminders", "नोटिफिकेशन", "अलर्ट", "रिमाइंडर", "ನೋಟಿಫಿಕೇಶನ್", "ಅಧಿಸೂಚನೆ", "ರಿಮೈಂಡರ್"],
         "Opening notifications and alerts.", "नोटिफिकेशन और अलर्ट खोल रहा हूँ।", "ಅಧಿಸೂಚನೆಗಳನ್ನು ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("analytics", ["analytics", "waste report", "report", "stats page", "एनालिटिक्स", "रिपोर्ट", "ಅನಲಿಟಿಕ್ಸ್", "ವರದಿ", "ವಿಶ್ಲೇಷಣೆ"],
         "Opening waste analytics.", "वेस्ट एनालिटिक्स खोल रहा हूँ।", "ತ್ಯಾಜ್ಯ ವಿಶ್ಲೇಷಣೆ ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("at_risk", ["at risk", "at-risk", "rescue page", "रिस्क", "अति जोखिम", "ಅಪಾಯದಲ್ಲಿ", "ರೆಸ್ಕ್ಯೂ"],
         "Opening at-risk items and rescue recipes.", "अति-जोखिम आइटम और रेसिपी खोल रहा हूँ।", "ಅಪಾಯದಲ್ಲಿರುವ ವಸ್ತುಗಳು ಮತ್ತು ರೆಸಿಪಿಗಳನ್ನು ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("settings", ["setting", "settings", "preference", "preferences", "सेटिंग", "सेटिंग्स", "ಸೆಟ್ಟಿಂಗ್", "ಸೆಟ್ಟಿಂಗ್ಸ್"],
         "Opening settings.", "सेटिंग्स खोल रहा हूँ।", "ಸೆಟ್ಟಿಂಗ್ಸ್ ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("profile", ["profile", "account", "my account", "प्रोफाइल", "प्रोफ़ाइल", "अकाउंट", "ಪ್ರೊಫೈಲ್", "ಖಾತೆ"],
         "Opening your profile.", "आपकी प्रोफाइल खोल रहा हूँ।", "ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("sage", ["sage", "assistant page", "ai guide", "सेज", "ಸೇಜ್"],
         "Opening Sage AI guide.", "सेज एआई गाइड खोल रहा हूँ।", "ಸೇಜ್ ಎಐ ಮಾರ್ಗದರ್ಶಿ ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("ngos", ["ngo page", "ngo list", "food bank", "एनजीओ", "ಎನ್‌ಜಿಒ", "ಎನ್ಜಿಒ"],
         "Opening Bangalore partner NGOs.", "बेंगलुरु पार्टनर एनजीओ खोल रहा हूँ।", "ಬೆಂಗಳೂರು ಎನ್‌ಜಿಒಗಳ ಪಟ್ಟಿಯನ್ನು ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("donations", ["my donations", "donations", "donation", "डोनेशन", "दान पेज", "ದೇಣಿಗೆ", "ಡೊನೇಷನ್"],
         "Opening your donations.", "आपके दान की सूची खोल रहा हूँ।", "ನಿಮ್ಮ ದೇಣಿಗೆಗಳ ಪಟ್ಟಿಯನ್ನು ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("surplus", ["surplus", "restaurant", "mart", "सरप्लस", "रेस्टोरेंट", "ಸರ್ಪ್ಲಸ್", "ರೆಸ್ಟೋರೆಂಟ್"],
         "Opening the surplus hub.", "सरप्लस हब खोल रहा हूँ।", "ಸರ್ಪ್ಲಸ್ ಹಬ್ ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
        ("inventory", ["inventory", "pantry", "fridge", "stock", "इन्वेंटरी", "इन्वेंट्री", "फ्रिज", "स्टॉक", "ಇನ್ವೆಂಟರಿ", "ಫ್ರಿಡ್ಜ್", "ಸ್ಟಾಕ್"],
         "Opening your inventory.", "आपकी इन्वेंट्री खोल रहा हूँ।", "ನಿಮ್ಮ ಇನ್ವೆಂಟರಿ ತೆರೆಯುತ್ತಿದ್ದೇನೆ."),
    ]
    open_words = ["open", "go to", "show", "navigate", "take me", "switch to", "launch", "kholo", "khol", "dikhao", "chalo", "खोलो", "खोल", "दिखाओ", "जाओ", "ತೆರೆಯಿರಿ", "ತೆರೆ", "ತೋರಿಸಿ", "ತೋರಿಸು", "ಹೋಗಿ", "tereyi", "tereyiri", "torisu"]
    has_open_intent = any(w in lower for w in open_words)

    if has_open_intent:
        # Check if user asked specifically to "show expiring items" / "filter" instead of plain screen open
        if any(w in lower for w in ["expiring", "expire", "एक्सपायर", "खराब होने", "ಎಕ್ಸ್‌ಪೈರ್", "ಕೊಳೆಯುವ"]):
            pass
        elif any(w in lower for w in ["recipe", "recipes", "रेसिपी", "ರೆಸಿಪಿ", "ಅಡುಗೆ"]):
            pass
        elif any(w in lower for w in ["ngo", "एनजीओ", "ಎನ್‌ಜಿಒ", "ಎನ್ಜಿಒ"]) and any(w in lower for w in ["nearest", "nearby", "closest", "पास", "नजदीकी", "ಹತ್ತಿರ", "ಸಮೀಪ"]):
            pass
        else:
            for screen, kws, r_en, r_hi, r_kn in nav_targets:
                if any(kw in lower for kw in kws):
                    return result("NAVIGATE", {"screen": screen}, _loc(lang, r_en, r_hi, r_kn))

    # --- Data Queries: Expiring Soon ---
    if any(k in lower for k in ["expir", "expire", "expiring", "go bad", "एक्सपायर", "खराब होने", "जल्दी खत्म", "ಎಕ್ಸ್‌ಪೈರ್", "ಎಕ್ಸ್ಪೈರ್", "ಮುಗಿಯುವ", "ಹಾಳಾಗುವ", "kharab"]):
        days_m = re.search(r"(\d+)\s*(?:day|days|din|दिन|ದಿನ)", lower)
        max_days = int(days_m.group(1)) if days_m else 5
        soon = [i for i in items if 0 <= int(i.get("days_left", 99)) <= max_days]
        expired = [i for i in items if int(i.get("days_left", 99)) < 0]
        if soon:
            names = ", ".join(f"{i['name']} ({i['days_left']}d)" for i in soon[:4])
            return result(
                "GET_EXPIRING",
                {"days": max_days, "count": len(soon), "expired_count": len(expired)},
                _loc(
                    lang,
                    f"You have {len(soon)} item(s) expiring within {max_days} days: {names}.",
                    f"अगले {max_days} दिनों में {len(soon)} आइटम एक्सपायर हो रहे हैं: {names}।",
                    f"ಮುಂದಿನ {max_days} ದಿನಗಳಲ್ಲಿ {len(soon)} ವಸ್ತುಗಳು ಎಕ್ಸ್‌ಪೈರ್ ಆಗಲಿವೆ: {names}.",
                ),
            )
        if expired:
            names = ", ".join(i["name"] for i in expired[:3])
            return result(
                "GET_EXPIRING",
                {"days": max_days, "count": 0, "expired_count": len(expired)},
                _loc(
                    lang,
                    f"No upcoming expiries in {max_days} days, but {len(expired)} item(s) already expired: {names}.",
                    f"{max_days} दिनों में कोई नया आइटम एक्सपायर नहीं है, लेकिन {len(expired)} पहले ही एक्सपायर हो चुके हैं: {names}।",
                    f"{max_days} ದಿನಗಳಲ್ಲಿ ಬೇರೆ ವಸ್ತುಗಳು ಎಕ್ಸ್‌ಪೈರ್ ಆಗುತ್ತಿಲ್ಲ, ಆದರೆ {len(expired)} ಈಗಾಗಲೇ ಮುಗಿದಿವೆ: {names}.",
                ),
            )
        return result(
            "GET_EXPIRING",
            {"days": max_days, "count": 0},
            _loc(
                lang,
                f"Everything looks fresh! No items are expiring in the next {max_days} days.",
                f"सब कुछ ताज़ा है! अगले {max_days} दिनों में कोई आइटम एक्सपायर नहीं हो रहा है।",
                f"ಎಲ್ಲವೂ ತಾಜಾವಾಗಿದೆ! ಮುಂದಿನ {max_days} ದಿನಗಳಲ್ಲಿ ಯಾವುದೇ ವಸ್ತು ಎಕ್ಸ್‌ಪೈರ್ ಆಗುವುದಿಲ್ಲ.",
            ),
        )

    # --- Data Queries: Stats / Rescue Score ---
    if any(k in lower for k in ["rescue score", "my score", "how much saved", "stats", "status", "summary", "बचाया", "स्कोर", "कितना बचा", "kitna bacha", "ಸ್ಕೋರ್", "ಉಳಿತಾಯ", "ಎಷ್ಟು ಉಳಿದೆ"]):
        rate = stats.get("rescue_rate", 100)
        rupees = stats.get("est_rupees_saved", 0)
        total = stats.get("total", 0)
        return result(
            "GET_STATS",
            stats,
            _loc(
                lang,
                f"Your rescue score is {rate}%. You have {total} active items and saved about ₹{rupees}.",
                f"आपका रेस्क्यू स्कोर {rate}% है। आपके पास {total} आइटम हैं और आपने लगभग ₹{rupees} बचाए हैं।",
                f"ನಿಮ್ಮ ರೆಸ್ಕ್ಯೂ ಸ್ಕೋರ್ {rate}%. ನಿಮ್ಮಲ್ಲಿ {total} ವಸ್ತುಗಳಿವೆ ಮತ್ತು ನೀವು ಸುಮಾರು ₹{rupees} ಉಳಿಸಿದ್ದೀರಿ.",
            ),
        )

    # --- Data Queries: Recipes ---
    if any(k in lower for k in ["recipe", "cook", "what can i make", "meal idea", "रेसिपी", "क्या बनाऊं", "पकाऊं", "kya banau", "banao", "ರೆಸಿಪಿ", "ಅಡುಗೆ", "ಏನು ಮಾಡಲಿ", "aduge"]):
        if recipes:
            titles = ", ".join(r.get("title", "") for r in recipes[:3])
            return result(
                "GET_RECIPES",
                {"recipes": [r.get("title") for r in recipes[:3]]},
                _loc(
                    lang,
                    f"Based on your kitchen, try: {titles}. Opening rescue recipes.",
                    f"आपकी रसोई के सामान से आप बना सकते हैं: {titles}। रेसिपी पेज खोल रहा हूँ।",
                    f"ನಿಮ್ಮ ಅಡುಗೆಮನೆಯ ವಸ್ತುಗಳಿಂದ ನೀವು ಮಾಡಬಹುದಾದವು: {titles}. ರೆಸಿಪಿ ಪುಟವನ್ನು ತೆರೆಯುತ್ತಿದ್ದೇನೆ.",
                ),
            )
        return result(
            "GET_RECIPES",
            {"recipes": []},
            _loc(
                lang,
                "Add a few fresh ingredients and I will suggest tailored rescue recipes.",
                "कुछ ताज़ा सामान जोड़ें, फिर मैं आपके लिए रेसिपी सुझाऊँगा।",
                "ಕೆಲವು ತಾಜಾ ವಸ್ತುಗಳನ್ನು ಸೇರಿಸಿ, ನಾನು ನಿಮಗೆ ರೆಸಿಪಿಗಳನ್ನು ಸೂಚಿಸುತ್ತೇನೆ.",
            ),
        )

    # --- Data Queries: Nearest NGOs ---
    if any(k in lower for k in ["ngo", "food bank", "donate where", "एनजीओ", "कहाँ दान", "ಎನ್‌ಜಿಒ", "ಎನ್ಜಿಒ", "ಎಲ್ಲಿ ದಾನ"]):
        if ngos:
            top = ngos[0]
            dist = f"{top.get('distance_km', '')} km" if top.get("distance_km") is not None else ""
            return result(
                "GET_NGOS",
                {"name": top.get("name"), "distance": dist},
                _loc(
                    lang,
                    f"Your nearest NGO is {top.get('name')} ({dist}). Opening the NGO directory.",
                    f"आपका सबसे नजदीकी एनजीओ {top.get('name')} ({dist}) है। एनजीओ सूची खोल रहा हूँ।",
                    f"ನಿಮ್ಮ ಹತ್ತಿರದ ಎನ್‌ಜಿಒ {top.get('name')} ({dist}). ಎನ್‌ಜಿಒ ಪಟ್ಟಿಯನ್ನು ತೆರೆಯುತ್ತಿದ್ದೇನೆ.",
                ),
            )

    # --- Destructive: Delete / Remove item (requires confirmation) ---
    if any(k in lower for k in ["delete", "remove", "hatao", "hata", "mitao", "हटाओ", "हटा", "मिटाओ", "डिलीट", "ತೆಗೆ", "ತೆಗೆಯಿರಿ", "ಅಳಿಸಿ", "ಡಿಲೀಟ್", "tege"]):
        matched = _match_existing_item(t, items)
        if matched:
            return result(
                "DELETE_ITEM",
                {"item_id": matched["id"], "name": matched["name"]},
                _loc(
                    lang,
                    f"Do you want to delete {matched['name']} from your inventory?",
                    f"क्या आप अपनी इन्वेंट्री से {matched['name']} हटाना चाहते हैं?",
                    f"ನಿಮ್ಮ ಇನ್ವೆಂಟರಿಯಿಂದ {matched['name']} ತೆಗೆದುಹಾಕಲು ನೀವು ಬಯಸುತ್ತೀರಾ?",
                ),
                requires_confirmation=True,
                confirm_label=_loc(lang, "Delete", "हटाएँ", "ತೆಗೆದುಹಾಕಿ"),
            )

    # --- Destructive: Mark Waste (requires confirmation) ---
    if any(k in lower for k in ["waste", "spoiled", "throw away", "खराब हो गया", "फेंक", "वेस्ट", "ಹಾಳಾಯಿತು", "ತ್ಯಾಜ್ಯ", "ಬಿಸಾಡು"]):
        matched = _match_existing_item(t, items)
        if matched:
            return result(
                "WASTE_ITEM",
                {"item_id": matched["id"], "name": matched["name"], "reason": "Spoiled"},
                _loc(
                    lang,
                    f"Mark {matched['name']} as wasted?",
                    f"क्या {matched['name']} को वेस्ट के रूप में दर्ज करूँ?",
                    f"{matched['name']} ಅನ್ನು ತ್ಯಾಜ್ಯ ಎಂದು ಗುರುತಿಸಲೇ?",
                ),
                requires_confirmation=True,
                confirm_label=_loc(lang, "Mark Waste", "वेस्ट दर्ज करें", "ತ್ಯಾಜ್ಯ ಗುರುತಿಸಿ"),
            )

    # --- Consume / Use item ---
    if any(k in lower for k in ["consumed", "used", "finished", "mark used", "use up", "इस्तेमाल किया", "खा लिया", "खत्म", "ಬಳಸಿದೆ", "ಖಾಲಿ", "ತಿಂದೆ"]):
        matched = _match_existing_item(t, items)
        if matched:
            return result(
                "CONSUME_ITEM",
                {"item_id": matched["id"], "name": matched["name"]},
                _loc(
                    lang,
                    f"Marking {matched['name']} as used.",
                    f"{matched['name']} को इस्तेमाल किया हुआ चिह्नित कर रहा हूँ।",
                    f"{matched['name']} ಅನ್ನು ಬಳಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸುತ್ತಿದ್ದೇನೆ.",
                ),
            )

    # --- Donate item ---
    if any(k in lower for k in ["donate", "daan", "दान", "ದೇಣಿಗೆ", "ಡೊನೇಟ್"]):
        matched = _match_existing_item(t, items)
        if matched:
            return result(
                "DONATE_ITEM",
                {"item_id": matched["id"], "name": matched["name"]},
                _loc(
                    lang,
                    f"Listing {matched['name']} for donation.",
                    f"{matched['name']} को दान सूची में जोड़ रहा हूँ।",
                    f"{matched['name']} ಅನ್ನು ದೇಣಿಗೆ ಪಟ್ಟಿಗೆ ಸೇರಿಸುತ್ತಿದ್ದೇನೆ.",
                ),
            )

    # --- Search / Filter inventory ---
    if any(k in lower for k in ["search", "find", "filter", "only", "khojo", "dhoondo", "dhundo", "खोजो", "ढूंढो", "फ़िल्टर", "फिल्टर", "ಹುಡುಕು", "ಹುಡುಕಿ", "ಫಿಲ್ಟರ್"]):
        cat = _extract_category(t)
        if cat:
            return result(
                "FILTER_INVENTORY",
                {"category": cat, "status": "All"},
                _loc(
                    lang,
                    f"Filtering inventory by {cat}.",
                    f"इन्वेंट्री को {cat} के अनुसार फ़िल्टर कर रहा हूँ।",
                    f"ಇನ್ವೆಂಟರಿಯನ್ನು {cat} ವರ್ಗದ ಪ್ರಕಾರ ಫಿಲ್ಟರ್ ಮಾಡುತ್ತಿದ್ದೇನೆ.",
                ),
            )
        q = re.sub(
            r"\b(search|find|filter|inventory|for|items?|show|me|my|khojo|dhoondo|dhundo|खोजो|ढूंढो|ಹುಡುಕು|ಹುಡುಕಿ)\b",
            " ",
            t,
            flags=re.IGNORECASE,
        )
        q = " ".join(q.split()).strip()
        if q:
            return result(
                "SEARCH_INVENTORY",
                {"query": q},
                _loc(
                    lang,
                    f"Searching inventory for {q}.",
                    f"इन्वेंट्री में {q} खोज रहा हूँ।",
                    f"ಇನ್ವೆಂಟರಿಯಲ್ಲಿ {q} ಹುಡುಕುತ್ತಿದ್ದೇನೆ.",
                ),
            )

    # --- Add item ---
    if any(k in lower for k in ["add ", "add\t", "put ", "jodo", "jod ", "dalo", "daalo", "जोड़ो", "डालो", "ऐड", "ಸೇರಿಸು", "ಸೇರಿಸಿ", "ಹಾಕು", "ಹಾಕಿ", "haaku", "haku"]):
        qty, unit = _extract_quantity_and_unit(t)
        name, cat, default_unit = _extract_new_item_name(t)
        final_unit = unit or default_unit
        days_m = re.search(r"(\d+)\s*(?:day|days|din|दिन|ದಿನ)", lower)
        expiry_days = int(days_m.group(1)) if days_m else 4
        if "today" in lower or "aaj" in lower or "आज" in lower or "ಇಂದು" in lower:
            expiry_days = 0
        elif "tomorrow" in lower or "kal" in lower or "कल" in lower or "ನಾಳೆ" in lower:
            expiry_days = 1
        exp_iso = (date.today() + timedelta(days=expiry_days)).isoformat()
        return result(
            "ADD_ITEM",
            {
                "name": name,
                "quantity": qty,
                "unit": final_unit,
                "category": cat,
                "expiry_date": exp_iso,
            },
            _loc(
                lang,
                f"Adding {qty:g} {final_unit} of {name} to your inventory.",
                f"आपकी इन्वेंट्री में {qty:g} {final_unit} {name} जोड़ रहा हूँ।",
                f"ನಿಮ್ಮ ಇನ್ವೆಂಟರಿಗೆ {qty:g} {final_unit} {name} ಸೇರಿಸುತ್ತಿದ್ದೇನೆ.",
            ),
        )

    # --- Help ---
    if any(k in lower for k in ["help", "what can you do", "commands", "madad", "मदद", "क्या कर सकते", "ಸಹಾಯ", "ಏನು ಮಾಡಬಹುದು"]):
        return result(
            "HELP",
            {},
            _loc(
                lang,
                "You can say: Open my dashboard, Add 2 litres of milk, What is expiring soon, Show recipes, or Find nearest NGOs.",
                "आप बोल सकते हैं: मेरा डैशबोर्ड खोलो, 2 लीटर दूध जोड़ो, क्या एक्सपायर हो रहा है, रेसिपी बताओ, या नजदीकी एनजीओ दिखाओ।",
                "ನೀವು ಹೇಳಬಹುದು: ನನ್ನ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ, 2 ಲೀಟರ್ ಹಾಲು ಸೇರಿಸಿ, ಏನು ಎಕ್ಸ್‌ಪೈರ್ ಆಗುತ್ತಿದೆ, ರೆಸಿಪಿ ತೋರಿಸಿ, ಅಥವಾ ಹತ್ತಿರದ ಎನ್‌ಜಿಒ ತೋರಿಸಿ.",
            ),
        )

    # --- Fallback: Ask Sage AI with inventory context ---
    return result(
        "ASK_SAGE",
        {"question": t},
        _loc(
            lang,
            "Let me check with Sage.",
            "मैं सेज से जानकारी ले रहा हूँ।",
            "ನಾನು ಸೇಜ್‌ನಿಂದ ಮಾಹಿತಿ ಪಡೆಯುತ್ತಿದ್ದೇನೆ.",
        ),
    )


def _llm_intent(text, lang, items, stats, history, current_screen):
    """Optional AI-powered structured intent recognition using backend-only API keys."""
    item_summary = ", ".join(f"{i['name']} (id:{i['id']}, {i['quantity']}{i['unit']}, {i['days_left']}d)" for i in items[:15])
    system_prompt = (
        "You are FoodWise's multilingual voice intent router. The user speaks English, Hindi, Kannada, Hinglish, or Kanglish. "
        "Detect the user's language ('en', 'hi', or 'kn') and ALWAYS write 'reply' in THAT SAME language "
        "(use natural English for 'en', natural Hindi Devanagari for 'hi', natural Kannada script for 'kn'). "
        "Map the command ONLY to one of these whitelisted actions:\n"
        "- NAVIGATE: params {screen: dashboard|inventory|surplus|ngos|donations|sage|profile|notifications|analytics|at_risk|settings}\n"
        "- SEARCH_INVENTORY: params {query: string}\n"
        "- FILTER_INVENTORY: params {category?: Vegetables|Fruits|Dairy|Bakery|Grains|Cooked Meals|Packaged / Mart|Other, status?: All|Expiring Soon|Expired|Fresh}\n"
        "- ADD_ITEM: params {name: string, quantity: number, unit: pcs|kg|g|litre|ml|bunch|pack|portions, category: string, expiry_date: YYYY-MM-DD}\n"
        "- CONSUME_ITEM: params {item_id: number, name: string}\n"
        "- DONATE_ITEM: params {item_id: number, name: string}\n"
        "- WASTE_ITEM: params {item_id: number, name: string, reason: string} (requires_confirmation=true)\n"
        "- DELETE_ITEM: params {item_id: number, name: string} (requires_confirmation=true)\n"
        "- GET_EXPIRING: params {days: number}\n"
        "- GET_STATS: params {}\n"
        "- GET_NGOS: params {}\n"
        "- GET_RECIPES: params {}\n"
        "- SET_THEME: params {mode: light|dark|system}\n"
        "- LOGOUT: params {} (requires_confirmation=true)\n"
        "- ASK_SAGE: params {question: string}\n"
        "- HELP: params {}\n"
        f"Today: {date.today().isoformat()}. Current screen: {current_screen or 'dashboard'}. "
        f"Stats: rescue_rate={stats.get('rescue_rate')}%, total={stats.get('total')}, saved=₹{stats.get('est_rupees_saved')}. "
        f"Items: [{item_summary}].\n"
        'Return ONLY valid JSON: {"action":"...","params":{...},"language":"en|hi|kn","reply":"...","requires_confirmation":false}.'
    )

    recent = []
    for m in (history or [])[-6:]:
        recent.append(f"{m.get('role', 'user')}: {m.get('content', '')}")
    user_block = ("Conversation:\n" + "\n".join(recent) + "\n\n" if recent else "") + f"User said: {text}"

    raw_json = None
    provider = None

    gemini_key = os.environ.get("GEMINI_API_KEY")
    openai_key = os.environ.get("OPENAI_API_KEY")
    anthropic_key = os.environ.get("ANTHROPIC_API_KEY")

    try:
        if gemini_key:
            model = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
            resp = _http_json(
                url,
                {
                    "system_instruction": {"parts": [{"text": system_prompt}]},
                    "contents": [{"parts": [{"text": user_block}]}],
                    "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
                },
                {"Content-Type": "application/json"},
                timeout=15,
            )
            raw_json = resp["candidates"][0]["content"]["parts"][0]["text"]
            provider = "gemini"
        elif openai_key:
            model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
            resp = _http_json(
                "https://api.openai.com/v1/chat/completions",
                {
                    "model": model,
                    "temperature": 0.1,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_block},
                    ],
                },
                {"Content-Type": "application/json", "Authorization": f"Bearer {openai_key}"},
                timeout=15,
            )
            raw_json = resp["choices"][0]["message"]["content"]
            provider = "openai"
        elif anthropic_key:
            model = os.environ.get("ANTHROPIC_MODEL", "claude-3-5-haiku-latest")
            resp = _http_json(
                "https://api.anthropic.com/v1/messages",
                {
                    "model": model,
                    "max_tokens": 350,
                    "system": system_prompt,
                    "messages": [{"role": "user", "content": user_block}],
                },
                {
                    "Content-Type": "application/json",
                    "x-api-key": anthropic_key,
                    "anthropic-version": "2023-06-01",
                },
                timeout=15,
            )
            raw_json = resp["content"][0]["text"]
            provider = "anthropic"
    except Exception:
        return None

    if not raw_json:
        return None

    try:
        m = re.search(r"\{.*\}", raw_json, re.DOTALL)
        parsed = json.loads(m.group(0) if m else raw_json)
        action = str(parsed.get("action", "UNKNOWN")).upper().strip()
        if action not in ALLOWED_ACTIONS:
            return None
        params = parsed.get("params") if isinstance(parsed.get("params"), dict) else {}
        if action == "NAVIGATE" and params.get("screen") not in ALLOWED_SCREENS:
            params["screen"] = "dashboard"
        detected = _normalize_lang(parsed.get("language"), text)
        return {
            "action": action,
            "params": params,
            "reply": str(parsed.get("reply", "")).strip(),
            "language": detected,
            "tts_locale": TTS_LOCALES.get(detected, "en-IN"),
            "requires_confirmation": action in DESTRUCTIVE_ACTIONS or bool(parsed.get("requires_confirmation", False)),
            "source": provider,
        }
    except Exception:
        return None


def resolve_voice_intent(text, items, ngos, recipes, stats, history=None, current_screen=None, preferred_lang=None):
    """Main entry point: detect language, run AI intent (if configured), else multilingual rules."""
    detected_lang, mixed = detect_language(text)
    lang = preferred_lang if preferred_lang in ("en", "hi", "kn") else detected_lang

    intent = _llm_intent(text, lang, items, stats, history, current_screen)
    if intent is None:
        intent = _rule_based_intent(text, lang, items, ngos, recipes, stats, history)
    else:
        if not intent.get("reply"):
            fallback = _rule_based_intent(text, intent["language"], items, ngos, recipes, stats, history)
            intent["reply"] = fallback["reply"]
        # Ensure destructive actions always ask confirmation
        if intent["action"] in DESTRUCTIVE_ACTIONS:
            intent["requires_confirmation"] = True

    intent["mixed"] = mixed
    intent["language_label"] = LANGUAGE_LABELS.get(intent["language"], "English")
    return intent
