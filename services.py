import os
import math
import smtplib
from email.message import EmailMessage

SAGE_NAME = "Sage"
SAGE_TITLE = "Kitchen AI Guide"
SAGE_REMINDER_DAYS = 5


def haversine_km(lat1, lon1, lat2, lon2):
    """Distance in kilometres between two coordinates."""
    r = 6371
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def send_email(to_addr, subject, body):
    user = os.environ.get("SMTP_USER")
    password = os.environ.get("SMTP_PASS")
    if not user or not password:
        raise RuntimeError("SMTP_USER and SMTP_PASS are not set")
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = user
    msg["To"] = to_addr
    msg.set_content(body)
    with smtplib.SMTP("smtp.gmail.com", 587, timeout=20) as server:
        server.starttls()
        server.login(user, password)
        server.send_message(msg)


def _ai_client():
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return None
    try:
        from anthropic import Anthropic
        return Anthropic()
    except Exception:
        return None


def _ask_claude(prompt, max_tokens=450):
    client = _ai_client()
    if client is None:
        return None
    try:
        model = os.environ.get("ANTHROPIC_MODEL", "claude-haiku-5-5")
        resp = client.messages.create(
            model=model,
            max_tokens=max_tokens,
            messages=[{"role": "user", "content": prompt}],
        )
        return resp.content[0].text.strip()
    except Exception:
        return None


def draft_donation_message(item, ngo_name, days_left):
    prompt = (
        f"Write a short, polite email (under 120 words) from a Bangalore household "
        f"to the NGO '{ngo_name}'. Food: {item['quantity']} {item['unit']} of "
        f"{item['name']}, expiring on {item['expiry_date']} ({days_left} day(s) left). "
        f"Ask whether they can collect it soon. Sign off as 'FoodWise user'. "
        f"Plain text only, no subject line."
    )
    text = _ask_claude(prompt)
    if text:
        return text
    return (
        f"Hello {ngo_name},\n\n"
        f"We have {item['quantity']} {item['unit']} of {item['name']} "
        f"that expires on {item['expiry_date']}. Could you collect it soon?\n\n"
        f"Thank you,\nFoodWise user"
    )


def _fallback_recipes(item_names):
    """Build practical home recipes from the user's actual expiring ingredients."""
    lower = [n.lower() for n in item_names]
    joined = ", ".join(item_names[:4])
    suggestions = []

    if any("spinach" in n or "palak" in n or "greens" in n for n in lower):
        suggestions.append(
            "1. Quick Garlic Spinach Dal / Stir-Fry\n"
            "   - Wash and chop the spinach; saute with garlic, cumin, and tomatoes.\n"
            "   - Fold into cooked dal or serve hot with chapati or rice."
        )
    if any("milk" in n or "paneer" in n or "curd" in n for n in lower):
        suggestions.append(
            "2. Spiced Paneer & Creamy Tomato Skillet\n"
            "   - Simmer chopped tomatoes with ginger, turmeric, and garam masala.\n"
            "   - Add cubed paneer or a splash of fresh milk/cream and simmer 4 minutes."
        )
    if any("tomato" in n or "onion" in n for n in lower):
        suggestions.append(
            "3. Zero-Waste Roasted Tomato Soup / Chutney\n"
            "   - Roast or pan-char tomatoes with garlic, salt, and olive oil for 10 minutes.\n"
            "   - Blend smooth into a quick soup or tangy sandwich spread."
        )

    if len(suggestions) < 2:
        suggestions.append(
            f"Quick Rescue Skillet ({joined})\n"
            f"   - Chop {joined} into bite-sized pieces and toss with olive oil, garlic, and spices.\n"
            "   - Cook 8-10 minutes over medium heat and serve over rice, toast, or noodles."
        )
        suggestions.append(
            f"Zero-Waste Broth / Smoothie Prep\n"
            f"   - Freeze or blend surplus produce ({joined}) before it turns.\n"
            "   - Portion into freezer bags or jars for quick weeknight meals."
        )

    return "\n\n".join(suggestions[:3])


def recipe_ideas(item_names):
    if not item_names:
        return "No items at risk right now."
    names = ", ".join(item_names)
    prompt = (
        f"Suggest 3 simple home recipes that use these ingredients, which are about "
        f"to expire: {names}. For each recipe give the name and 2 short steps. "
        f"Keep the whole answer under 150 words. Plain text only."
    )
    return _ask_claude(prompt, max_tokens=500) or _fallback_recipes(item_names)


def build_sage_reminder_message(item, days_left_val):
    """Generate a clear, helpful 5-day-window reminder message for Sage."""
    name = item["name"]
    qty = item["quantity"]
    unit = item["unit"]
    exp = item["expiry_date"]
    cat = item.get("category", "Other")

    if days_left_val < 0:
        return (
            "expired",
            f"Cleanup check: {name} ({qty:g} {unit}) expired {abs(days_left_val)} day(s) ago ({exp}). "
            f"Inspect it and mark Used or Log Waste to keep your tracker accurate.",
        )
    if days_left_val == 0:
        return (
            "urgent_today",
            f"Expires today! Use or donate {name} ({qty:g} {unit}) right away so it does not go to waste.",
        )
    if days_left_val <= 2:
        return (
            "urgent_today",
            f"Act soon: {name} ({qty:g} {unit}) expires in {days_left_val} day(s) ({exp}). "
            f"Cook it tonight or share surplus with a nearby NGO.",
        )

    tip_by_cat = {
        "Vegetables": "Plan a stir-fry, soup, or dal, or blanch & freeze extras.",
        "Fruits": "Great for smoothies, snacks, or freezing chunks before softening.",
        "Dairy": "Use in tea/coffee, curd, or skillet dishes; store on the middle fridge shelf.",
        "Bakery": "Toast or freeze extra slices — frozen bread keeps fresh for weeks.",
        "Grains": "Batch-cook for easy weekday lunches.",
    }
    hint = tip_by_cat.get(cat, "Move it to the front of your shelf (FIFO) so you use it first.")
    return (
        "5_day_warning",
        f"5-day heads-up: {name} ({qty:g} {unit}) expires in {days_left_val} days ({exp}). {hint}",
    )


def ask_sage_agent(question, detailed_items=None, waste_rows=None, settings=None):
    """Sage AI Kitchen Guide: answers inventory, 5-day expiry, recipe, and FoodWise workflow questions."""
    items = detailed_items or []
    names = [i["name"] for i in items]
    five_day = [i for i in items if i.get("days_left", 99) <= SAGE_REMINDER_DAYS]
    inventory_summary = ", ".join(
        f"{i['name']} ({i['quantity']:g} {i['unit']}, {i['days_left']}d left)" for i in items[:15]
    ) or "empty"
    upcoming_summary = ", ".join(
        f"{i['name']} ({i['days_left']}d)" for i in five_day
    ) or "none"
    top_waste = waste_rows[0]["category"] if waste_rows else "none logged"

    prompt = (
        f"You are {SAGE_NAME}, the friendly AI Kitchen Guide inside FoodWise (Bangalore, India). "
        f"You proactively remind users 5 days before food expires and guide them on using the app, "
        f"cooking rescue meals, storing groceries, and donating surplus to local NGOs.\n"
        f"Current inventory: {inventory_summary}.\n"
        f"Expiring within 5 days: {upcoming_summary}.\n"
        f"Top wasted category: {top_waste}.\n"
        f"Answer concisely, warmly, and practically in plain text (under 160 words).\n\n"
        f"User question: {question}"
    )
    ai_reply = _ask_claude(prompt, max_tokens=500)
    if ai_reply:
        return ai_reply

    q = (question or "").lower().strip()

    if any(k in q for k in ("who are you", "hello", "hi ", "hey", "sage", "help", "guide", "how to use", "walkthrough")):
        five_count = len(five_day)
        return (
            f"Hi! I'm {SAGE_NAME}, your FoodWise Kitchen Guide.\n\n"
            f"Here is how I help you cut food waste:\n"
            f"1. 5-Day Expiry Reminders: I watch your stock and alert you 5 days ahead "
            f"({five_count} item(s) currently within your 5-day window).\n"
            f"2. One-Click Rescue: On the Dashboard or Expiry Tracker, click '✓ Use', '♡ Donate', or '↘ Waste' (with Undo!).\n"
            f"3. Meal & Storage Guide: Ask me 'What expires in 5 days?', 'What should I cook tonight?', or 'How do I improve my rescue rate?'"
        )

    if any(k in q for k in ("5 day", "five day", "remind", "expir", "urgent", "soon", "today", "use first")):
        if not five_day:
            return "Good news! You have zero items expiring within the next 5 days. Your kitchen is well ahead of schedule."
        lines = []
        for it in five_day[:6]:
            d = it["days_left"]
            tag = "EXPIRED" if d < 0 else ("TODAY" if d == 0 else f"in {d} day(s)")
            lines.append(f"- {it['name']} ({it['quantity']:g} {it['unit']}) — expires {tag} ({it['expiry_date']})")
        return (
            f"5-Day Expiry Watchlist ({len(five_day)} item(s)):\n"
            + "\n".join(lines)
            + "\n\nTip: Click '✓ Use' when you cook them, or ask me for recipes using these ingredients!"
        )

    if any(k in q for k in ("cook", "recipe", "make", "meal", "dinner", "lunch", "breakfast")):
        target_names = [i["name"] for i in five_day] or names[:5]
        if not target_names:
            return "Add a few groceries to your inventory first, and I will suggest quick zero-waste recipes!"
        prefix = "Recipes prioritizing your 5-day expiry items:\n\n" if five_day else "Quick ideas from your current stock:\n\n"
        return prefix + _fallback_recipes(target_names)

    if any(k in q for k in ("donat", "ngo", "share", "surplus")):
        return (
            "Guide to donating surplus food:\n"
            "1. Click the '♡' button next to any item on your Dashboard or Inventory.\n"
            "2. Pick a nearby Bangalore partner (sorted by distance in km) or add your own community fridge on the Donations page.\n"
            "3. Visit At-Risk Rescue (/at-risk) to generate & send an automated pickup request email."
        )

    if any(k in q for k in ("score", "rescue", "analytics", "waste", "goal", "habit")):
        goal = (settings or {}).get("weekly_save_goal", 10)
        return (
            f"Waste-Reduction Guide:\n"
            f"- Your current weekly rescue goal is {goal} units.\n"
            f"- Most waste pattern detected: {top_waste}.\n"
            f"- Best habit: Follow FIFO (oldest items at front), act on 5-day reminders early, and freeze bread or greens 2 days before expiry."
        )

    if any(k in q for k in ("store", "fresh", "freeze", "keep", "last")):
        return (
            "Smart Storage Guide:\n"
            "- Leafy greens: wrap in a dry paper towel inside an airtight box.\n"
            "- Dairy (milk/paneer): store on the middle fridge shelf, never the door.\n"
            "- Bread & ripe fruit: slice and freeze 2–3 days before expiry for smoothies or toast."
        )

    return (
        f"I'm {SAGE_NAME}, tracking {len(names)} item(s) in your kitchen "
        f"({len(five_day)} within the 5-day expiry window). "
        "Ask me for your 5-day reminders, rescue recipes, storage tips, or how to donate surplus!"
    )


def chat_with_inventory(question, inventory_names, detailed_items=None):
    """Backward-compatible wrapper delegating to Sage."""
    if detailed_items is None:
        detailed_items = [
            {"name": n, "quantity": 1, "unit": "pcs", "days_left": 99, "expiry_date": ""}
            for n in (inventory_names or [])
        ]
    return ask_sage_agent(question, detailed_items=detailed_items)


def generate_smart_insights(items, waste_rows, settings, days_left_fn):
    """Build dynamic, data-driven kitchen insights from live DB records."""
    five_day = [i for i in items if 0 <= days_left_fn(i["expiry_date"]) <= SAGE_REMINDER_DAYS]
    expired = [i for i in items if days_left_fn(i["expiry_date"]) < 0]

    insights = []

    if five_day:
        names = ", ".join(i["name"] for i in five_day[:3])
        insights.append({
            "badge": "SAGE 5-DAY REMINDER",
            "title": f"{len(five_day)} item(s) within 5-day expiry window",
            "body": f"Sage spotted {names} expiring within 5 days. Use them first or check rescue recipes before they spoil.",
            "action_label": "See rescue recipes",
            "action_url": "/at-risk?recipes=1",
        })

    if expired:
        insights.append({
            "badge": "CLEANUP CHECK",
            "title": f"{len(expired)} expired item(s) in tracker",
            "body": f"Inspect {expired[0]['name']} — if it is still safe/compostable, log its outcome so your inventory stays accurate.",
            "action_label": "Open expiry tracker",
            "action_url": "/expiry",
        })

    if waste_rows:
        top_cat = waste_rows[0]["category"]
        top_qty = round(float(waste_rows[0]["total"]), 1)
        insights.append({
            "badge": "PATTERN DETECTED",
            "title": f"Top wasted category: {top_cat}",
            "body": f"{top_qty} units of {top_cat} were logged as waste. Try buying smaller portions or freezing extras mid-week.",
            "action_label": "View waste analytics",
            "action_url": "/analytics",
        })

    insights.append({
        "badge": "DAILY HABIT",
        "title": "Follow First In, First Out (FIFO)",
        "body": "Place older groceries at the front of your fridge shelf and newer purchases at the back so nothing gets forgotten.",
        "action_label": "Manage inventory",
        "action_url": "/inventory",
    })

    insights.append({
        "badge": "COMMUNITY SHARE",
        "title": "Turn surplus into meals",
        "body": "Too much to finish before travelling or the weekend? One-click Donate matches your surplus with nearby NGOs.",
        "action_label": "View donations",
        "action_url": "/donations",
    })

    return insights
