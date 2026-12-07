import json
import os
import sqlite3
import uuid
from contextlib import closing
from datetime import date, datetime, timedelta
from pathlib import Path
from flask import (
    Flask,
    render_template,
    request,
    redirect,
    url_for,
    flash,
    jsonify,
    g,
    has_app_context,
    session,
)
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.middleware.proxy_fix import ProxyFix
from services import (
    SAGE_NAME,
    SAGE_TITLE,
    SAGE_REMINDER_DAYS,
    BANGALORE_AREAS,
    BANGALORE_NGOS,
    haversine_km,
    resolve_area_coords,
    get_use_before_guidance,
    format_use_before_time,
    send_email,
    draft_donation_message,
    recipe_ideas,
    suggest_smart_recipes,
    ask_sage_agent,
    build_sage_reminder_message,
    generate_smart_insights,
)

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("FOODWISE_DB_PATH") or (BASE_DIR / "foodwise.db"))

USER_LAT = float(os.environ.get("USER_LAT", "12.9716"))
USER_LNG = float(os.environ.get("USER_LNG", "77.5946"))
REQUIRE_LOGIN = os.environ.get("REQUIRE_LOGIN", "0").strip().lower() in ("1", "true", "yes", "on")

CATEGORY_ICONS = {
    "Vegetables": "🥬",
    "Fruits": "🍎",
    "Dairy": "🥛",
    "Bakery": "🍞",
    "Grains": "🌾",
    "Cooked Meals": "🍛",
    "Packaged / Mart": "🛒",
    "Other": "🧺",
}

app = Flask(__name__)
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_prefix=1)
app.secret_key = os.environ.get("SECRET_KEY", "foodwise-development-key-change-before-production")
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 3600
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
if os.environ.get("RENDER") or os.environ.get("FORCE_HTTPS") == "1":
    app.config["SESSION_COOKIE_SECURE"] = True


def open_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=5.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.execute("PRAGMA temp_store=MEMORY")
    conn.execute("PRAGMA busy_timeout=5000")
    return conn


def get_db():
    if has_app_context():
        db = getattr(g, "_foodwise_db", None)
        if db is None:
            db = open_db()
            g._foodwise_db = db
        return db
    return open_db()


@app.teardown_appcontext
def close_db(exception=None):
    db = getattr(g, "_foodwise_db", None)
    if db is not None:
        if exception is None:
            try:
                db.commit()
            except sqlite3.Error:
                db.rollback()
        else:
            db.rollback()
        db.close()
        g._foodwise_db = None


def _ensure_column(db, table_name, column_name, ddl_suffix):
    cols = {r[1] for r in db.execute(f"PRAGMA table_info({table_name})").fetchall()}
    if column_name not in cols:
        db.execute(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {ddl_suffix}")


def _seed_starter_data(db, user_id):
    today = date.today()
    demo = [
        ("Spinach", "Vegetables", 2, "bunch", today.isoformat(), (today + timedelta(days=1)).isoformat(), "18:30", "Use in dal or palak paneer", user_id),
        ("Fresh milk", "Dairy", 1, "litre", today.isoformat(), (today + timedelta(days=2)).isoformat(), "19:00", "Keep on middle fridge shelf", user_id),
        ("Tomatoes", "Vegetables", 6, "pcs", today.isoformat(), (today + timedelta(days=4)).isoformat(), "20:00", "", user_id),
        ("Apples", "Fruits", 5, "pcs", today.isoformat(), (today + timedelta(days=8)).isoformat(), "20:00", "", user_id),
        ("Brown bread", "Bakery", 1, "pack", today.isoformat(), (today - timedelta(days=1)).isoformat(), "20:00", "Demo expired item — inspect or freeze early", user_id),
        ("Paneer", "Dairy", 200, "g", today.isoformat(), (today + timedelta(days=3)).isoformat(), "21:00", "Great for paneer bhurji or palak paneer", user_id),
    ]
    db.executemany(
        """INSERT INTO items
        (name,category,quantity,unit,purchase_date,expiry_date,use_before_time,notes,user_id)
        VALUES (?,?,?,?,?,?,?,?,?)""",
        demo,
    )
    db.execute(
        """INSERT INTO waste_logs
        (item_name,category,quantity,unit,reason,logged_date,user_id)
        VALUES (?,?,?,?,?,?,?)""",
        ("Lettuce", "Vegetables", 1, "bunch", "Spoiled", today.isoformat(), user_id),
    )
    db.execute(
        """INSERT INTO donations
        (item_name,quantity,unit,recipient,status,donation_date,user_id)
        VALUES (?,?,?,?,?,?,?)""",
        ("Extra bananas", 6, "pcs", "Indiranagar Zero-Waste Community Fridge", "Available", today.isoformat(), user_id),
    )


def _seed_surplus_hub(db):
    today = date.today()
    tomorrow = (today + timedelta(days=1)).isoformat()
    sample_listings = [
        (
            1,
            "Namma Artisanal Bakery",
            "Bakery / Cafe",
            "Indiranagar",
            12.9784,
            77.6408,
            "Fresh Sourdough, Multigrain Loaves & Croissants",
            "Bakery",
            18,
            "packs",
            today.isoformat(),
            "21:30",
            "Veg · Freshly baked today",
            "Pickup from back counter near 100ft Road before closing",
            "+91 80 4512 9011",
            "Indiranagar Zero-Waste Community Fridge",
            "Available",
        ),
        (
            1,
            "FreshBasket Shopping Mart",
            "Shopping Mart",
            "Koramangala",
            12.9352,
            77.6245,
            "Near-Expiry Milk Cartons, Curd Cups & Fresh Paneer",
            "Dairy",
            14,
            "kg",
            tomorrow,
            "18:00",
            "Veg · Cold-chain stored (4°C)",
            "Bring insulated crates; loading bay gate 2",
            "+91 80 4512 9022",
            "Robin Hood Army · Koramangala Chapter",
            "Available",
        ),
        (
            1,
            "Spice Courtyard Kitchen",
            "Restaurant",
            "HSR Layout",
            12.9121,
            77.6446,
            "Surplus Veg Biryani, Dal Tadka & Tandoori Rotis",
            "Cooked Meals",
            35,
            "portions",
            today.isoformat(),
            "22:30",
            "Veg · Hot packed in food-grade trays",
            "Collect after dinner service (9:30 PM - 10:30 PM)",
            "+91 80 4512 9033",
            "HSR Roti Bank & Seva Kitchen",
            "Available",
        ),
        (
            1,
            "GreenValley Supermarket",
            "Supermarket",
            "Whitefield",
            12.9698,
            77.7500,
            "Surplus Spinach, Tomatoes, Bananas & Carrots Crates",
            "Vegetables",
            28,
            "kg",
            tomorrow,
            "19:00",
            "Vegan · Grade-B fresh produce",
            "Ready at produce dispatch desk near ITPL Main Road",
            "+91 80 4512 9044",
            "Whitefield Annadanam & Relief Trust",
            "Available",
        ),
        (
            1,
            "Jayanagar Tiffin House",
            "Restaurant",
            "Jayanagar",
            12.9308,
            77.5838,
            "Idli Batter, Steamed Idlis & Sambar Pots",
            "Cooked Meals",
            22,
            "portions",
            today.isoformat(),
            "21:00",
            "Veg · Hygienically packed",
            "Call 15 mins prior for counter handover",
            "+91 80 4512 9055",
            "No Food Waste · Jayanagar Center",
            "Available",
        ),
    ]
    db.executemany(
        """INSERT INTO surplus_listings
        (user_id, business_name, business_type, area, lat, lng, item_name, category, quantity, unit,
         use_before_date, use_before_time, dietary_tags, pickup_notes, contact_phone, matched_ngo, status)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        sample_listings,
    )


def init_db():
    with closing(open_db()) as db:
        with db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                display_name TEXT NOT NULL,
                account_type TEXT NOT NULL DEFAULT 'Household',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                quantity REAL NOT NULL DEFAULT 1,
                unit TEXT NOT NULL DEFAULT 'pcs',
                purchase_date TEXT NOT NULL,
                expiry_date TEXT NOT NULL,
                use_before_time TEXT DEFAULT '20:00',
                notes TEXT DEFAULT '',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS waste_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                item_name TEXT NOT NULL,
                category TEXT NOT NULL,
                quantity REAL NOT NULL,
                unit TEXT NOT NULL,
                reason TEXT NOT NULL,
                logged_date TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS donations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                item_name TEXT NOT NULL,
                quantity REAL NOT NULL,
                unit TEXT NOT NULL,
                recipient TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'Available',
                donation_date TEXT NOT NULL
            );
            """)
            _ensure_column(db, "users", "account_type", "TEXT NOT NULL DEFAULT 'Household'")
            _ensure_column(db, "items", "user_id", "INTEGER NOT NULL DEFAULT 1")
            _ensure_column(db, "items", "use_before_time", "TEXT DEFAULT '20:00'")
            _ensure_column(db, "waste_logs", "user_id", "INTEGER NOT NULL DEFAULT 1")
            _ensure_column(db, "donations", "user_id", "INTEGER NOT NULL DEFAULT 1")

            if db.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
                db.execute(
                    """INSERT INTO users (id, username, email, password_hash, display_name, account_type)
                    VALUES (1, 'demo', 'demo@foodwise.local', ?, 'Guest Kitchen', 'Household')""",
                    (generate_password_hash("foodwise123"),),
                )
            if db.execute("SELECT COUNT(*) FROM items").fetchone()[0] == 0:
                _seed_starter_data(db, 1)


def init_extra():
    with closing(open_db()) as db:
        with db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS ngos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT DEFAULT '',
                area TEXT DEFAULT '',
                lat REAL NOT NULL,
                lng REAL NOT NULL,
                accepted_types TEXT DEFAULT '',
                pickup_hours TEXT DEFAULT '',
                notes TEXT DEFAULT ''
            );
            CREATE TABLE IF NOT EXISTS surplus_listings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                business_name TEXT NOT NULL,
                business_type TEXT NOT NULL DEFAULT 'Restaurant',
                area TEXT NOT NULL DEFAULT 'Koramangala',
                lat REAL NOT NULL DEFAULT 12.9716,
                lng REAL NOT NULL DEFAULT 77.5946,
                item_name TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'Cooked Meals',
                quantity REAL NOT NULL DEFAULT 1,
                unit TEXT NOT NULL DEFAULT 'kg',
                use_before_date TEXT NOT NULL,
                use_before_time TEXT NOT NULL DEFAULT '21:30',
                dietary_tags TEXT DEFAULT '',
                pickup_notes TEXT DEFAULT '',
                contact_phone TEXT DEFAULT '',
                matched_ngo TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'Available',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                item_name TEXT NOT NULL,
                ngo_name TEXT NOT NULL,
                ngo_email TEXT NOT NULL,
                sent_at TEXT NOT NULL,
                status TEXT NOT NULL,
                message TEXT DEFAULT ''
            );
            CREATE TABLE IF NOT EXISTS consumed_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                item_name TEXT NOT NULL,
                category TEXT NOT NULL,
                quantity REAL NOT NULL,
                unit TEXT NOT NULL,
                consumed_date TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS activity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                action_type TEXT NOT NULL,
                item_name TEXT NOT NULL,
                category TEXT DEFAULT 'Other',
                quantity REAL DEFAULT 0,
                unit TEXT DEFAULT 'pcs',
                detail TEXT DEFAULT '',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS household_settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                weekly_save_goal REAL NOT NULL DEFAULT 10,
                expiry_alert_days INTEGER NOT NULL DEFAULT 3,
                household_name TEXT NOT NULL DEFAULT 'My Kitchen',
                area TEXT NOT NULL DEFAULT 'Bangalore',
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS user_settings (
                user_id INTEGER PRIMARY KEY,
                weekly_save_goal REAL NOT NULL DEFAULT 10,
                expiry_alert_days INTEGER NOT NULL DEFAULT 3,
                household_name TEXT NOT NULL DEFAULT 'My Kitchen',
                area TEXT NOT NULL DEFAULT 'Bangalore (Central / MG Road)',
                account_type TEXT NOT NULL DEFAULT 'Household',
                lat REAL NOT NULL DEFAULT 12.9716,
                lng REAL NOT NULL DEFAULT 77.5946,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS undo_tokens (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL DEFAULT 1,
                action_type TEXT NOT NULL,
                item_id INTEGER,
                item_json TEXT NOT NULL,
                log_table TEXT NOT NULL,
                log_id INTEGER NOT NULL,
                activity_id INTEGER NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS agent_reminders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                item_id INTEGER NOT NULL,
                item_name TEXT NOT NULL,
                expiry_date TEXT NOT NULL,
                days_left INTEGER NOT NULL,
                reminder_type TEXT NOT NULL,
                message TEXT NOT NULL,
                is_dismissed INTEGER NOT NULL DEFAULT 0,
                is_read INTEGER NOT NULL DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(item_id, expiry_date, reminder_type)
            );
            CREATE TABLE IF NOT EXISTS agent_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL DEFAULT 1,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            """)
            for tbl in ("notifications", "consumed_logs", "activity_logs", "undo_tokens", "agent_reminders", "agent_messages", "surplus_listings"):
                _ensure_column(db, tbl, "user_id", "INTEGER NOT NULL DEFAULT 1")
            _ensure_column(db, "ngos", "accepted_types", "TEXT DEFAULT ''")
            _ensure_column(db, "ngos", "pickup_hours", "TEXT DEFAULT ''")
            _ensure_column(db, "ngos", "notes", "TEXT DEFAULT ''")
            _ensure_column(db, "user_settings", "account_type", "TEXT NOT NULL DEFAULT 'Household'")
            _ensure_column(db, "user_settings", "lat", "REAL NOT NULL DEFAULT 12.9716")
            _ensure_column(db, "user_settings", "lng", "REAL NOT NULL DEFAULT 77.5946")

            db.executescript("""
            CREATE INDEX IF NOT EXISTS idx_items_expiry ON items(user_id, expiry_date);
            CREATE INDEX IF NOT EXISTS idx_items_category ON items(user_id, category);
            CREATE INDEX IF NOT EXISTS idx_waste_date_cat ON waste_logs(user_id, logged_date, category);
            CREATE INDEX IF NOT EXISTS idx_consumed_date ON consumed_logs(user_id, consumed_date);
            CREATE INDEX IF NOT EXISTS idx_donations_date_status ON donations(user_id, donation_date, status);
            CREATE INDEX IF NOT EXISTS idx_reminders_active ON agent_reminders(user_id, is_dismissed, days_left);
            CREATE INDEX IF NOT EXISTS idx_surplus_status ON surplus_listings(status, use_before_date);
            """)

            # Replace old placeholder test NGOs and ensure all Bangalore & surrounding NGOs exist
            db.execute("DELETE FROM ngos WHERE email = 'replace-with-real-email@example.com'")
            existing_ngo_names = {r["name"] for r in db.execute("SELECT name FROM ngos").fetchall()}
            for ngo in BANGALORE_NGOS:
                if ngo["name"] not in existing_ngo_names:
                    db.execute(
                        """INSERT INTO ngos (name, email, phone, area, lat, lng, accepted_types, pickup_hours, notes)
                        VALUES (?,?,?,?,?,?,?,?,?)""",
                        (
                            ngo["name"],
                            ngo["email"],
                            ngo["phone"],
                            ngo["area"],
                            ngo["lat"],
                            ngo["lng"],
                            ngo["accepted_types"],
                            ngo["pickup_hours"],
                            ngo["notes"],
                        ),
                    )

            if db.execute("SELECT COUNT(*) FROM surplus_listings").fetchone()[0] == 0:
                _seed_surplus_hub(db)

            if db.execute("SELECT COUNT(*) FROM household_settings").fetchone()[0] == 0:
                db.execute(
                    """INSERT INTO household_settings (id, weekly_save_goal, expiry_alert_days, household_name, area)
                    VALUES (1, 10, 3, 'My Kitchen', 'Bangalore')"""
                )
            if db.execute("SELECT COUNT(*) FROM user_settings WHERE user_id = 1").fetchone()[0] == 0:
                legacy = db.execute("SELECT * FROM household_settings WHERE id = 1").fetchone()
                if legacy:
                    lat, lng = resolve_area_coords(legacy["area"], USER_LAT, USER_LNG)
                    db.execute(
                        """INSERT INTO user_settings (user_id, weekly_save_goal, expiry_alert_days, household_name, area, account_type, lat, lng)
                        VALUES (1, ?, ?, ?, ?, 'Household', ?, ?)""",
                        (legacy["weekly_save_goal"], legacy["expiry_alert_days"], legacy["household_name"], legacy["area"], lat, lng),
                    )
                else:
                    db.execute(
                        """INSERT INTO user_settings (user_id, weekly_save_goal, expiry_alert_days, household_name, area, account_type, lat, lng)
                        VALUES (1, 10, 3, 'My Kitchen', 'Bangalore (Central / MG Road)', 'Household', ?, ?)""",
                        (USER_LAT, USER_LNG),
                    )


def current_user(db=None):
    db = db or get_db()
    uid = session.get("user_id")
    if uid:
        row = db.execute("SELECT id, username, email, display_name, account_type FROM users WHERE id = ?", (uid,)).fetchone()
        if row:
            return dict(row)
        session.pop("user_id", None)
    if REQUIRE_LOGIN:
        return None
    row = db.execute("SELECT id, username, email, display_name, account_type FROM users WHERE id = 1").fetchone()
    if row:
        return dict(row)
    return {"id": 1, "username": "demo", "email": "demo@foodwise.local", "display_name": "Guest Kitchen", "account_type": "Household"}


def current_user_id(db=None):
    u = current_user(db)
    return u["id"] if u else None


@app.before_request
def enforce_auth_if_required():
    if not REQUIRE_LOGIN:
        return None
    allowed_endpoints = {"login", "register", "health", "static"}
    if request.endpoint in allowed_endpoints:
        return None
    if current_user() is None:
        if request.path.startswith("/api/"):
            return jsonify(ok=False, error="Authentication required."), 401
        return redirect(url_for("login", next=request.path))
    return None


def days_left(expiry, today_val=None):
    try:
        ref = today_val or date.today()
        return (date.fromisoformat(expiry) - ref).days
    except (ValueError, TypeError):
        return 9999


def item_status(expiry, alert_days=3, today_val=None):
    d = days_left(expiry, today_val)
    if d < 0:
        return "Expired"
    if d <= alert_days:
        return "Expiring soon"
    return "Fresh"


def urgency_label(d):
    if d < -1:
        return f"{abs(d)}d overdue"
    if d == -1:
        return "Expired yesterday"
    if d == 0:
        return "Expires today"
    if d == 1:
        return "1 day left"
    if d <= 7:
        return f"{d} days left"
    return f"{d}d left"


def category_icon(category):
    return CATEGORY_ICONS.get(category, "🧺")


def enrich_item(row, alert_days=3, today_val=None):
    item = dict(row)
    d = days_left(item["expiry_date"], today_val)
    item["days_left"] = d
    item["status"] = "Expired" if d < 0 else ("Expiring soon" if d <= alert_days else "Fresh")
    item["status_class"] = "danger" if d < 0 else ("warning" if d <= alert_days else "success")
    item["urgency_label"] = urgency_label(d)
    item["icon"] = category_icon(item.get("category"))
    guidance = get_use_before_guidance(item)
    item.update(guidance)
    return item


def get_settings(db, user_id=None):
    uid = user_id or current_user_id(db) or 1
    row = db.execute("SELECT * FROM user_settings WHERE user_id = ?", (uid,)).fetchone()
    if row:
        d = dict(row)
        if not d.get("lat") or not d.get("lng"):
            lat, lng = resolve_area_coords(d.get("area"), USER_LAT, USER_LNG)
            d["lat"] = lat
            d["lng"] = lng
        return d
    return {
        "user_id": uid,
        "weekly_save_goal": 10.0,
        "expiry_alert_days": 3,
        "household_name": "My Kitchen",
        "area": "Bangalore (Central / MG Road)",
        "account_type": "Household",
        "lat": USER_LAT,
        "lng": USER_LNG,
    }


def log_activity(db, action_type, item_name, category="Other", quantity=0, unit="pcs", detail="", user_id=None):
    uid = user_id or current_user_id(db) or 1
    cur = db.execute(
        """INSERT INTO activity_logs (user_id, action_type, item_name, category, quantity, unit, detail, created_at)
        VALUES (?,?,?,?,?,?,?,?)""",
        (
            uid,
            action_type,
            item_name,
            category,
            float(quantity or 0),
            unit or "pcs",
            detail,
            datetime.now().strftime("%Y-%m-%d %H:%M"),
        ),
    )
    return cur.lastrowid


def get_ngos_with_distance(db, user_id=None):
    settings = get_settings(db, user_id)
    base_lat = float(settings.get("lat") or USER_LAT)
    base_lng = float(settings.get("lng") or USER_LNG)
    ngos = [dict(r) for r in db.execute("SELECT * FROM ngos").fetchall()]
    for n in ngos:
        n["distance_km"] = round(haversine_km(base_lat, base_lng, n["lat"], n["lng"]), 1)
    ngos.sort(key=lambda x: x["distance_km"])
    return ngos


def get_surplus_listings(db, user_id=None, status_filter=None, type_filter=None, area_filter=None):
    settings = get_settings(db, user_id)
    base_lat = float(settings.get("lat") or USER_LAT)
    base_lng = float(settings.get("lng") or USER_LNG)
    sql = "SELECT * FROM surplus_listings WHERE 1=1"
    args = []
    if status_filter:
        sql += " AND status = ?"
        args.append(status_filter)
    if type_filter:
        sql += " AND business_type = ?"
        args.append(type_filter)
    if area_filter:
        sql += " AND LOWER(area) LIKE ?"
        args.append(f"%{area_filter.lower()}%")
    sql += " ORDER BY CASE status WHEN 'Available' THEN 0 WHEN 'Claimed' THEN 1 ELSE 2 END, use_before_date ASC, use_before_time ASC, id DESC"
    rows = [dict(r) for r in db.execute(sql, args).fetchall()]
    for r in rows:
        r["distance_km"] = round(haversine_km(base_lat, base_lng, float(r["lat"] or USER_LAT), float(r["lng"] or USER_LNG)), 1)
        guidance = get_use_before_guidance({
            "category": r["category"],
            "expiry_date": r["use_before_date"],
            "use_before_time": r["use_before_time"],
        })
        r.update(guidance)
        r["icon"] = category_icon(r.get("category"))
    return rows


def sync_sage_reminders(db, enriched_items=None, user_id=None):
    """Keep Sage's 5-day expiry reminders synchronized with a user's active inventory."""
    uid = user_id or current_user_id(db) or 1
    if enriched_items is None:
        today_val = date.today()
        settings = get_settings(db, uid)
        alert_days = int(settings.get("expiry_alert_days") or 3)
        raw = db.execute("SELECT * FROM items WHERE user_id = ? ORDER BY expiry_date ASC", (uid,)).fetchall()
        enriched_items = [enrich_item(r, alert_days, today_val) for r in raw]

    active_ids = {i["id"] for i in enriched_items}
    if active_ids:
        placeholders = ",".join("?" for _ in active_ids)
        db.execute(
            f"DELETE FROM agent_reminders WHERE user_id = ? AND item_id NOT IN ({placeholders})",
            (uid, *active_ids),
        )
    else:
        db.execute("DELETE FROM agent_reminders WHERE user_id = ?", (uid,))

    for it in enriched_items:
        d = it["days_left"]
        if d <= SAGE_REMINDER_DAYS:
            rem_type, msg = build_sage_reminder_message(it, d)
            db.execute(
                "DELETE FROM agent_reminders WHERE user_id = ? AND item_id = ? AND (expiry_date != ? OR reminder_type != ?)",
                (uid, it["id"], it["expiry_date"], rem_type),
            )
            db.execute(
                """INSERT INTO agent_reminders (user_id, item_id, item_name, expiry_date, days_left, reminder_type, message)
                VALUES (?,?,?,?,?,?,?)
                ON CONFLICT(item_id, expiry_date, reminder_type) DO UPDATE SET
                    item_name = excluded.item_name,
                    days_left = excluded.days_left,
                    message = excluded.message""",
                (uid, it["id"], it["name"], it["expiry_date"], d, rem_type, msg),
            )
        else:
            db.execute("DELETE FROM agent_reminders WHERE user_id = ? AND item_id = ?", (uid, it["id"]))

    reminders = [
        dict(r)
        for r in db.execute(
            "SELECT * FROM agent_reminders WHERE user_id = ? AND is_dismissed = 0 ORDER BY days_left ASC, id DESC",
            (uid,),
        ).fetchall()
    ]
    unread_count = sum(1 for r in reminders if not r["is_read"])
    return {
        "name": SAGE_NAME,
        "title": SAGE_TITLE,
        "reminder_days": SAGE_REMINDER_DAYS,
        "reminders": reminders,
        "unread_count": unread_count,
    }


def build_7day_trend(db, today_val=None, user_id=None):
    uid = user_id or current_user_id(db) or 1
    today = today_val or date.today()
    days = [today - timedelta(days=offset) for offset in range(6, -1, -1)]
    iso_map = {
        d.isoformat(): {
            "date": d.isoformat(),
            "label": d.strftime("%a"),
            "consumed": 0.0,
            "donated": 0.0,
            "wasted": 0.0,
        }
        for d in days
    }
    start_iso = days[0].isoformat()

    for r in db.execute(
        "SELECT consumed_date AS d, SUM(quantity) AS q FROM consumed_logs WHERE user_id = ? AND consumed_date >= ? GROUP BY consumed_date",
        (uid, start_iso),
    ).fetchall():
        if r["d"] in iso_map:
            iso_map[r["d"]]["consumed"] = round(float(r["q"] or 0), 1)

    for r in db.execute(
        "SELECT donation_date AS d, SUM(quantity) AS q FROM donations WHERE user_id = ? AND donation_date >= ? GROUP BY donation_date",
        (uid, start_iso),
    ).fetchall():
        if r["d"] in iso_map:
            iso_map[r["d"]]["donated"] = round(float(r["q"] or 0), 1)

    for r in db.execute(
        "SELECT logged_date AS d, SUM(quantity) AS q FROM waste_logs WHERE user_id = ? AND logged_date >= ? GROUP BY logged_date",
        (uid, start_iso),
    ).fetchall():
        if r["d"] in iso_map:
            iso_map[r["d"]]["wasted"] = round(float(r["q"] or 0), 1)

    series = list(iso_map.values())
    max_val = max([max(p["consumed"], p["donated"], p["wasted"]) for p in series] + [1.0])
    for p in series:
        p["consumed_pct"] = round(p["consumed"] / max_val * 100)
        p["donated_pct"] = round(p["donated"] / max_val * 100)
        p["wasted_pct"] = round(p["wasted"] / max_val * 100)
    return series


def build_dashboard_payload(db, user_id=None):
    uid = user_id or current_user_id(db) or 1
    today_val = date.today()
    user = current_user(db)
    settings = get_settings(db, uid)
    alert_days = int(settings.get("expiry_alert_days") or 3)
    raw_items = db.execute("SELECT * FROM items WHERE user_id = ? ORDER BY expiry_date ASC, id DESC", (uid,)).fetchall()
    items = [enrich_item(r, alert_days, today_val) for r in raw_items]

    soon = [i for i in items if 0 <= i["days_left"] <= alert_days]
    expired = [i for i in items if i["days_left"] < 0]
    fresh = [i for i in items if i["days_left"] > alert_days]

    waste_rows = db.execute(
        "SELECT category, SUM(quantity) AS total FROM waste_logs WHERE user_id = ? GROUP BY category ORDER BY total DESC",
        (uid,),
    ).fetchall()
    waste_total = float(sum(float(r["total"] or 0) for r in waste_rows))

    don_agg = db.execute(
        "SELECT COUNT(CASE WHEN status != 'Donated' THEN 1 END) AS active_cnt, COALESCE(SUM(quantity), 0) AS total_qty FROM donations WHERE user_id = ?",
        (uid,),
    ).fetchone()
    donation_total = int(don_agg["active_cnt"] or 0)
    donated_qty = float(don_agg["total_qty"] or 0)

    consumed_total = float(
        db.execute("SELECT COALESCE(SUM(quantity), 0) FROM consumed_logs WHERE user_id = ?", (uid,)).fetchone()[0]
    )

    trend_7d = build_7day_trend(db, today_val, uid)
    weekly_consumed = sum(p["consumed"] for p in trend_7d)
    weekly_donated = sum(p["donated"] for p in trend_7d)
    weekly_rescued = round(weekly_consumed + weekly_donated, 1)

    saved = sum(float(i["quantity"]) for i in items if i["days_left"] >= 0)
    handled_good = consumed_total + donated_qty + saved
    handled_total = handled_good + waste_total
    rescue_rate = round((handled_good / handled_total) * 100) if handled_total > 0 else 100

    goal_target = max(1.0, float(settings.get("weekly_save_goal") or 10))
    goal_pct = min(100, round((weekly_rescued / goal_target) * 100))

    # Tangible environmental & financial impact estimates (India household/retail average)
    est_rupees_saved = int(round((consumed_total + donated_qty) * 85 + saved * 45))
    est_co2_saved = round((consumed_total + donated_qty) * 0.9 + saved * 0.4, 1)

    recent_activity = [
        dict(r)
        for r in db.execute("SELECT * FROM activity_logs WHERE user_id = ? ORDER BY id DESC LIMIT 12", (uid,)).fetchall()
    ]
    insights = generate_smart_insights(items, waste_rows, settings, lambda exp: days_left(exp, today_val))
    ngos = get_ngos_with_distance(db, uid)
    surplus_active = get_surplus_listings(db, uid, status_filter="Available")
    top_recipes = suggest_smart_recipes(items, limit=3)
    sage = sync_sage_reminders(db, items, uid)

    return {
        "user": user,
        "is_authenticated": bool(session.get("user_id")),
        "items": items,
        "soon": soon,
        "expired": expired,
        "fresh": fresh,
        "total": len(items),
        "soon_count": len(soon),
        "expired_count": len(expired),
        "fresh_count": len(fresh),
        "waste_total": round(waste_total, 1),
        "donation_total": donation_total,
        "donated_qty": round(donated_qty, 1),
        "consumed_total": round(consumed_total, 1),
        "weekly_rescued": weekly_rescued,
        "saved": round(saved, 1),
        "rescue_rate": rescue_rate,
        "goal_pct": goal_pct,
        "est_rupees_saved": est_rupees_saved,
        "est_co2_saved": est_co2_saved,
        "surplus_count": len(surplus_active),
        "top_recipes": top_recipes,
        "settings": settings,
        "recent_activity": recent_activity,
        "insights": insights,
        "ngos": ngos,
        "trend_7d": trend_7d,
        "sage": sage,
    }


@app.template_filter("todate")
def todate(value):
    try:
        return date.fromisoformat(value)
    except (ValueError, TypeError):
        return date.today()


@app.template_filter("cat_icon")
def cat_icon_filter(value):
    return category_icon(value)


@app.context_processor
def inject_globals():
    uid = current_user_id() if has_app_context() else None
    db = get_db() if has_app_context() else None
    settings = get_settings(db, uid) if (db and uid) else None
    return {
        "today": date.today().isoformat(),
        "category_icons": CATEGORY_ICONS,
        "bangalore_areas": list(BANGALORE_AREAS.keys()),
        "sage_name": SAGE_NAME,
        "sage_reminder_days": SAGE_REMINDER_DAYS,
        "active_user": current_user() if has_app_context() else None,
        "active_settings": settings,
        "is_logged_in": bool(session.get("user_id")) if has_app_context() else False,
    }


# ---------------------------------------------------------------------------
# Multi-User Auth Routes (/login, /register, /logout)
# ---------------------------------------------------------------------------


@app.route("/login", methods=["GET", "POST"])
def login():
    db = get_db()
    if request.method == "POST":
        identifier = request.form.get("identifier", "").strip().lower()
        password = request.form.get("password", "")
        user = db.execute(
            "SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?",
            (identifier, identifier),
        ).fetchone()
        if user and check_password_hash(user["password_hash"], password):
            session["user_id"] = user["id"]
            flash(f"Welcome back, {user['display_name']}!", "success")
            raw_next = (request.args.get("next") or "").strip()
            safe_next = raw_next if raw_next.startswith("/") and not raw_next.startswith("//") else url_for("dashboard")
            return redirect(safe_next)
        flash("Invalid username/email or password.", "error")
    return render_template("login.html")


@app.route("/register", methods=["GET", "POST"])
def register():
    db = get_db()
    if request.method == "POST":
        username = request.form.get("username", "").strip().lower()
        email = request.form.get("email", "").strip().lower()
        display_name = request.form.get("display_name", "").strip() or username
        area = request.form.get("area", "").strip() or "Bangalore (Central / MG Road)"
        account_type = request.form.get("account_type", "Household").strip() or "Household"
        if account_type not in ("Household", "Restaurant", "Shopping Mart"):
            account_type = "Household"
        password = request.form.get("password", "")
        include_demo = request.form.get("include_demo") == "1"

        if not username or not email or len(password) < 4:
            flash("Enter a username, valid email, and password (at least 4 characters).", "error")
            return render_template("register.html")

        existing = db.execute(
            "SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?",
            (username, email),
        ).fetchone()
        if existing:
            flash("An account with that username or email already exists.", "error")
            return render_template("register.html")

        cur = db.execute(
            "INSERT INTO users (username, email, password_hash, display_name, account_type) VALUES (?,?,?,?,?)",
            (username, email, generate_password_hash(password), display_name, account_type),
        )
        new_uid = cur.lastrowid
        lat, lng = resolve_area_coords(area, USER_LAT, USER_LNG)
        ws_label = display_name if account_type != "Household" else f"{display_name}'s Kitchen"
        db.execute(
            """INSERT INTO user_settings (user_id, weekly_save_goal, expiry_alert_days, household_name, area, account_type, lat, lng)
            VALUES (?, 10, 3, ?, ?, ?, ?, ?)""",
            (new_uid, ws_label, area, account_type, lat, lng),
        )
        if include_demo:
            _seed_starter_data(db, new_uid)
        db.commit()
        session["user_id"] = new_uid
        flash(f"Account created! Welcome to FoodWise, {display_name}.", "success")
        return redirect(url_for("dashboard"))
    return render_template("register.html")


@app.route("/logout", methods=["POST", "GET"])
def logout():
    session.pop("user_id", None)
    flash("Signed out — continuing in optional guest mode.", "success")
    return redirect(url_for("login") if REQUIRE_LOGIN else url_for("dashboard"))


@app.route("/api/auth/me", methods=["GET"])
def api_auth_me():
    db = get_db()
    cnt = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    return jsonify(
        ok=True,
        user=current_user(db),
        is_authenticated=bool(session.get("user_id")),
        users_count=cnt,
    )


# ---------------------------------------------------------------------------
# Main App Routes (Scoped Per User)
# ---------------------------------------------------------------------------


@app.route("/")
def dashboard():
    db = get_db()
    payload = build_dashboard_payload(db)
    ring_circ = round(2 * 3.14159265 * 38, 2)
    ring_offset = round(ring_circ * (1 - payload["rescue_rate"] / 100), 2)
    client_payload = {k: v for k, v in payload.items() if k not in ("soon", "expired", "fresh")}
    return render_template(
        "dashboard.html",
        active="dashboard",
        items=payload["items"],
        soon=payload["soon"][:6],
        expired=payload["expired"][:6],
        fresh=payload["fresh"][:6],
        total=payload["total"],
        soon_count=payload["soon_count"],
        expired_count=payload["expired_count"],
        fresh_count=payload["fresh_count"],
        waste_total=payload["waste_total"],
        donation_total=payload["donation_total"],
        saved=payload["saved"],
        payload=payload,
        client_payload=client_payload,
        ring_circ=ring_circ,
        ring_offset=ring_offset,
    )


@app.route("/inventory", methods=["GET", "POST"])
def inventory():
    db = get_db()
    uid = current_user_id(db)
    if request.method == "POST":
        data = request.form
        try:
            quantity = float(data.get("quantity", "1"))
            if quantity <= 0:
                raise ValueError
            name = data["name"].strip()
            if not name:
                raise ValueError
            purchase_date = data["purchase_date"].strip()
            expiry_date = data["expiry_date"].strip()
            date.fromisoformat(purchase_date)
            date.fromisoformat(expiry_date)
            category = data["category"]
            unit = data["unit"]
            use_before_time = (data.get("use_before_time") or "").strip() or get_use_before_guidance({"category": category})["use_before_time"]
            db.execute(
                """INSERT INTO items
                (user_id,name,category,quantity,unit,purchase_date,expiry_date,use_before_time,notes)
                VALUES (?,?,?,?,?,?,?,?,?)""",
                (uid, name, category, quantity, unit, purchase_date, expiry_date, use_before_time, data.get("notes", "").strip()),
            )
            log_activity(db, "added", name, category, quantity, unit, f"Use before {expiry_date} {format_use_before_time(use_before_time)}", uid)
            sync_sage_reminders(db, user_id=uid)
            db.commit()
            flash("Food item added to your inventory.", "success")
        except (ValueError, KeyError):
            flash("Please enter valid item details, dates, and a quantity greater than zero.", "error")
        return redirect(url_for("inventory"))

    q = request.args.get("q", "").strip()
    category = request.args.get("category", "")
    settings = get_settings(db, uid)
    alert_days = int(settings.get("expiry_alert_days") or 3)
    today_val = date.today()
    sql = "SELECT * FROM items WHERE user_id = ? AND name LIKE ?"
    args = [uid, f"%{q}%"]
    if category:
        sql += " AND category = ?"
        args.append(category)
    sql += " ORDER BY expiry_date ASC"
    items = [enrich_item(row, alert_days, today_val) for row in db.execute(sql, args).fetchall()]
    ngos = get_ngos_with_distance(db, uid)
    return render_template(
        "inventory.html",
        active="inventory",
        items=items,
        q=q,
        category=category,
        ngos=ngos,
        alert_days=alert_days,
    )


@app.route("/inventory/<int:item_id>/delete", methods=["POST"])
def delete_item(item_id):
    db = get_db()
    uid = current_user_id(db)
    row = db.execute("SELECT * FROM items WHERE id = ? AND user_id = ?", (item_id, uid)).fetchone()
    db.execute("DELETE FROM items WHERE id = ? AND user_id = ?", (item_id, uid))
    if row:
        log_activity(db, "deleted", row["name"], row["category"], row["quantity"], row["unit"], "Removed from inventory", uid)
    sync_sage_reminders(db, user_id=uid)
    db.commit()
    flash("Item removed from inventory.", "success")
    return redirect(url_for("inventory"))


@app.route("/inventory/<int:item_id>/edit", methods=["POST"])
def edit_item(item_id):
    data = request.form
    db = get_db()
    uid = current_user_id(db)
    try:
        quantity = float(data["quantity"])
        if quantity <= 0:
            raise ValueError
        name = data["name"].strip()
        if not name:
            raise ValueError
        purchase_date = data["purchase_date"].strip()
        expiry_date = data["expiry_date"].strip()
        date.fromisoformat(purchase_date)
        date.fromisoformat(expiry_date)
        category = data["category"]
        unit = data["unit"]
        use_before_time = (data.get("use_before_time") or "").strip() or get_use_before_guidance({"category": category})["use_before_time"]
        db.execute(
            """UPDATE items SET name=?, category=?, quantity=?, unit=?,
            purchase_date=?, expiry_date=?, use_before_time=?, notes=? WHERE id=? AND user_id=?""",
            (
                name,
                category,
                quantity,
                unit,
                purchase_date,
                expiry_date,
                use_before_time,
                data.get("notes", "").strip(),
                item_id,
                uid,
            ),
        )
        log_activity(db, "updated", name, category, quantity, unit, f"Use before {expiry_date} {format_use_before_time(use_before_time)}", uid)
        sync_sage_reminders(db, user_id=uid)
        db.commit()
        flash("Inventory item updated.", "success")
    except (ValueError, KeyError):
        flash("Could not update item. Check the details, dates, and quantity.", "error")
    return redirect(url_for("inventory"))


@app.route("/expiry")
def expiry():
    db = get_db()
    uid = current_user_id(db)
    settings = get_settings(db, uid)
    alert_days = int(settings.get("expiry_alert_days") or 3)
    today_val = date.today()
    raw_items = db.execute("SELECT * FROM items WHERE user_id = ? ORDER BY expiry_date ASC", (uid,)).fetchall()
    items = [enrich_item(r, alert_days, today_val) for r in raw_items]
    ngos = get_ngos_with_distance(db, uid)
    grouped = {
        "expired": [i for i in items if i["days_left"] < 0],
        "soon": [i for i in items if 0 <= i["days_left"] <= alert_days],
        "fresh": [i for i in items if i["days_left"] > alert_days],
    }
    return render_template(
        "expiry.html",
        active="expiry",
        grouped=grouped,
        alert_days=alert_days,
        ngos=ngos,
    )


@app.route("/analytics")
def analytics():
    db = get_db()
    uid = current_user_id(db)
    waste = db.execute(
        """SELECT category, SUM(quantity) AS total
        FROM waste_logs WHERE user_id = ? GROUP BY category ORDER BY total DESC""",
        (uid,),
    ).fetchall()
    reasons = db.execute(
        """SELECT reason, SUM(quantity) AS total, COUNT(*) AS cnt
        FROM waste_logs WHERE user_id = ? GROUP BY reason ORDER BY total DESC""",
        (uid,),
    ).fetchall()
    logs = db.execute("SELECT * FROM waste_logs WHERE user_id = ? ORDER BY logged_date DESC, id DESC", (uid,)).fetchall()
    total = float(sum(float(r["total"] or 0) for r in waste))
    count = len(logs)
    consumed_total = float(db.execute("SELECT COALESCE(SUM(quantity),0) FROM consumed_logs WHERE user_id = ?", (uid,)).fetchone()[0])
    donated_total = float(db.execute("SELECT COALESCE(SUM(quantity),0) FROM donations WHERE user_id = ?", (uid,)).fetchone()[0])
    trend_7d = build_7day_trend(db, user_id=uid)
    rescued_total = round(consumed_total + donated_total, 1)
    combined = rescued_total + total
    rescue_pct = round((rescued_total / combined) * 100) if combined > 0 else 100
    return render_template(
        "analytics.html",
        active="analytics",
        waste=waste,
        reasons=reasons,
        logs=logs,
        waste_total=total,
        log_count=count,
        consumed_total=round(consumed_total, 1),
        donated_total=round(donated_total, 1),
        rescued_total=rescued_total,
        rescue_pct=rescue_pct,
        trend_7d=trend_7d,
    )


@app.route("/waste", methods=["POST"])
def add_waste():
    data = request.form
    db = get_db()
    uid = current_user_id(db)
    try:
        qty = float(data["quantity"])
        if qty <= 0:
            raise ValueError
        name = data["item_name"].strip()
        if not name:
            raise ValueError
        logged_date = data["logged_date"].strip()
        date.fromisoformat(logged_date)
        category = data["category"]
        unit = data["unit"]
        reason = data["reason"]
        db.execute(
            """INSERT INTO waste_logs
            (user_id,item_name,category,quantity,unit,reason,logged_date)
            VALUES (?,?,?,?,?,?,?)""",
            (uid, name, category, qty, unit, reason, logged_date),
        )
        log_activity(db, "wasted", name, category, qty, unit, f"Reason: {reason}", uid)
        db.commit()
        flash("Waste record saved.", "success")
    except (ValueError, KeyError):
        flash("Enter a valid waste record.", "error")
    return redirect(url_for("analytics"))


@app.route("/donations", methods=["GET", "POST"])
def donations():
    db = get_db()
    uid = current_user_id(db)
    if request.method == "POST":
        data = request.form
        try:
            qty = float(data["quantity"])
            if qty <= 0:
                raise ValueError
            name = data["item_name"].strip()
            if not name:
                raise ValueError
            donation_date = data["donation_date"].strip()
            date.fromisoformat(donation_date)
            unit = data["unit"]
            recipient = data.get("recipient", "").strip()
            db.execute(
                """INSERT INTO donations
                (user_id,item_name,quantity,unit,recipient,status,donation_date)
                VALUES (?,?,?,?,?,?,?)""",
                (uid, name, qty, unit, recipient, "Available", donation_date),
            )
            log_activity(
                db,
                "donated",
                name,
                "Other",
                qty,
                unit,
                f"Listed for {recipient or 'community pickup'}",
                uid,
            )
            db.commit()
            flash("Surplus food added to the donation list.", "success")
        except (ValueError, KeyError):
            flash("Enter a valid donation record.", "error")
        return redirect(url_for("donations"))
    records = db.execute("SELECT * FROM donations WHERE user_id = ? ORDER BY donation_date DESC, id DESC", (uid,)).fetchall()
    ngos = get_ngos_with_distance(db, uid)
    area_filter = request.args.get("area", "").strip()
    if area_filter:
        ngos = [n for n in ngos if area_filter.lower() in (n.get("area") or "").lower()]
    return render_template("donations.html", active="donations", records=records, ngos=ngos, area_filter=area_filter)


@app.route("/donations/<int:donation_id>/status", methods=["POST"])
def update_donation(donation_id):
    db = get_db()
    uid = current_user_id(db)
    row = db.execute("SELECT * FROM donations WHERE id=? AND user_id=?", (donation_id, uid)).fetchone()
    db.execute("UPDATE donations SET status='Donated' WHERE id=? AND user_id=?", (donation_id, uid))
    if row:
        log_activity(
            db,
            "donated",
            row["item_name"],
            "Other",
            row["quantity"],
            row["unit"],
            f"Completed donation to {row['recipient'] or 'recipient'}",
            uid,
        )
    db.commit()
    flash("Donation marked as completed.", "success")
    return redirect(url_for("donations"))


@app.route("/surplus-hub", methods=["GET", "POST"])
def surplus_hub():
    db = get_db()
    uid = current_user_id(db)
    if request.method == "POST":
        data = request.form
        try:
            business_name = data.get("business_name", "").strip()
            item_name = data.get("item_name", "").strip()
            qty = float(data.get("quantity", "1"))
            if not business_name or not item_name or qty <= 0:
                raise ValueError
            business_type = data.get("business_type", "Restaurant").strip() or "Restaurant"
            area = data.get("area", "Koramangala").strip() or "Koramangala"
            category = data.get("category", "Cooked Meals").strip() or "Cooked Meals"
            unit = data.get("unit", "portions").strip() or "portions"
            use_before_date = data.get("use_before_date", date.today().isoformat()).strip()
            date.fromisoformat(use_before_date)
            use_before_time = (data.get("use_before_time") or "21:30").strip()
            dietary_tags = data.get("dietary_tags", "").strip()
            pickup_notes = data.get("pickup_notes", "").strip()
            contact_phone = data.get("contact_phone", "").strip()
            matched_ngo = data.get("matched_ngo", "").strip()
            lat, lng = resolve_area_coords(area, USER_LAT, USER_LNG)

            db.execute(
                """INSERT INTO surplus_listings
                (user_id, business_name, business_type, area, lat, lng, item_name, category, quantity, unit,
                 use_before_date, use_before_time, dietary_tags, pickup_notes, contact_phone, matched_ngo, status)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    uid, business_name, business_type, area, lat, lng, item_name, category, qty, unit,
                    use_before_date, use_before_time, dietary_tags, pickup_notes, contact_phone, matched_ngo, "Available",
                ),
            )
            log_activity(db, "donated", f"{business_name}: {item_name}", category, qty, unit, f"Surplus Hub ({area}) · Use before {use_before_date} {format_use_before_time(use_before_time)}", uid)
            db.commit()
            flash(f"Surplus batch from {business_name} listed for Bangalore NGO pickup!", "success")
        except (ValueError, KeyError):
            flash("Please provide a valid business name, food item, quantity, and use-before date.", "error")
        return redirect(url_for("surplus_hub"))

    btype = request.args.get("type", "").strip()
    area_f = request.args.get("area", "").strip()
    status_f = request.args.get("status", "").strip()
    listings = get_surplus_listings(db, uid, status_filter=status_f or None, type_filter=btype or None, area_filter=area_f or None)
    ngos = get_ngos_with_distance(db, uid)
    all_listings = get_surplus_listings(db, uid)
    stats = {
        "available": sum(1 for s in all_listings if s["status"] == "Available"),
        "claimed": sum(1 for s in all_listings if s["status"] == "Claimed"),
        "rescued": sum(1 for s in all_listings if s["status"] == "Rescued"),
        "total_qty": round(sum(float(s["quantity"] or 0) for s in all_listings if s["status"] == "Available"), 1),
    }
    return render_template(
        "surplus_hub.html",
        active="surplus_hub",
        listings=listings,
        ngos=ngos,
        stats=stats,
        btype=btype,
        area_f=area_f,
        status_f=status_f,
        settings=get_settings(db, uid),
    )


@app.route("/health")
def health():
    return jsonify(status="ok", app="FoodWise", agent=SAGE_NAME, multi_user=True, login_optional=not REQUIRE_LOGIN)


@app.route("/at-risk")
def at_risk():
    db = get_db()
    uid = current_user_id(db)
    settings = get_settings(db, uid)
    alert_days = int(settings.get("expiry_alert_days") or 3)
    today_val = date.today()
    items = [enrich_item(r, alert_days, today_val) for r in db.execute("SELECT * FROM items WHERE user_id = ? ORDER BY expiry_date ASC", (uid,)).fetchall()]
    history = [
        dict(r)
        for r in db.execute("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 10", (uid,)).fetchall()
    ]
    ngos = get_ngos_with_distance(db, uid)
    risky = [i for i in items if 0 <= i["days_left"] <= max(alert_days, SAGE_REMINDER_DAYS)]
    smart_recipes = None
    recipes = None
    if request.args.get("recipes"):
        smart_recipes = suggest_smart_recipes(risky or items, limit=4)
        recipes = recipe_ideas([i["name"] for i in (risky or items)], detailed_items=(risky or items))
    return render_template(
        "at_risk.html",
        active="at_risk",
        items=risky,
        history=history,
        recipes=recipes,
        smart_recipes=smart_recipes,
        days_left=days_left,
        ngos=ngos,
        alert_days=max(alert_days, SAGE_REMINDER_DAYS),
    )


@app.route("/at-risk/<int:item_id>/notify", methods=["POST"])
def notify_ngo(item_id):
    db = get_db()
    uid = current_user_id(db)
    settings = get_settings(db, uid)
    row = db.execute("SELECT * FROM items WHERE id=? AND user_id=?", (item_id, uid)).fetchone()
    ngos = get_ngos_with_distance(db, uid)
    if not row:
        flash("That item no longer exists.", "error")
        return redirect(url_for("at_risk"))
    if not ngos:
        flash("No NGOs are registered yet.", "error")
        return redirect(url_for("at_risk"))

    item = dict(row)
    ngo_id = request.form.get("ngo_id")
    selected = next((n for n in ngos if str(n["id"]) == str(ngo_id)), None) if ngo_id else None
    nearest = selected or ngos[0]
    distance = nearest["distance_km"]
    message = draft_donation_message(item, nearest["name"], days_left(item["expiry_date"]), area=settings.get("area") or "Bangalore")

    status = "Sent"
    try:
        send_email(nearest["email"], f"Food donation available: {item['name']}", message)
    except Exception:
        status = "Draft Ready"

    db.execute(
        """INSERT INTO notifications
        (user_id, item_name, ngo_name, ngo_email, sent_at, status, message)
        VALUES (?,?,?,?,?,?,?)""",
        (
            uid,
            item["name"],
            nearest["name"],
            nearest["email"],
            datetime.now().strftime("%Y-%m-%d %H:%M"),
            status,
            message,
        ),
    )
    log_activity(db, "donated", item["name"], item["category"], item["quantity"], item["unit"], f"NGO alert ({status}) -> {nearest['name']}", uid)
    db.commit()

    if status == "Sent":
        flash(f"Email sent to {nearest['name']} ({distance:.1f} km away)!", "success")
    else:
        flash(f"Pickup alert ready for {nearest['name']} ({distance:.1f} km away) — copy or send via Email/WhatsApp below.", "success")
    return redirect(url_for("at_risk"))


@app.route("/assistant", methods=["GET", "POST"])
def assistant():
    answer = None
    question = ""
    db = get_db()
    uid = current_user_id(db)
    settings = get_settings(db, uid)
    alert_days = int(settings.get("expiry_alert_days") or 3)
    today_val = date.today()
    detailed = [enrich_item(r, alert_days, today_val) for r in db.execute("SELECT * FROM items WHERE user_id = ? ORDER BY expiry_date ASC", (uid,)).fetchall()]
    names = [r["name"] for r in detailed]
    waste_rows = db.execute(
        "SELECT category, SUM(quantity) AS total FROM waste_logs WHERE user_id = ? GROUP BY category ORDER BY total DESC",
        (uid,),
    ).fetchall()
    ngos = get_ngos_with_distance(db, uid)
    surplus_listings = get_surplus_listings(db, uid, status_filter="Available")
    smart_recipes = suggest_smart_recipes(detailed, limit=3)
    sage = sync_sage_reminders(db, detailed, uid)

    if request.method == "POST":
        question = request.form.get("question", "").strip()
        if question:
            answer = ask_sage_agent(question, detailed, waste_rows, settings, ngos=ngos, surplus_listings=surplus_listings)
            db.execute("INSERT INTO agent_messages (user_id, role, content) VALUES (?, ?, ?)", (uid, "user", question))
            db.execute("INSERT INTO agent_messages (user_id, role, content) VALUES (?, ?, ?)", (uid, "agent", answer))
            db.commit()

    chat_history = [
        dict(r)
        for r in db.execute("SELECT * FROM agent_messages WHERE user_id = ? ORDER BY id DESC LIMIT 20", (uid,)).fetchall()
    ][::-1]

    return render_template(
        "assistant.html",
        active="assistant",
        question=question,
        answer=answer,
        names=names,
        items=detailed,
        ngos=ngos[:6],
        smart_recipes=smart_recipes,
        sage=sage,
        chat_history=chat_history,
    )


# ---------------------------------------------------------------------------
# Dynamic JSON APIs & Sage AI Agent Endpoints (User-Scoped)
# ---------------------------------------------------------------------------


def _json_body():
    return request.get_json(silent=True) or request.form


@app.route("/api/dashboard", methods=["GET"])
def api_dashboard():
    db = get_db()
    payload = build_dashboard_payload(db)
    return jsonify(ok=True, data=payload)


@app.route("/api/items", methods=["GET", "POST"])
def api_items():
    db = get_db()
    uid = current_user_id(db)
    if request.method == "GET":
        q = request.args.get("q", "").strip()
        category = request.args.get("category", "").strip()
        status_filter = request.args.get("status", "").strip()
        settings = get_settings(db, uid)
        alert_days = int(settings.get("expiry_alert_days") or 3)
        today_val = date.today()
        sql = "SELECT * FROM items WHERE user_id = ? AND name LIKE ?"
        args = [uid, f"%{q}%"]
        if category:
            sql += " AND category = ?"
            args.append(category)
        sql += " ORDER BY expiry_date ASC, id DESC"
        items = [enrich_item(r, alert_days, today_val) for r in db.execute(sql, args).fetchall()]
        if status_filter:
            items = [i for i in items if i["status"].lower() == status_filter.lower()]
        return jsonify(ok=True, items=items)

    data = _json_body()
    try:
        name = str(data.get("name", "")).strip()
        if not name:
            raise ValueError("Item name is required.")
        category = str(data.get("category") or "Other").strip()
        quantity = float(data.get("quantity", 1))
        if quantity <= 0:
            raise ValueError("Quantity must be greater than zero.")
        unit = str(data.get("unit") or "pcs").strip()
        purchase_date = str(data.get("purchase_date") or date.today().isoformat()).strip()
        expiry_date = str(data.get("expiry_date") or "").strip()
        date.fromisoformat(purchase_date)
        date.fromisoformat(expiry_date)
        use_before_time = str(data.get("use_before_time") or "").strip() or get_use_before_guidance({"category": category})["use_before_time"]
        notes = str(data.get("notes", "")).strip()
    except (ValueError, TypeError) as exc:
        return jsonify(ok=False, error=str(exc) or "Invalid item fields."), 400

    cur = db.execute(
        """INSERT INTO items (user_id, name, category, quantity, unit, purchase_date, expiry_date, use_before_time, notes)
        VALUES (?,?,?,?,?,?,?,?,?)""",
        (uid, name, category, quantity, unit, purchase_date, expiry_date, use_before_time, notes),
    )
    new_id = cur.lastrowid
    log_activity(db, "added", name, category, quantity, unit, f"Use before {expiry_date} {format_use_before_time(use_before_time)}", uid)
    payload = build_dashboard_payload(db, uid)
    db.commit()
    created = next((i for i in payload["items"] if i["id"] == new_id), None)

    return jsonify(ok=True, item=created, dashboard=payload, message=f"Added {name} to inventory.")


@app.route("/api/items/<int:item_id>/quantity", methods=["PATCH", "POST"])
def api_adjust_quantity(item_id):
    data = _json_body()
    db = get_db()
    uid = current_user_id(db)
    row = db.execute("SELECT * FROM items WHERE id = ? AND user_id = ?", (item_id, uid)).fetchone()
    if not row:
        return jsonify(ok=False, error="Item not found."), 404
    orig_qty = float(row["quantity"])
    try:
        if "delta" in data and data["delta"] is not None:
            delta = float(data["delta"])
            if orig_qty <= 0.25 and delta < 0:
                return jsonify(ok=True, quantity=orig_qty, min_reached=True, message="Minimum quantity reached — click ✓ Use to finish this item.")
            new_qty = round(max(0.25, orig_qty + delta), 2)
        else:
            new_qty = round(float(data.get("quantity", orig_qty)), 2)
            if new_qty <= 0:
                return jsonify(ok=False, error="Quantity must be greater than zero."), 400
    except (ValueError, TypeError):
        return jsonify(ok=False, error="Invalid quantity."), 400

    if new_qty == orig_qty:
        return jsonify(ok=True, quantity=orig_qty, min_reached=True)

    db.execute("UPDATE items SET quantity = ? WHERE id = ? AND user_id = ?", (new_qty, item_id, uid))
    log_activity(db, "updated", row["name"], row["category"], new_qty, row["unit"], "Adjusted quantity", uid)
    payload = build_dashboard_payload(db, uid)
    db.commit()
    return jsonify(ok=True, quantity=new_qty, dashboard=payload)


def _apply_item_outcome(item_id, action_type, qty_to_take=None, extra=None):
    db = get_db()
    uid = current_user_id(db)
    row = db.execute("SELECT * FROM items WHERE id = ? AND user_id = ?", (item_id, uid)).fetchone()
    if not row:
        return None, ("Item not found.", 404)
    item = dict(row)
    orig_qty = float(item["quantity"])
    take_qty = orig_qty if qty_to_take is None else float(qty_to_take)
    if take_qty <= 0:
        return None, ("Quantity must be greater than zero.", 400)
    take_qty = min(take_qty, orig_qty)
    remaining = round(orig_qty - take_qty, 2)
    today_iso = date.today().isoformat()

    if remaining <= 0.001:
        db.execute("DELETE FROM items WHERE id = ? AND user_id = ?", (item_id, uid))
        remaining = 0.0
    else:
        db.execute("UPDATE items SET quantity = ? WHERE id = ? AND user_id = ?", (remaining, item_id, uid))

    if action_type == "consumed":
        cur = db.execute(
            """INSERT INTO consumed_logs (user_id, item_name, category, quantity, unit, consumed_date)
            VALUES (?,?,?,?,?,?)""",
            (uid, item["name"], item["category"], take_qty, item["unit"], today_iso),
        )
        log_table = "consumed_logs"
        detail = "Marked as used"
    elif action_type == "donated":
        recipient = (extra or {}).get("recipient", "").strip()
        cur = db.execute(
            """INSERT INTO donations (user_id, item_name, quantity, unit, recipient, status, donation_date)
            VALUES (?,?,?,?,?,?,?)""",
            (uid, item["name"], take_qty, item["unit"], recipient, "Available", today_iso),
        )
        log_table = "donations"
        detail = f"Listed for {recipient or 'donation'}"
    elif action_type == "wasted":
        reason = (extra or {}).get("reason") or "Expired"
        cur = db.execute(
            """INSERT INTO waste_logs (user_id, item_name, category, quantity, unit, reason, logged_date)
            VALUES (?,?,?,?,?,?,?)""",
            (uid, item["name"], item["category"], take_qty, item["unit"], reason, today_iso),
        )
        log_table = "waste_logs"
        detail = f"Reason: {reason}"
    else:
        return None, ("Unsupported action.", 400)

    log_id = cur.lastrowid
    activity_id = log_activity(
        db, action_type, item["name"], item["category"], take_qty, item["unit"], detail, uid
    )
    snapshot = dict(item)
    snapshot["_taken_qty"] = take_qty
    token = uuid.uuid4().hex[:16]
    db.execute("DELETE FROM undo_tokens WHERE datetime(created_at) < datetime('now', '-1 day')")
    db.execute(
        """INSERT INTO undo_tokens (token, user_id, action_type, item_id, item_json, log_table, log_id, activity_id)
        VALUES (?,?,?,?,?,?,?,?)""",
        (token, uid, action_type, item_id, json.dumps(snapshot), log_table, log_id, activity_id),
    )
    payload = build_dashboard_payload(db, uid)
    db.commit()
    return {
        "ok": True,
        "undo_token": token,
        "action_type": action_type,
        "item_id": item_id,
        "item_name": item["name"],
        "quantity": take_qty,
        "remaining": remaining,
        "unit": item["unit"],
        "dashboard": payload,
    }, None


@app.route("/api/items/<int:item_id>/consume", methods=["POST"])
def api_consume_item(item_id):
    data = _json_body()
    qty = data.get("quantity")
    try:
        qty_val = float(qty) if qty is not None and str(qty).strip() != "" else None
    except (ValueError, TypeError):
        return jsonify(ok=False, error="Invalid quantity."), 400
    result, err = _apply_item_outcome(item_id, "consumed", qty_val)
    if err:
        return jsonify(ok=False, error=err[0]), err[1]
    result["message"] = f"Marked {result['item_name']} as used."
    return jsonify(result)


@app.route("/api/items/<int:item_id>/donate", methods=["POST"])
def api_donate_item(item_id):
    data = _json_body()
    qty = data.get("quantity")
    try:
        qty_val = float(qty) if qty is not None and str(qty).strip() != "" else None
    except (ValueError, TypeError):
        return jsonify(ok=False, error="Invalid quantity."), 400
    result, err = _apply_item_outcome(
        item_id, "donated", qty_val, {"recipient": str(data.get("recipient", ""))}
    )
    if err:
        return jsonify(ok=False, error=err[0]), err[1]
    result["message"] = f"Moved {result['item_name']} to surplus donations."
    return jsonify(result)


@app.route("/api/items/<int:item_id>/waste", methods=["POST"])
def api_waste_item(item_id):
    data = _json_body()
    qty = data.get("quantity")
    try:
        qty_val = float(qty) if qty is not None and str(qty).strip() != "" else None
    except (ValueError, TypeError):
        return jsonify(ok=False, error="Invalid quantity."), 400
    result, err = _apply_item_outcome(
        item_id, "wasted", qty_val, {"reason": str(data.get("reason") or "Expired")}
    )
    if err:
        return jsonify(ok=False, error=err[0]), err[1]
    result["message"] = f"Logged {result['item_name']} in waste analytics."
    return jsonify(result)


@app.route("/api/activity/undo", methods=["POST"])
def api_undo_action():
    data = _json_body()
    token = str(data.get("undo_token", "")).strip()
    if not token:
        return jsonify(ok=False, error="Missing undo token."), 400

    db = get_db()
    uid = current_user_id(db)
    row = db.execute("SELECT * FROM undo_tokens WHERE token = ? AND user_id = ?", (token, uid)).fetchone()
    if not row:
        return jsonify(ok=False, error="Undo action expired or already applied."), 404

    item = json.loads(row["item_json"])
    taken_qty = float(item.get("_taken_qty", item["quantity"]))
    existing = db.execute("SELECT * FROM items WHERE id = ? AND user_id = ?", (item["id"], uid)).fetchone()
    if existing:
        restored_qty = round(float(existing["quantity"]) + taken_qty, 2)
        db.execute("UPDATE items SET quantity = ? WHERE id = ? AND user_id = ?", (restored_qty, item["id"], uid))
    else:
        db.execute(
            """INSERT INTO items (id, user_id, name, category, quantity, unit, purchase_date, expiry_date, use_before_time, notes, created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
            (
                item["id"],
                uid,
                item["name"],
                item["category"],
                taken_qty,
                item["unit"],
                item["purchase_date"],
                item["expiry_date"],
                item.get("use_before_time") or "20:00",
                item.get("notes", ""),
                item.get("created_at"),
            ),
        )

    if row["log_table"] in ("consumed_logs", "donations", "waste_logs"):
        db.execute(f"DELETE FROM {row['log_table']} WHERE id = ? AND user_id = ?", (row["log_id"], uid))
    db.execute("DELETE FROM activity_logs WHERE id = ? AND user_id = ?", (row["activity_id"], uid))
    db.execute("DELETE FROM undo_tokens WHERE token = ? AND user_id = ?", (token, uid))
    payload = build_dashboard_payload(db, uid)
    db.commit()

    return jsonify(ok=True, message=f"Restored {item['name']} to inventory.", dashboard=payload)


@app.route("/api/settings", methods=["GET", "POST"])
def api_settings():
    db = get_db()
    uid = current_user_id(db)
    if request.method == "GET":
        return jsonify(ok=True, settings=get_settings(db, uid))

    data = _json_body()
    try:
        weekly_goal = float(data.get("weekly_save_goal", 10))
        alert_days = int(data.get("expiry_alert_days", 3))
        if weekly_goal <= 0 or alert_days < 1 or alert_days > 30:
            raise ValueError
        household_name = str(data.get("household_name", "My Kitchen")).strip() or "My Kitchen"
        area = str(data.get("area", "Bangalore (Central / MG Road)")).strip() or "Bangalore (Central / MG Road)"
        account_type = str(data.get("account_type", "Household")).strip() or "Household"
        if account_type not in ("Household", "Restaurant", "Shopping Mart"):
            account_type = "Household"
    except (ValueError, TypeError):
        return jsonify(ok=False, error="Please provide valid goal and alert threshold values."), 400

    lat, lng = resolve_area_coords(area, USER_LAT, USER_LNG)
    db.execute(
        """INSERT INTO user_settings (user_id, weekly_save_goal, expiry_alert_days, household_name, area, account_type, lat, lng, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET
            weekly_save_goal = excluded.weekly_save_goal,
            expiry_alert_days = excluded.expiry_alert_days,
            household_name = excluded.household_name,
            area = excluded.area,
            account_type = excluded.account_type,
            lat = excluded.lat,
            lng = excluded.lng,
            updated_at = CURRENT_TIMESTAMP""",
        (uid, weekly_goal, alert_days, household_name, area, account_type, lat, lng),
    )
    log_activity(db, "goal_updated", household_name, "Other", weekly_goal, "units", f"{account_type} · {area} · {alert_days}d alert", uid)
    payload = build_dashboard_payload(db, uid)
    db.commit()
    return jsonify(ok=True, message="Preferences & Bangalore location updated.", dashboard=payload)


@app.route("/api/waste/<int:waste_id>/delete", methods=["POST"])
def api_delete_waste(waste_id):
    db = get_db()
    uid = current_user_id(db)
    row = db.execute("SELECT * FROM waste_logs WHERE id = ? AND user_id = ?", (waste_id, uid)).fetchone()
    if not row:
        return jsonify(ok=False, error="Waste record not found."), 404
    db.execute("DELETE FROM waste_logs WHERE id = ? AND user_id = ?", (waste_id, uid))
    db.commit()
    if request.is_json:
        return jsonify(ok=True, message="Waste record removed.")
    flash("Waste record removed.", "success")
    return redirect(url_for("analytics"))


@app.route("/api/ngos", methods=["GET", "POST"])
def api_ngos():
    db = get_db()
    uid = current_user_id(db)
    if request.method == "GET":
        return jsonify(ok=True, ngos=get_ngos_with_distance(db, uid))

    data = _json_body()
    try:
        name = str(data.get("name", "")).strip()
        email = str(data.get("email", "")).strip()
        if not name or not email:
            raise ValueError("Name and email are required.")
        phone = str(data.get("phone", "")).strip()
        area = str(data.get("area", "Bangalore")).strip()
        default_lat, default_lng = resolve_area_coords(area, USER_LAT, USER_LNG)
        lat = float(data.get("lat") or default_lat)
        lng = float(data.get("lng") or default_lng)
        accepted_types = str(data.get("accepted_types", "Fresh produce, Cooked meals, Groceries")).strip()
        pickup_hours = str(data.get("pickup_hours", "8:00 AM - 9:30 PM")).strip()
        notes = str(data.get("notes", "")).strip()
    except (ValueError, TypeError) as exc:
        return jsonify(ok=False, error=str(exc) or "Invalid NGO details."), 400

    db.execute(
        """INSERT INTO ngos (name, email, phone, area, lat, lng, accepted_types, pickup_hours, notes)
        VALUES (?,?,?,?,?,?,?,?,?)""",
        (name, email, phone, area, lat, lng, accepted_types, pickup_hours, notes),
    )
    ngos = get_ngos_with_distance(db, uid)
    db.commit()
    if request.is_json:
        return jsonify(ok=True, ngos=ngos, message=f"Added {name} to Bangalore partner NGOs.")
    flash(f"Added {name} to Bangalore partner NGOs.", "success")
    return redirect(url_for("donations"))


@app.route("/api/surplus", methods=["GET", "POST"])
def api_surplus():
    db = get_db()
    uid = current_user_id(db)
    if request.method == "GET":
        return jsonify(ok=True, listings=get_surplus_listings(db, uid))

    data = _json_body()
    try:
        business_name = str(data.get("business_name", "")).strip()
        item_name = str(data.get("item_name", "")).strip()
        qty = float(data.get("quantity", 1))
        if not business_name or not item_name or qty <= 0:
            raise ValueError("Business name, item name, and positive quantity are required.")
        business_type = str(data.get("business_type", "Restaurant")).strip() or "Restaurant"
        area = str(data.get("area", "Koramangala")).strip() or "Koramangala"
        category = str(data.get("category", "Cooked Meals")).strip() or "Cooked Meals"
        unit = str(data.get("unit", "portions")).strip() or "portions"
        use_before_date = str(data.get("use_before_date") or date.today().isoformat()).strip()
        date.fromisoformat(use_before_date)
        use_before_time = str(data.get("use_before_time") or "21:30").strip()
        dietary_tags = str(data.get("dietary_tags", "")).strip()
        pickup_notes = str(data.get("pickup_notes", "")).strip()
        contact_phone = str(data.get("contact_phone", "")).strip()
        matched_ngo = str(data.get("matched_ngo", "")).strip()
        lat, lng = resolve_area_coords(area, USER_LAT, USER_LNG)
    except (ValueError, TypeError) as exc:
        return jsonify(ok=False, error=str(exc) or "Invalid surplus listing."), 400

    cur = db.execute(
        """INSERT INTO surplus_listings
        (user_id, business_name, business_type, area, lat, lng, item_name, category, quantity, unit,
         use_before_date, use_before_time, dietary_tags, pickup_notes, contact_phone, matched_ngo, status)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            uid, business_name, business_type, area, lat, lng, item_name, category, qty, unit,
            use_before_date, use_before_time, dietary_tags, pickup_notes, contact_phone, matched_ngo, "Available",
        ),
    )
    log_activity(db, "donated", f"{business_name}: {item_name}", category, qty, unit, f"Surplus Hub ({area})", uid)
    db.commit()
    return jsonify(ok=True, id=cur.lastrowid, listings=get_surplus_listings(db, uid), message=f"Listed surplus from {business_name}!")


@app.route("/api/surplus/<int:listing_id>/claim", methods=["POST"])
def api_surplus_claim(listing_id):
    db = get_db()
    uid = current_user_id(db)
    data = _json_body()
    ngo_name = str(data.get("ngo_name", "")).strip()
    row = db.execute("SELECT * FROM surplus_listings WHERE id = ?", (listing_id,)).fetchone()
    if not row:
        return jsonify(ok=False, error="Surplus listing not found."), 404
    new_ngo = ngo_name or row["matched_ngo"] or "Community Volunteer"
    db.execute("UPDATE surplus_listings SET status = 'Claimed', matched_ngo = ? WHERE id = ?", (new_ngo, listing_id))
    log_activity(db, "donated", row["item_name"], row["category"], row["quantity"], row["unit"], f"Claimed by {new_ngo}", uid)
    db.commit()
    return jsonify(ok=True, status="Claimed", matched_ngo=new_ngo, message=f"Marked as claimed for pickup by {new_ngo}.")


@app.route("/api/surplus/<int:listing_id>/rescue", methods=["POST"])
def api_surplus_rescue(listing_id):
    db = get_db()
    uid = current_user_id(db)
    row = db.execute("SELECT * FROM surplus_listings WHERE id = ?", (listing_id,)).fetchone()
    if not row:
        return jsonify(ok=False, error="Surplus listing not found."), 404
    db.execute("UPDATE surplus_listings SET status = 'Rescued' WHERE id = ?", (listing_id,))
    db.execute(
        """INSERT INTO donations (user_id, item_name, quantity, unit, recipient, status, donation_date)
        VALUES (?,?,?,?,?,?,?)""",
        (uid, f"{row['business_name']}: {row['item_name']}", row["quantity"], row["unit"], row["matched_ngo"] or "NGO Pickup", "Donated", date.today().isoformat()),
    )
    log_activity(db, "donated", row["item_name"], row["category"], row["quantity"], row["unit"], f"Rescued from {row['business_name']}", uid)
    db.commit()
    return jsonify(ok=True, status="Rescued", message=f"Rescued {row['quantity']:g} {row['unit']} from {row['business_name']}!")


@app.route("/api/items/<int:item_id>/publish-surplus", methods=["POST"])
def api_publish_item_surplus(item_id):
    db = get_db()
    uid = current_user_id(db)
    settings = get_settings(db, uid)
    row = db.execute("SELECT * FROM items WHERE id = ? AND user_id = ?", (item_id, uid)).fetchone()
    if not row:
        return jsonify(ok=False, error="Inventory item not found."), 404
    item = dict(row)
    btype = settings.get("account_type") or "Household"
    if btype not in ("Restaurant", "Shopping Mart"):
        btype = "Community Kitchen"
    area = settings.get("area") or "Bangalore (Central / MG Road)"
    lat, lng = resolve_area_coords(area, USER_LAT, USER_LNG)
    ngos = get_ngos_with_distance(db, uid)
    nearest_ngo = ngos[0]["name"] if ngos else ""
    db.execute(
        """INSERT INTO surplus_listings
        (user_id, business_name, business_type, area, lat, lng, item_name, category, quantity, unit,
         use_before_date, use_before_time, dietary_tags, pickup_notes, contact_phone, matched_ngo, status)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            uid,
            settings.get("household_name") or "My Kitchen",
            btype,
            area.split("(")[0].strip(),
            lat,
            lng,
            item["name"],
            item["category"],
            item["quantity"],
            item["unit"],
            item["expiry_date"],
            item.get("use_before_time") or "20:00",
            item.get("notes") or "Published from inventory",
            "Ready for pickup before cutoff",
            "",
            nearest_ngo,
            "Available",
        ),
    )
    log_activity(db, "donated", item["name"], item["category"], item["quantity"], item["unit"], "Published to Surplus Hub", uid)
    db.commit()
    return jsonify(ok=True, message=f"Published {item['name']} to the Restaurants & Marts Surplus Hub!")


@app.route("/api/recipes", methods=["GET"])
def api_recipes():
    db = get_db()
    uid = current_user_id(db)
    settings = get_settings(db, uid)
    alert_days = int(settings.get("expiry_alert_days") or 3)
    today_val = date.today()
    items = [enrich_item(r, alert_days, today_val) for r in db.execute("SELECT * FROM items WHERE user_id = ? ORDER BY expiry_date ASC", (uid,)).fetchall()]
    meal_type = request.args.get("meal_type", "").strip().lower() or None
    dietary = request.args.get("dietary", "").strip().lower() or None
    recipes = suggest_smart_recipes(items, limit=6, dietary=dietary, meal_type=meal_type)
    return jsonify(ok=True, recipes=recipes, item_count=len(items))


@app.route("/api/agent/status", methods=["GET"])
def api_agent_status():
    db = get_db()
    uid = current_user_id(db)
    sage = sync_sage_reminders(db, user_id=uid)
    history = [
        dict(r)
        for r in db.execute("SELECT * FROM agent_messages WHERE user_id = ? ORDER BY id DESC LIMIT 20", (uid,)).fetchall()
    ][::-1]
    db.commit()
    sage["history"] = history
    return jsonify(ok=True, agent=sage)


@app.route("/api/agent/reminders/<int:reminder_id>/dismiss", methods=["POST"])
def api_agent_dismiss(reminder_id):
    db = get_db()
    uid = current_user_id(db)
    db.execute("UPDATE agent_reminders SET is_dismissed = 1, is_read = 1 WHERE id = ? AND user_id = ?", (reminder_id, uid))
    sage = sync_sage_reminders(db, user_id=uid)
    db.commit()
    return jsonify(ok=True, agent=sage)


@app.route("/api/agent/reminders/read-all", methods=["POST"])
def api_agent_read_all():
    db = get_db()
    uid = current_user_id(db)
    db.execute("UPDATE agent_reminders SET is_read = 1 WHERE user_id = ? AND is_dismissed = 0", (uid,))
    sage = sync_sage_reminders(db, user_id=uid)
    db.commit()
    return jsonify(ok=True, agent=sage)


@app.route("/api/agent/chat", methods=["POST"])
@app.route("/api/assistant", methods=["POST"])
def api_assistant():
    data = _json_body()
    question = str(data.get("question", "")).strip()
    if not question:
        return jsonify(ok=False, error="Please ask a question."), 400
    db = get_db()
    uid = current_user_id(db)
    settings = get_settings(db, uid)
    alert_days = int(settings.get("expiry_alert_days") or 3)
    today_val = date.today()
    detailed = [enrich_item(r, alert_days, today_val) for r in db.execute("SELECT * FROM items WHERE user_id = ? ORDER BY expiry_date ASC", (uid,)).fetchall()]
    waste_rows = db.execute(
        "SELECT category, SUM(quantity) AS total FROM waste_logs WHERE user_id = ? GROUP BY category ORDER BY total DESC",
        (uid,),
    ).fetchall()
    ngos = get_ngos_with_distance(db, uid)
    surplus_listings = get_surplus_listings(db, uid, status_filter="Available")
    answer = ask_sage_agent(question, detailed, waste_rows, settings, ngos=ngos, surplus_listings=surplus_listings)
    db.execute("INSERT INTO agent_messages (user_id, role, content) VALUES (?, ?, ?)", (uid, "user", question))
    db.execute("INSERT INTO agent_messages (user_id, role, content) VALUES (?, ?, ?)", (uid, "agent", answer))
    db.commit()
    return jsonify(ok=True, agent=SAGE_NAME, question=question, answer=answer)


@app.route("/api/agent/clear", methods=["POST"])
def api_agent_clear():
    db = get_db()
    uid = current_user_id(db)
    db.execute("DELETE FROM agent_messages WHERE user_id = ?", (uid,))
    db.commit()
    return jsonify(ok=True, message="Cleared Sage conversation history.")


init_db()
init_extra()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    app.run(
        host="0.0.0.0",
        port=port,
        debug=os.environ.get("FLASK_DEBUG", "0") == "1",
        threaded=True,
    )
