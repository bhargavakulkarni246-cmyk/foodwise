import base64
import json
import os
import re
import urllib.request
from datetime import date, timedelta

VALID_CATEGORIES = [
    "Vegetables",
    "Fruits",
    "Dairy",
    "Bakery",
    "Grains",
    "Cooked Meals",
    "Packaged / Mart",
    "Other",
]

VALID_UNITS = ["pcs", "kg", "g", "litre", "ml", "bunch", "pack", "portions"]

DEFAULT_SHELF_LIFE_DAYS = {
    "Dairy": 4,
    "Vegetables": 5,
    "Fruits": 6,
    "Bakery": 3,
    "Cooked Meals": 2,
    "Grains": 90,
    "Packaged / Mart": 30,
    "Other": 5,
}


def get_vision_capabilities():
    if os.environ.get("GEMINI_API_KEY"):
        provider = "gemini-vision"
    elif os.environ.get("OPENAI_API_KEY"):
        provider = "openai-vision"
    elif os.environ.get("ANTHROPIC_API_KEY"):
        provider = "anthropic-vision"
    else:
        provider = None
    return {
        "vision_configured": provider is not None,
        "provider": provider,
    }


def _http_json(url, payload, headers, timeout=30):
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _sanitize_items(raw_items):
    cleaned = []
    today = date.today()
    for it in raw_items or []:
        if not isinstance(it, dict):
            continue
        name = str(it.get("name", "")).strip()[:60]
        if not name:
            continue
        cat = str(it.get("category", "Other")).strip()
        if cat not in VALID_CATEGORIES:
            cat = "Other"
        unit = str(it.get("unit", "pcs")).strip().lower()
        if unit not in VALID_UNITS:
            unit = "pcs"
        try:
            qty = max(0.25, round(float(it.get("quantity", 1)), 2))
        except (TypeError, ValueError):
            qty = 1.0
        try:
            days = int(it.get("estimated_expiry_days", DEFAULT_SHELF_LIFE_DAYS.get(cat, 5)))
            days = max(0, min(365, days))
        except (TypeError, ValueError):
            days = DEFAULT_SHELF_LIFE_DAYS.get(cat, 5)
        exp_raw = str(it.get("expiry_date", "")).strip()
        try:
            date.fromisoformat(exp_raw)
            expiry_date = exp_raw
        except ValueError:
            expiry_date = (today + timedelta(days=days)).isoformat()
        notes = str(it.get("notes", "")).strip()[:120]
        cleaned.append(
            {
                "name": name,
                "category": cat,
                "quantity": qty,
                "unit": unit,
                "expiry_date": expiry_date,
                "notes": notes,
            }
        )
    return cleaned[:12]


def analyze_food_image(image_bytes, mime_type="image/jpeg"):
    """Identify food/grocery items in an image using backend-only Vision AI keys."""
    if not image_bytes:
        raise ValueError("Empty image upload.")

    prompt = (
        "Identify all visible food, produce, dairy, bakery, cooked meal, or packaged grocery items in this photo. "
        f"Today is {date.today().isoformat()}. "
        "If an expiry / best-before date is printed on packaging, extract it as expiry_date (YYYY-MM-DD). "
        "Otherwise estimate realistic shelf life in estimated_expiry_days. "
        f"Use ONLY these categories: {', '.join(VALID_CATEGORIES)}. "
        f"Use ONLY these units: {', '.join(VALID_UNITS)}. "
        'Return ONLY valid JSON: {"items":[{"name":"...","category":"...","quantity":1,"unit":"pcs","estimated_expiry_days":5,"expiry_date":"","notes":""}]}'
    )
    b64 = base64.b64encode(image_bytes).decode("ascii")
    raw_text = None
    provider = None

    gemini_key = os.environ.get("GEMINI_API_KEY")
    openai_key = os.environ.get("OPENAI_API_KEY")
    anthropic_key = os.environ.get("ANTHROPIC_API_KEY")

    if gemini_key:
        model = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
        resp = _http_json(
            url,
            {
                "contents": [
                    {
                        "parts": [
                            {"text": prompt},
                            {"inline_data": {"mime_type": mime_type, "data": b64}},
                        ]
                    }
                ],
                "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
            },
            {"Content-Type": "application/json"},
        )
        raw_text = resp["candidates"][0]["content"]["parts"][0]["text"]
        provider = "gemini-vision"
    elif openai_key:
        model = os.environ.get("OPENAI_VISION_MODEL", os.environ.get("OPENAI_MODEL", "gpt-4o-mini"))
        resp = _http_json(
            "https://api.openai.com/v1/chat/completions",
            {
                "model": model,
                "temperature": 0.1,
                "response_format": {"type": "json_object"},
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64}"}},
                        ],
                    }
                ],
            },
            {"Content-Type": "application/json", "Authorization": f"Bearer {openai_key}"},
        )
        raw_text = resp["choices"][0]["message"]["content"]
        provider = "openai-vision"
    elif anthropic_key:
        model = os.environ.get("ANTHROPIC_MODEL", "claude-3-5-haiku-latest")
        resp = _http_json(
            "https://api.anthropic.com/v1/messages",
            {
                "model": model,
                "max_tokens": 600,
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "image",
                                "source": {"type": "base64", "media_type": mime_type, "data": b64},
                            },
                            {"type": "text", "text": prompt},
                        ],
                    }
                ],
            },
            {
                "Content-Type": "application/json",
                "x-api-key": anthropic_key,
                "anthropic-version": "2023-06-01",
            },
        )
        raw_text = resp["content"][0]["text"]
        provider = "anthropic-vision"
    else:
        raise RuntimeError("NO_VISION_PROVIDER")

    m = re.search(r"\{.*\}", raw_text or "", re.DOTALL)
    parsed = json.loads(m.group(0) if m else raw_text)
    items = _sanitize_items(parsed.get("items", []))
    return {"items": items, "provider": provider}
