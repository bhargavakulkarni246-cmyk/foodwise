import math
import os
import re
import smtplib
from datetime import datetime
from email.message import EmailMessage

SAGE_NAME = "Sage"
SAGE_TITLE = "Kitchen & Rescue AI"
SAGE_REMINDER_DAYS = 5

# Bangalore & surrounding area coordinates for accurate NGO / Surplus distance matching
BANGALORE_AREAS = {
    "Bangalore (Central / MG Road)": (12.9716, 77.5946),
    "Koramangala": (12.9352, 77.6245),
    "Indiranagar": (12.9784, 77.6408),
    "HSR Layout": (12.9121, 77.6446),
    "Whitefield": (12.9698, 77.7500),
    "Jayanagar": (12.9308, 77.5838),
    "JP Nagar": (12.9063, 77.5857),
    "BTM Layout": (12.9166, 77.6101),
    "Malleswaram": (13.0055, 77.5692),
    "Rajajinagar": (12.9982, 77.5530),
    "Marathahalli": (12.9591, 77.6974),
    "Electronic City": (12.8452, 77.6602),
    "Hebbal": (13.0358, 77.5970),
    "Yelahanka": (13.1007, 77.5963),
    "Banashankari": (12.9255, 77.5468),
    "Bannerghatta Road": (12.8893, 77.5970),
    "Bellandur": (12.9279, 77.6762),
    "Sarjapur Road": (12.9102, 77.6870),
    "Kengeri": (12.9077, 77.4853),
    "Devanahalli": (13.2473, 77.7139),
}

# Expanded Bangalore & surrounding NGOs, Food Banks, and Community Fridges
BANGALORE_NGOS = [
    {
        "name": "Robin Hood Army · Koramangala Chapter",
        "email": "koramangala@rha-bengaluru.org",
        "phone": "+91 80 4123 1101",
        "area": "Koramangala",
        "lat": 12.9352,
        "lng": 77.6245,
        "accepted_types": "Cooked meals, Bakery, Fruits, Packaged food",
        "pickup_hours": "8:00 AM - 10:30 PM",
        "notes": "Volunteer riders collect surplus meals from homes, cafes & restaurants.",
    },
    {
        "name": "Indiranagar Zero-Waste Community Fridge",
        "email": "fridge@indiranagarcare.org",
        "phone": "+91 80 4123 1102",
        "area": "Indiranagar",
        "lat": 12.9784,
        "lng": 77.6408,
        "accepted_types": "Fresh produce, Sealed dairy, Bakery, Dry grains",
        "pickup_hours": "7:00 AM - 9:30 PM",
        "notes": "24/7 refrigerated drop-off point near 100 Feet Road.",
    },
    {
        "name": "Bangalore Food Bank · MG Road Hub",
        "email": "rescue@bangalorefoodbank.org",
        "phone": "+91 80 4123 1103",
        "area": "MG Road",
        "lat": 12.9756,
        "lng": 77.6066,
        "accepted_types": "Bulk groceries, Grains, Vegetables, Mart surplus",
        "pickup_hours": "9:00 AM - 8:00 PM",
        "notes": "Ideal for shopping marts, supermarkets & bulk pantry donations.",
    },
    {
        "name": "HSR Roti Bank & Seva Kitchen",
        "email": "pickup@hsrrotibank.org",
        "phone": "+91 80 4123 1104",
        "area": "HSR Layout",
        "lat": 12.9121,
        "lng": 77.6446,
        "accepted_types": "Cooked meals, Roti/bread, Vegetables, Dairy",
        "pickup_hours": "7:30 AM - 10:00 PM",
        "notes": "Fast evening pickup for restaurant & household surplus.",
    },
    {
        "name": "Whitefield Annadanam & Relief Trust",
        "email": "help@whitefieldrelief.org",
        "phone": "+91 80 4123 1105",
        "area": "Whitefield",
        "lat": 12.9698,
        "lng": 77.7500,
        "accepted_types": "Cooked meals, Fresh fruits, Vegetables, Packaged groceries",
        "pickup_hours": "8:00 AM - 9:30 PM",
        "notes": "Covers ITPL, Brookefield & Kadugodi tech corridors.",
    },
    {
        "name": "No Food Waste · Jayanagar Center",
        "email": "jayanagar@nofoodwaste-blr.org",
        "phone": "+91 80 4123 1106",
        "area": "Jayanagar",
        "lat": 12.9308,
        "lng": 77.5838,
        "accepted_types": "Hot meals, Catering surplus, Fresh produce, Bakery",
        "pickup_hours": "8:00 AM - 11:00 PM",
        "notes": "Rapid food recovery van for South Bangalore.",
    },
    {
        "name": "Feeding Bengaluru · Malleswaram",
        "email": "malleswaram@feedingblr.org",
        "phone": "+91 80 4123 1107",
        "area": "Malleswaram",
        "lat": 13.0055,
        "lng": 77.5692,
        "accepted_types": "Grains, Vegetables, Fruits, Dairy, Bakery",
        "pickup_hours": "8:30 AM - 8:30 PM",
        "notes": "Partners with local markets & bakeries across North-West Bangalore.",
    },
    {
        "name": "Electronic City Food Rescue Collective",
        "email": "ecity@foodrescueblr.org",
        "phone": "+91 80 4123 1108",
        "area": "Electronic City",
        "lat": 12.8452,
        "lng": 77.6602,
        "accepted_types": "Cafeteria surplus, Cooked food, Packaged snacks, Produce",
        "pickup_hours": "9:00 AM - 10:00 PM",
        "notes": "Serves Phase 1, Phase 2 & Hosur Road tech parks.",
    },
    {
        "name": "Marathahalli & Bellandur Share Fridge",
        "email": "share@bellandurfridge.org",
        "phone": "+91 80 4123 1109",
        "area": "Bellandur",
        "lat": 12.9279,
        "lng": 77.6762,
        "accepted_types": "Cooked meals, Bakery, Dairy, Fresh produce",
        "pickup_hours": "7:00 AM - 10:30 PM",
        "notes": "ORR corridor pickup for apartments, cafes & marts.",
    },
    {
        "name": "Yelahanka & Hebbal Annakshetra",
        "email": "north@annakshetrablr.org",
        "phone": "+91 80 4123 1110",
        "area": "Yelahanka",
        "lat": 13.1007,
        "lng": 77.5963,
        "accepted_types": "Grains, Produce, Cooked meals, Dairy",
        "pickup_hours": "8:00 AM - 9:00 PM",
        "notes": "Covers Yelahanka, Jakkur, Sahakarnagar & Hebbal.",
    },
    {
        "name": "JP Nagar & BTM Hope Kitchen",
        "email": "care@hopekitchenblr.org",
        "phone": "+91 80 4123 1111",
        "area": "JP Nagar",
        "lat": 12.9063,
        "lng": 77.5857,
        "accepted_types": "Cooked meals, Fruits, Bakery, Vegetables",
        "pickup_hours": "8:00 AM - 9:30 PM",
        "notes": "Daily community meal drives in JP Nagar & BTM Layout.",
    },
    {
        "name": "Rajajinagar Anna Seva Trust",
        "email": "seva@rajajinagartrust.org",
        "phone": "+91 80 4123 1112",
        "area": "Rajajinagar",
        "lat": 12.9982,
        "lng": 77.5530,
        "accepted_types": "Dry rations, Vegetables, Fruits, Bakery",
        "pickup_hours": "7:30 AM - 8:30 PM",
        "notes": "Supports shelters and elderly homes in West Bangalore.",
    },
    {
        "name": "Banashankari & Kengeri Food Link",
        "email": "west@foodlinkblr.org",
        "phone": "+91 80 4123 1113",
        "area": "Banashankari",
        "lat": 12.9255,
        "lng": 77.5468,
        "accepted_types": "Produce, Grains, Cooked meals, Packaged food",
        "pickup_hours": "8:00 AM - 9:00 PM",
        "notes": "Covers Banashankari, RR Nagar & Kengeri outskirts.",
    },
    {
        "name": "Sarjapur Road Green Rescue Hub",
        "email": "sarjapur@greenrescueblr.org",
        "phone": "+91 80 4123 1114",
        "area": "Sarjapur Road",
        "lat": 12.9102,
        "lng": 77.6870,
        "accepted_types": "Mart surplus, Fresh produce, Bakery, Dairy",
        "pickup_hours": "8:00 AM - 10:00 PM",
        "notes": "Collects from supermarkets, bakeries & gated communities.",
    },
    {
        "name": "Devanahalli Rural Grain & Meal Bank",
        "email": "devanahalli@ruralmealbank.org",
        "phone": "+91 80 4123 1115",
        "area": "Devanahalli",
        "lat": 13.2473,
        "lng": 77.7139,
        "accepted_types": "Bulk grains, Vegetables, Catering surplus, Bakery",
        "pickup_hours": "8:00 AM - 8:00 PM",
        "notes": "Serves North Bangalore outskirts & airport corridor.",
    },
    {
        "name": "Bannerghatta Community Care Kitchen",
        "email": "care@bannerghattakitchen.org",
        "phone": "+91 80 4123 1116",
        "area": "Bannerghatta Road",
        "lat": 12.8893,
        "lng": 77.5970,
        "accepted_types": "Cooked food, Dairy, Fruits, Vegetables",
        "pickup_hours": "8:00 AM - 9:30 PM",
        "notes": "Serves Hulimavu, Arekere & Bannerghatta belt.",
    },
]

# Default use-before guidance and shelf-life advice by category
CATEGORY_USE_BEFORE_DEFAULTS = {
    "Cooked Meals": {
        "default_time": "21:30",
        "safety_note": "Consume or donate within 4-6 hours at room temp, or refrigerate below 4°C and finish within 24 hours.",
    },
    "Vegetables": {
        "default_time": "19:00",
        "safety_note": "Leafy greens wilt fast — use by evening or blanch & freeze before softening.",
    },
    "Fruits": {
        "default_time": "20:00",
        "safety_note": "Keep ripe fruit chilled; cut/soft fruit should be blended, cooked, or frozen before evening.",
    },
    "Dairy": {
        "default_time": "18:00",
        "safety_note": "Store on the middle fridge shelf (<= 4°C), never the door; boil milk or cook paneer before expiry evening.",
    },
    "Bakery": {
        "default_time": "20:00",
        "safety_note": "Best used fresh by evening; freeze extra slices 2 days before expiry (keeps 3+ weeks).",
    },
    "Grains": {
        "default_time": "21:00",
        "safety_note": "Keep dry grains airtight; cooked rice/dal must be cooled quickly and used within 24 hours.",
    },
    "Packaged / Mart": {
        "default_time": "21:00",
        "safety_note": "Unopened sealed packs can be donated right up to their best-before date.",
    },
    "Other": {
        "default_time": "20:00",
        "safety_note": "Keep older items in front (FIFO) and inspect smell/texture before cooking.",
    },
}

# Rich culinary knowledge base for Sage Recipe Engine
RECIPE_CATALOG = [
    {
        "title": "Garlicky Palak Paneer Skillet",
        "prep_mins": 18,
        "meal_type": "dinner",
        "dietary": "veg",
        "ingredients": ["spinach", "palak", "paneer", "tomato", "garlic", "onion", "greens"],
        "pantry": ["oil/ghee", "cumin", "turmeric", "garam masala", "salt"],
        "steps": [
            "Blanch or finely chop spinach; saute garlic, cumin, and chopped tomatoes for 4 mins.",
            "Fold in spinach and cubed paneer, simmer 5 mins with garam masala, and serve hot with chapati or rice.",
        ],
    },
    {
        "title": "Quick Spinach & Tomato Dal Tadka",
        "prep_mins": 20,
        "meal_type": "lunch",
        "dietary": "vegan",
        "ingredients": ["spinach", "palak", "greens", "tomato", "dal", "lentil", "onion", "garlic"],
        "pantry": ["turmeric", "mustard seeds", "cumin", "ghee/oil", "salt"],
        "steps": [
            "Simmer cooked or pressure-cooked dal with chopped tomatoes and turmeric for 5 mins.",
            "Stir in washed chopped spinach until wilted, then top with a quick cumin-garlic tadka.",
        ],
    },
    {
        "title": "Spiced Paneer Bhurji Wrap / Bowl",
        "prep_mins": 15,
        "meal_type": "breakfast",
        "dietary": "veg",
        "ingredients": ["paneer", "tomato", "onion", "capsicum", "pepper", "bread", "chapati", "roti"],
        "pantry": ["turmeric", "chilli powder", "oil", "coriander"],
        "steps": [
            "Saute onions and tomatoes in oil with turmeric and chilli powder until soft.",
            "Crumble in paneer, toss for 3-4 mins, and stuff into toasted bread or chapati.",
        ],
    },
    {
        "title": "Creamy Tomato & Basil / Herb Soup",
        "prep_mins": 18,
        "meal_type": "dinner",
        "dietary": "veg",
        "ingredients": ["tomato", "milk", "cream", "bread", "garlic", "onion", "butter"],
        "pantry": ["black pepper", "salt", "oregano/herbs"],
        "steps": [
            "Simmer chopped tomatoes, garlic, and onion for 10 mins, then blend smooth.",
            "Stir in a splash of milk (for richness), season with pepper, and serve with toasted bread croutons.",
        ],
    },
    {
        "title": "Caramelized Apple & Cinnamon French Toast",
        "prep_mins": 12,
        "meal_type": "breakfast",
        "dietary": "veg",
        "ingredients": ["apple", "bread", "brown bread", "milk", "egg", "butter", "banana"],
        "pantry": ["cinnamon", "sugar/honey", "pinch of salt"],
        "steps": [
            "Whisk milk (with egg or cornflour slurry) and cinnamon; dip bread slices and toast golden on a pan.",
            "Saute sliced apples in the same pan with a touch of honey/sugar for 3 mins and spoon over toast.",
        ],
    },
    {
        "title": "Crispy Bread Upma (South Indian Rescue)",
        "prep_mins": 12,
        "meal_type": "breakfast",
        "dietary": "vegan",
        "ingredients": ["bread", "brown bread", "tomato", "onion", "capsicum", "carrot", "peas"],
        "pantry": ["mustard seeds", "curry leaves", "turmeric", "oil", "lemon"],
        "steps": [
            "Cut bread into cubes and dry-toast in a pan for 2 mins so they stay crisp.",
            "Temper mustard seeds, curry leaves, onion, and chopped tomatoes; toss in bread cubes and finish with lemon juice.",
        ],
    },
    {
        "title": "Warm Apple Oat / Milk Porridge Bowl",
        "prep_mins": 10,
        "meal_type": "breakfast",
        "dietary": "veg",
        "ingredients": ["apple", "milk", "oats", "banana", "curd", "yogurt", "honey"],
        "pantry": ["cinnamon", "cardamom", "nuts/seeds"],
        "steps": [
            "Simmer diced apples with milk and oats (or warm milk) for 6-7 mins until soft and creamy.",
            "Top with sliced banana, cardamom/cinnamon, and toasted nuts.",
        ],
    },
    {
        "title": "Instant Paneer & Veggie Tawa Toastie",
        "prep_mins": 12,
        "meal_type": "snack",
        "dietary": "veg",
        "ingredients": ["bread", "brown bread", "paneer", "tomato", "spinach", "cheese", "onion", "cucumber"],
        "pantry": ["butter/oil", "pepper", "chaat masala/oregano"],
        "steps": [
            "Mix grated paneer with finely chopped tomatoes, spinach, pepper, and a pinch of salt.",
            "Spread between bread slices and grill on a tawa with butter until crisp and golden.",
        ],
    },
    {
        "title": "Banana Oat Pancakes / Smoothie",
        "prep_mins": 10,
        "meal_type": "breakfast",
        "dietary": "veg",
        "ingredients": ["banana", "milk", "curd", "yogurt", "oats", "egg", "apple"],
        "pantry": ["cinnamon", "vanilla/cardamom", "butter/oil"],
        "steps": [
            "Mash ripe bananas and blend with milk and oats (plus egg if using) into a smooth batter.",
            "Pour ladlefuls onto a lightly greased pan for 2 mins per side — or blend cold with ice for a 2-min smoothie!",
        ],
    },
    {
        "title": "Comforting Curd Rice with Tempering",
        "prep_mins": 10,
        "meal_type": "lunch",
        "dietary": "veg",
        "ingredients": ["curd", "yogurt", "milk", "rice", "cucumber", "carrot", "pomegranate", "grapes"],
        "pantry": ["mustard seeds", "curry leaves", "ginger", "salt"],
        "steps": [
            "Mash cooked rice with fresh curd and a splash of milk (prevents souring) plus grated cucumber/carrot.",
            "Pour over a sizzling tempering of mustard seeds, curry leaves, and grated ginger.",
        ],
    },
    {
        "title": "Bangalore Street-Style Veg Masala Sandwich",
        "prep_mins": 14,
        "meal_type": "snack",
        "dietary": "veg",
        "ingredients": ["bread", "brown bread", "potato", "tomato", "cucumber", "onion", "capsicum", "butter"],
        "pantry": ["green chutney/coriander", "chaat masala", "salt"],
        "steps": [
            "Layer sliced boiled potato, tomato, cucumber, and onion with chaat masala between buttered bread.",
            "Grill until crisp and serve hot with chutney or ketchup.",
        ],
    },
    {
        "title": "One-Pot Veg Pulao / Masala Khichdi",
        "prep_mins": 22,
        "meal_type": "dinner",
        "dietary": "vegan",
        "ingredients": ["rice", "tomato", "spinach", "carrot", "peas", "potato", "onion", "beans", "dal"],
        "pantry": ["whole spices/garam masala", "turmeric", "ghee/oil"],
        "steps": [
            "Saute all chopped near-expiry veggies with cumin and garam masala for 3 mins.",
            "Add washed rice (and dal for khichdi) with 2x water; cook covered 12-15 mins until fluffy.",
        ],
    },
    {
        "title": "Fresh Fruit Chaat & Mint Yogurt Dip",
        "prep_mins": 8,
        "meal_type": "snack",
        "dietary": "veg",
        "ingredients": ["apple", "banana", "papaya", "orange", "grapes", "pomegranate", "curd", "yogurt", "lemon"],
        "pantry": ["chaat masala", "roasted cumin", "honey"],
        "steps": [
            "Dice all ripe fruits into bite-sized pieces and toss with lemon juice and chaat masala.",
            "Serve with whipped curd seasoned with cumin or honey.",
        ],
    },
    {
        "title": "Spinach, Egg / Paneer & Tomato Shakshuka",
        "prep_mins": 16,
        "meal_type": "breakfast",
        "dietary": "veg",
        "ingredients": ["tomato", "spinach", "egg", "paneer", "onion", "garlic", "bread"],
        "pantry": ["paprika/chilli", "cumin", "olive oil", "salt"],
        "steps": [
            "Simmer crushed tomatoes, garlic, and cumin into a thick sauce, then stir in spinach.",
            "Nestle in eggs or paneer slices, cover for 4-5 mins, and scoop up with toasted bread.",
        ],
    },
    {
        "title": "Quick Garlic Herb Stir-Fry & Noodles / Rice",
        "prep_mins": 15,
        "meal_type": "dinner",
        "dietary": "vegan",
        "ingredients": ["spinach", "lettuce", "carrot", "capsicum", "broccoli", "cabbage", "mushroom", "tofu", "paneer", "noodles", "rice"],
        "pantry": ["soy sauce", "garlic", "pepper", "sesame/cooking oil"],
        "steps": [
            "Flash-fry garlic and firm veggies on high heat for 4 mins so they stay vibrant and crisp.",
            "Toss in leafy greens, paneer/tofu, and cooked rice or noodles with soy sauce and pepper.",
        ],
    },
    {
        "title": "Homemade Paneer / Ricotta from Expiring Milk",
        "prep_mins": 15,
        "meal_type": "snack",
        "dietary": "veg",
        "ingredients": ["milk", "lemon", "curd", "yogurt"],
        "pantry": ["lemon juice or 1 tbsp curd", "pinch of salt"],
        "steps": [
            "Bring near-expiry milk to a gentle boil, turn heat low, and stir in 1-2 tbsp lemon juice or curd until curds separate.",
            "Strain through a clean cloth for 10 mins — instant fresh paneer ready for curries, wraps, or grilling!",
        ],
    },
    {
        "title": "Crispy Bread Croutons & Garlic Bread",
        "prep_mins": 10,
        "meal_type": "snack",
        "dietary": "veg",
        "ingredients": ["bread", "brown bread", "butter", "garlic", "cheese"],
        "pantry": ["oregano", "chilli flakes", "salt"],
        "steps": [
            "Brush stale or near-expiry bread with melted butter, minced garlic, and oregano.",
            "Pan-toast or bake 6-8 mins until golden crisp; use as soup croutons or snack sticks.",
        ],
    },
    {
        "title": "Quick Tomato Onion Uttapam / Besan Chilla",
        "prep_mins": 15,
        "meal_type": "breakfast",
        "dietary": "vegan",
        "ingredients": ["tomato", "onion", "spinach", "carrot", "coriander", "batter", "dosa", "besan"],
        "pantry": ["besan/dosa batter", "turmeric", "oil", "salt"],
        "steps": [
            "Finely chop tomatoes, onions, and spinach; fold into dosa batter or spiced besan batter.",
            "Cook on a hot tawa for 2-3 mins per side until golden and crisp.",
        ],
    },
]


def haversine_km(lat1, lon1, lat2, lon2):
    """Distance in kilometres between two coordinates."""
    r = 6371
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def resolve_area_coords(area_name, default_lat=12.9716, default_lng=77.5946):
    """Match a Bangalore area string to (lat, lng) coordinates."""
    if not area_name:
        return default_lat, default_lng
    target = area_name.strip().lower()
    for name, coords in BANGALORE_AREAS.items():
        short = name.split("(")[0].strip().lower()
        if target == name.lower() or target == short or short in target or target in name.lower():
            return coords
    return default_lat, default_lng


def format_use_before_time(time_str):
    """Convert HH:MM (24h) into readable 12-hour format like '6:00 PM'."""
    raw = (time_str or "").strip()
    if not raw:
        return "8:00 PM"
    try:
        dt = datetime.strptime(raw[:5], "%H:%M")
        return dt.strftime("%I:%M %p").lstrip("0")
    except ValueError:
        return raw


def get_use_before_guidance(item):
    """Compute exact use-before time, hours remaining, and storage safety guidance."""
    cat = item.get("category") or "Other"
    cat_info = CATEGORY_USE_BEFORE_DEFAULTS.get(cat, CATEGORY_USE_BEFORE_DEFAULTS["Other"])
    use_time = (item.get("use_before_time") or "").strip() or cat_info["default_time"]
    expiry_str = (item.get("expiry_date") or "").strip()

    hours_left = None
    deadline_dt = None
    if expiry_str:
        try:
            hh, mm = (int(x) for x in use_time[:5].split(":"))
            deadline_dt = datetime.fromisoformat(expiry_str).replace(hour=hh, minute=mm, second=0)
            hours_left = round((deadline_dt - datetime.now()).total_seconds() / 3600, 1)
        except (ValueError, TypeError):
            hours_left = None

    readable_time = format_use_before_time(use_time)
    if hours_left is None:
        countdown = "Check expiry date"
    elif hours_left < 0:
        hrs = abs(int(hours_left))
        countdown = f"Past deadline ({hrs // 24}d {hrs % 24}h ago)" if hrs >= 24 else f"Past deadline ({hrs}h ago)"
    elif hours_left < 24:
        hrs = max(1, int(round(hours_left)))
        countdown = f"Use within {hrs}h (by {readable_time})"
    else:
        days_rem = int(hours_left // 24)
        hrs_rem = int(round(hours_left % 24))
        countdown = f"{days_rem}d {hrs_rem}h left (before {readable_time})"

    return {
        "use_before_time": use_time,
        "use_before_display": readable_time,
        "hours_left": hours_left,
        "use_before_countdown": countdown,
        "safety_note": cat_info["safety_note"],
    }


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


def _ask_claude(prompt, max_tokens=500):
    client = _ai_client()
    if client is None:
        return None
    try:
        model = os.environ.get("ANTHROPIC_MODEL", "claude-3-5-haiku-latest")
        resp = client.messages.create(
            model=model,
            max_tokens=max_tokens,
            messages=[{"role": "user", "content": prompt}],
        )
        return resp.content[0].text.strip()
    except Exception:
        return None


def draft_donation_message(item, ngo_name, days_left, area="Bangalore"):
    use_time = format_use_before_time(item.get("use_before_time") or "20:00")
    prompt = (
        f"Write a short, polite pickup request message (under 110 words) from a {area} kitchen/business "
        f"to '{ngo_name}'. Surplus food: {item['quantity']} {item['unit']} of "
        f"{item['name']}, best used before {item['expiry_date']} at {use_time} ({days_left} day(s) left). "
        f"Ask whether a volunteer can collect it before the cutoff. Sign off as 'FoodWise User'. "
        f"Plain text only, no subject line."
    )
    text = _ask_claude(prompt)
    if text:
        return text
    return (
        f"Hello {ngo_name},\n\n"
        f"We have {item['quantity']} {item['unit']} of {item['name']} in {area} "
        f"(use before {item['expiry_date']} · {use_time}). "
        f"Could a volunteer collect it before it expires?\n\n"
        f"Thank you,\nFoodWise User"
    )


def _tokenize_items(detailed_items):
    """Build normalized item tokens and urgency scores from inventory items."""
    tokens = []
    for it in detailed_items or []:
        name = (it.get("name") or "").strip()
        if not name:
            continue
        days = it.get("days_left", 99)
        if days < 0:
            # Skip already-expired items from active cooking recommendations unless everything is expired
            continue
        urgency_weight = 3.0 if days <= 2 else (2.2 if days <= SAGE_REMINDER_DAYS else 1.0)
        tokens.append({
            "name": name,
            "lower": name.lower(),
            "category": it.get("category", "Other"),
            "quantity": it.get("quantity", 1),
            "unit": it.get("unit", "pcs"),
            "days_left": days,
            "expiry_date": it.get("expiry_date", ""),
            "use_before_display": it.get("use_before_display") or format_use_before_time(it.get("use_before_time")),
            "weight": urgency_weight,
        })
    return tokens


def suggest_smart_recipes(detailed_items, limit=3, dietary=None, meal_type=None, focus_ingredients=None):
    """Score curated recipes against actual inventory, prioritizing items expiring soonest."""
    active_tokens = _tokenize_items(detailed_items)
    if not active_tokens:
        return []

    focus_list = [f.lower() for f in (focus_ingredients or []) if f]
    scored = []

    for rec in RECIPE_CATALOG:
        if dietary and rec["dietary"] != dietary and not (dietary == "veg" and rec["dietary"] == "vegan"):
            continue
        if meal_type and rec["meal_type"] != meal_type:
            continue

        matched_items = []
        score = 0.0
        for tok in active_tokens:
            if any(kw in tok["lower"] or tok["lower"] in kw for kw in rec["ingredients"]):
                matched_items.append(tok)
                score += tok["weight"]

        if focus_list:
            for fk in focus_list:
                if any(fk in kw or kw in fk for kw in rec["ingredients"]):
                    score += 2.5

        if not matched_items:
            continue

        # Bonus for recipes that rescue multiple items at once
        score += len(matched_items) * 1.4
        scored.append((score, matched_items, rec))

    scored.sort(key=lambda x: (-x[0], -len(x[1]), x[2]["prep_mins"]))

    results = []
    seen_titles = set()
    for score, matched_items, rec in scored:
        if rec["title"] in seen_titles:
            continue
        seen_titles.add(rec["title"])
        matched_label = ", ".join(
            f"{m['name']} ({m['quantity']:g} {m['unit']}, use by {m['expiry_date']} {m['use_before_display']})"
            for m in matched_items[:4]
        )
        results.append({
            "title": rec["title"],
            "prep_mins": rec["prep_mins"],
            "meal_type": rec["meal_type"],
            "dietary": rec["dietary"],
            "matched_items": matched_items,
            "matched_summary": matched_label,
            "pantry_needed": ", ".join(rec["pantry"]),
            "steps": rec["steps"],
            "score": round(score, 1),
        })
        if len(results) >= limit:
            break

    # Dynamic custom fallback if none of the curated recipes matched unusual item names
    if not results:
        usable = sorted(active_tokens, key=lambda t: t["days_left"])[:4]
        produce = [u for u in usable if u["category"] in ("Vegetables", "Grains", "Dairy")]
        sweet = [u for u in usable if u["category"] in ("Fruits", "Bakery")]
        if produce:
            p_names = ", ".join(u["name"] for u in produce)
            results.append({
                "title": f"Quick Rescue Bowl with {produce[0]['name']}",
                "prep_mins": 15,
                "meal_type": "dinner",
                "dietary": "veg",
                "matched_items": produce,
                "matched_summary": p_names,
                "pantry_needed": "cooking oil, garlic, cumin/pepper, salt",
                "steps": [
                    f"Prep and chop {p_names} into even pieces; saute aromatics (garlic/cumin) in a hot skillet.",
                    "Cook 6-8 mins until tender, season to taste, and serve over hot rice, dal, or toasted bread.",
                ],
                "score": 3.0,
            })
        if sweet:
            s_names = ", ".join(u["name"] for u in sweet)
            results.append({
                "title": f"5-Min Toast / Smoothie Prep ({sweet[0]['name']})",
                "prep_mins": 8,
                "meal_type": "breakfast",
                "dietary": "veg",
                "matched_items": sweet,
                "matched_summary": s_names,
                "pantry_needed": "cinnamon/honey or milk/curd",
                "steps": [
                    f"Slice ripe fruit or toast bakery items ({s_names}) lightly with butter or honey.",
                    "Serve as a warm breakfast toastie or freeze chopped fruit chunks for tomorrow's smoothie.",
                ],
                "score": 2.5,
            })

    return results[:limit]


def format_recipes_text(recipes):
    if not recipes:
        return "Add a few fresh or expiring groceries to your inventory, and I will craft recipes tailored to what you have!"
    blocks = []
    for idx, r in enumerate(recipes, 1):
        steps_txt = "\n".join(f"   {i}. {st}" for i, st in enumerate(r["steps"], 1))
        blocks.append(
            f"{idx}. {r['title']} ({r['prep_mins']} mins · {r['meal_type'].title()})\n"
            f"   Uses: {r['matched_summary']}\n"
            f"   Pantry: {r['pantry_needed']}\n"
            f"{steps_txt}"
        )
    return "\n\n".join(blocks)


def recipe_ideas(item_names, detailed_items=None):
    if detailed_items:
        smart = suggest_smart_recipes(detailed_items, limit=4)
        if smart:
            return format_recipes_text(smart)
    if not item_names:
        return "No items at risk right now."
    pseudo_items = [
        {"name": n, "quantity": 1, "unit": "pcs", "days_left": 2, "expiry_date": "soon", "category": "Other"}
        for n in item_names
    ]
    smart = suggest_smart_recipes(pseudo_items, limit=3)
    return format_recipes_text(smart)


def build_sage_reminder_message(item, days_left_val):
    """Generate a clear, helpful 5-day-window reminder message with exact use-before time."""
    name = item["name"]
    qty = item["quantity"]
    unit = item["unit"]
    exp = item["expiry_date"]
    cat = item.get("category", "Other")
    guidance = get_use_before_guidance(item)
    ub_time = guidance["use_before_display"]

    if days_left_val < 0:
        return (
            "expired",
            f"Cleanup check: {name} ({qty:g} {unit}) passed its use-before time ({exp} · {ub_time}). "
            f"Inspect it and mark Used or Log Waste to keep your tracker accurate.",
        )
    if days_left_val == 0:
        return (
            "urgent_today",
            f"Use before {ub_time} today! Cook or donate {name} ({qty:g} {unit}) before tonight so it doesn't go to waste.",
        )
    if days_left_val <= 2:
        return (
            "urgent_today",
            f"Use before {exp} · {ub_time} ({guidance['use_before_countdown']}). "
            f"{name} ({qty:g} {unit}) — cook tonight or donate to a nearby Bangalore NGO.",
        )

    tip_by_cat = {
        "Vegetables": "Plan a stir-fry, soup, or dal, or blanch & freeze extras.",
        "Fruits": "Great for smoothies, fruit chaat, or freezing chunks before softening.",
        "Dairy": "Use in tea/coffee, curd, or paneer skillet; keep on the middle fridge shelf.",
        "Bakery": "Toast or freeze extra slices — frozen bread keeps fresh for 3+ weeks.",
        "Grains": "Batch-cook for easy weekday lunches.",
    }
    hint = tip_by_cat.get(cat, "Move it to the front of your shelf (FIFO) so you use it first.")
    return (
        "5_day_warning",
        f"5-day heads-up: Use {name} ({qty:g} {unit}) before {exp} · {ub_time}. {hint}",
    )


def _format_ngo_reply(ngos, user_area, query_lower, active_items):
    if not ngos:
        return "No Bangalore NGO partners are loaded yet. Add one on the Donations page!"

    # Check if user asked about a specific Bangalore neighborhood
    filtered = [n for n in ngos if (n.get("area") or "").lower() in query_lower]
    header_area = filtered[0]["area"] if filtered else user_area
    picks = (filtered or ngos)[:5]

    lines = [f"Nearby Bangalore NGO & Community Fridge Partners (from {header_area}):"]
    for idx, n in enumerate(picks, 1):
        lines.append(
            f"{idx}. {n['name']} — {n['distance_km']} km ({n.get('area', 'Bangalore')})\n"
            f"   • Accepts: {n.get('accepted_types') or 'Fresh food & groceries'}\n"
            f"   • Pickup hours: {n.get('pickup_hours') or '8:00 AM - 9:00 PM'}\n"
            f"   • Contact: {n.get('phone') or 'N/A'} | {n.get('email')}"
        )

    urgent = [i for i in (active_items or []) if 0 <= i.get("days_left", 99) <= SAGE_REMINDER_DAYS]
    if urgent:
        top = urgent[0]
        ub = top.get("use_before_display") or format_use_before_time(top.get("use_before_time"))
        lines.append(
            f"\nReady-to-send match: You can donate {top['name']} ({top['quantity']:g} {top['unit']}, "
            f"use before {top['expiry_date']} {ub}) to {picks[0]['name']} from the Donations or At-Risk Rescue page!"
        )
    return "\n".join(lines)


def _format_use_before_reply(items, query_lower):
    if not items:
        return "Your inventory is currently empty. Add items to see exact use-before deadlines and storage tips."

    specific = [i for i in items if i["name"].lower() in query_lower or any(w in i["name"].lower() for w in query_lower.split() if len(w) > 3)]
    targets = specific if specific else sorted(items, key=lambda x: x.get("days_left", 99))[:7]

    lines = ["Use-Before Schedule & Safety Windows:"]
    for it in targets:
        g = get_use_before_guidance(it)
        lines.append(
            f"• {it['name']} ({it['quantity']:g} {it['unit']}) — Use before {it['expiry_date']} at {g['use_before_display']} "
            f"[{g['use_before_countdown']}]\n"
            f"  Tip: {g['safety_note']}"
        )
    return "\n".join(lines)


def _format_surplus_hub_reply(surplus_listings):
    active = [s for s in (surplus_listings or []) if s.get("status") == "Available"]
    if not active:
        return "No active Restaurant or Shopping Mart surplus batches right now. Visit Restaurants & Marts (/surplus-hub) to list unsold food or produce!"
    lines = [f"Live Restaurants & Shopping Marts Surplus ({len(active)} active batch(es)):"]
    for s in active[:5]:
        ub = format_use_before_time(s.get("use_before_time"))
        lines.append(
            f"• [{s['business_type']}] {s['business_name']} ({s['area']}): "
            f"{s['item_name']} — {s['quantity']:g} {s['unit']} | Use before {s['use_before_date']} at {ub}"
        )
    lines.append("\nOpen Restaurants & Marts (/surplus-hub) to claim a batch or match it with the nearest Bangalore NGO.")
    return "\n".join(lines)


def ask_sage_agent(question, detailed_items=None, waste_rows=None, settings=None, ngos=None, surplus_listings=None):
    """Sage AI Kitchen & Rescue Guide: smart recipes, use-before deadlines, Bangalore NGOs, and commercial surplus."""
    items = detailed_items or []
    ngos = ngos or []
    surplus_listings = surplus_listings or []
    user_area = (settings or {}).get("area") or "Bangalore"

    five_day = [i for i in items if i.get("days_left", 99) <= SAGE_REMINDER_DAYS]
    inventory_summary = ", ".join(
        f"{i['name']} ({i['quantity']:g} {i['unit']}, use before {i['expiry_date']} {format_use_before_time(i.get('use_before_time'))}, {i['days_left']}d left)"
        for i in items[:15]
    ) or "empty"
    ngo_summary = ", ".join(
        f"{n['name']} ({n.get('area', 'Bangalore')}, {n.get('distance_km', '?')} km, accepts: {n.get('accepted_types', 'food')})"
        for n in ngos[:6]
    ) or "none"
    top_waste = waste_rows[0]["category"] if waste_rows else "none logged"

    # Optional LLM enhancement if ANTHROPIC_API_KEY is explicitly configured
    prompt = (
        f"You are {SAGE_NAME}, the intelligent AI Kitchen & Rescue Guide inside FoodWise ({user_area}, India). "
        f"Inventory with use-before times: {inventory_summary}.\n"
        f"Nearby Bangalore NGOs: {ngo_summary}.\n"
        f"Active restaurant/mart surplus listings: {len([s for s in surplus_listings if s.get('status') == 'Available'])}.\n"
        f"Top wasted category: {top_waste}.\n"
        f"Give specific, practical, warm advice under 190 words in plain text. Cite actual item names, use-before times, and NGO distances.\n\n"
        f"User question: {question}"
    )
    ai_reply = _ask_claude(prompt, max_tokens=550)
    if ai_reply:
        return ai_reply

    raw_q = (question or "").strip()
    q = raw_q.lower()
    words = re.findall(r"[a-z]+", q)

    # Pure greeting only when user sends a short greeting without asking a specific question
    pure_greetings = {"hi", "hello", "hey", "hii", "yo", "namaste", "sage"}
    if words and len(words) <= 3 and all(w in pure_greetings or w in ("there", "bot", "ai") for w in words):
        return (
            f"Namaste! I'm {SAGE_NAME}, your FoodWise Kitchen & Rescue AI ({user_area}).\n\n"
            f"I'm currently tracking {len(items)} item(s) ({len(five_day)} in the 5-day alert window) and {len(ngos)} Bangalore NGOs.\n\n"
            "Try asking me:\n"
            "• 'What can I cook tonight with my available foods?'\n"
            "• 'Before what time should I use my items?'\n"
            "• 'Which NGOs are near me for donation?'\n"
            "• 'Show active restaurant & shopping mart surplus'"
        )

    # Detect specific meal/dietary filters or item names mentioned in query
    meal_type = None
    for m in ("breakfast", "lunch", "dinner", "snack"):
        if m in q:
            meal_type = m
            break
    dietary = "vegan" if "vegan" in q else ("veg" if "veg" in q or "vegetarian" in q else None)
    focus_ings = [i["name"] for i in items if i["name"].lower() in q]

    is_recipe = any(k in q for k in ("cook", "recipe", "make", "meal", "dinner", "lunch", "breakfast", "snack", "eat", "dish", "hungry", "tonight"))
    is_ngo = any(k in q for k in ("ngo", "donat", "charity", "shelter", "fridge", "pickup", "nearest", "nearby", "share food"))
    is_use_before = any(k in q for k in ("before what time", "what time", "deadline", "cutoff", "use before", "best before", "5 day", "five day", "remind", "expir", "urgent", "soon", "today", "use first", "when should"))
    is_surplus = any(k in q for k in ("restaurant", "mart", "shop", "supermarket", "bakery", "commercial", "surplus hub"))
    is_storage = any(k in q for k in ("store", "storage", "fresh", "freeze", "keep", "last", "spoil"))
    is_inventory = any(k in q for k in ("what do i have", "inventory", "my food", "stock", "fridge", "pantry", "list"))
    is_analytics = any(k in q for k in ("score", "rescue", "analytics", "waste", "goal", "habit", "stats"))
    is_guide = any(k in q for k in ("how to use", "guide", "walkthrough", "help", "features", "who are you"))

    sections = []

    if is_recipe:
        recipes = suggest_smart_recipes(items, limit=3, dietary=dietary, meal_type=meal_type, focus_ingredients=focus_ings)
        if recipes:
            header = "Smart Rescue Recipes from Your Available Food (prioritizing earliest expiry):\n\n"
            sections.append(header + format_recipes_text(recipes))
        elif items:
            expired_names = ", ".join(f"{i['name']} ({abs(i['days_left'])}d overdue)" for i in items[:4])
            pseudo_safe = [{**i, "days_left": 0} for i in items if i.get("category") in ("Bakery", "Grains", "Packaged / Mart")]
            if pseudo_safe:
                alt_recs = suggest_smart_recipes(pseudo_safe, limit=2, dietary=dietary, meal_type=meal_type)
                sections.append(
                    f"Heads up — your current items ({expired_names}) are past their use-before date. "
                    f"Inspect carefully for freshness/mold first; if still safe (dry/bakery goods), here are quick rescue ideas:\n\n"
                    + format_recipes_text(alt_recs)
                )
            else:
                sections.append(
                    f"Your tracked items ({expired_names}) are past their use-before date, so I don't recommend cooking them without inspecting freshness first. "
                    "Add fresh or expiring groceries to your Inventory and I'll build instant zero-waste recipes!"
                )
        else:
            sections.append(
                "Your inventory is currently empty! Add a few groceries (e.g. spinach, tomatoes, paneer, milk, bread, or apples) "
                "and I will craft personalized recipes prioritized by earliest use-before deadline."
            )

    if is_use_before:
        sections.append(_format_use_before_reply(items, q))

    if is_ngo:
        sections.append(_format_ngo_reply(ngos, user_area, q, items))

    if is_surplus:
        sections.append(_format_surplus_hub_reply(surplus_listings))

    if is_storage and not is_use_before:
        sections.append(
            "Smart Storage & Shelf-Life Guide:\n"
            "• Leafy greens (Spinach/Coriander): Wrap in dry paper towel inside an airtight box (extends freshness +3-4 days).\n"
            "• Milk & Paneer: Keep on the middle fridge shelf (<= 4°C), never the door. Boil near-expiry milk or turn into paneer.\n"
            "• Bread & Bakery: Freeze slices 2 days before expiry; toast straight from frozen.\n"
            "• Cooked Food: Refrigerate within 2 hours and use within 24 hours."
        )

    if is_inventory and not is_use_before and not is_recipe:
        if not items:
            sections.append("Your inventory is currently empty. Click 'Quick add food' to start tracking!")
        else:
            lines = [f"Your Kitchen Stock ({len(items)} item(s), sorted by earliest deadline):"]
            for it in items[:10]:
                ub = format_use_before_time(it.get("use_before_time"))
                lines.append(f"• {it['name']}: {it['quantity']:g} {it['unit']} — Use before {it['expiry_date']} · {ub} ({it['urgency_label']})")
            sections.append("\n".join(lines))

    if is_analytics:
        goal = (settings or {}).get("weekly_save_goal", 10)
        sections.append(
            f"Waste-Reduction Coach:\n"
            f"• Weekly rescue goal: {goal} units.\n"
            f"• Top wasted category: {top_waste}.\n"
            f"• Habit tip: Follow FIFO (oldest items at the front), act on 5-day reminders early, and donate surplus to {ngos[0]['name'] if ngos else 'a nearby NGO'}."
        )

    if is_guide and not sections:
        sections.append(
            f"How to use FoodWise with {SAGE_NAME}:\n"
            "1. Optional Login: Start right away as Guest, or sign in / create an account at the bottom-left sidebar.\n"
            "2. Inventory & Use-Before Times: Track every grocery item with exact use-before dates & times.\n"
            "3. Restaurants & Marts Hub: Commercial kitchens & shopping marts can list wasting surplus for fast NGO rescue.\n"
            "4. Nearby Bangalore NGOs: 16+ Bangalore & surrounding partners sorted by distance from your neighborhood."
        )

    # Check if user mentioned a specific inventory item without other keywords
    if not sections and focus_ings:
        matched_objs = [i for i in items if i["name"] in focus_ings]
        sections.append(_format_use_before_reply(matched_objs, q))
        recs = suggest_smart_recipes(items, limit=2, focus_ingredients=focus_ings)
        if recs:
            sections.append("Recommended Recipes:\n\n" + format_recipes_text(recs))

    if sections:
        return "\n\n---\n\n".join(sections)

    # Helpful contextual summary if query didn't match a specific category
    recipes = suggest_smart_recipes(items, limit=1)
    top_recipe_line = f"\n• Quick cook idea: {recipes[0]['title']} ({recipes[0]['prep_mins']} mins)" if recipes else ""
    nearest_ngo_line = f"\n• Nearest NGO ({user_area}): {ngos[0]['name']} ({ngos[0]['distance_km']} km)" if ngos else ""
    return (
        f"I'm {SAGE_NAME} ({user_area}), tracking {len(items)} item(s) ({len(five_day)} expiring within 5 days)."
        f"{top_recipe_line}{nearest_ngo_line}\n\n"
        "Ask me:\n"
        "• 'Give me recipes with my available foods'\n"
        "• 'Before what time should I use my items?'\n"
        "• 'Show nearby Bangalore NGOs'\n"
        "• 'List restaurant & shopping mart surplus'"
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
        top = five_day[0]
        ub = format_use_before_time(top.get("use_before_time"))
        names = ", ".join(i["name"] for i in five_day[:3])
        insights.append({
            "badge": "SAGE 5-DAY REMINDER",
            "title": f"{len(five_day)} item(s) within 5-day expiry window",
            "body": f"Use {top['name']} before {top['expiry_date']} · {ub}. Other items due soon: {names}.",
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
        "badge": "RESTAURANT & MART HUB",
        "title": "Rescue commercial surplus nearby",
        "body": "Restaurants and shopping marts in Bangalore can list unsold food & produce before their use-by cutoff for quick NGO pickup.",
        "action_label": "Open Surplus Hub",
        "action_url": "/surplus-hub",
    })

    insights.append({
        "badge": "COMMUNITY SHARE",
        "title": "16+ Bangalore NGOs ready for pickup",
        "body": "Match surplus food with NGOs & community fridges across Koramangala, Indiranagar, Whitefield, HSR, Jayanagar & more.",
        "action_label": "View Bangalore NGOs",
        "action_url": "/donations",
    })

    return insights
