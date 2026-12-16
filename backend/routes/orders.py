from fastapi import APIRouter, HTTPException, Query, UploadFile, File
from pydantic import BaseModel
from typing import List, Optional
from database import get_db
from datetime import datetime, date, timezone, timedelta
import json
import os
import shutil
import uuid
import time
import threading
from routes.whatsapp import dispatch_via_gateway_if_configured, clean_phone_number

router = APIRouter(prefix="/api/orders", tags=["Orders"])

# ========================================================
# WORKING HOURS ENGINE (أوقات الدوام: من 1:00 ظهراً حتى 11:00 مساءً بتوقيت السعودية)
# ========================================================
KSA_TZ = timezone(timedelta(hours=3))
WORK_SHIFT_START_HOUR = 13  # 1:00 PM KSA (10:00 AM UTC)
WORK_SHIFT_END_HOUR = 23    # 11:00 PM KSA (08:00 PM UTC)

_DEFERRED_RELEASE_LOCK = threading.Lock()
_REMINDER_24H_LOCK = threading.Lock()
_LAST_DEFERRED_CHECK_TS = 0.0

def get_ksa_now(now_utc: Optional[datetime] = None) -> datetime:
    dt = now_utc or datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(KSA_TZ)

def is_within_working_hours(now_utc: Optional[datetime] = None) -> bool:
    ksa_dt = get_ksa_now(now_utc)
    return WORK_SHIFT_START_HOUR <= ksa_dt.hour < WORK_SHIFT_END_HOUR

def get_next_shift_start_utc(now_utc: Optional[datetime] = None) -> datetime:
    dt = now_utc or datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    ksa_dt = dt.astimezone(KSA_TZ)
    if WORK_SHIFT_START_HOUR <= ksa_dt.hour < WORK_SHIFT_END_HOUR:
        return dt
    if ksa_dt.hour < WORK_SHIFT_START_HOUR:
        shift_ksa = ksa_dt.replace(hour=WORK_SHIFT_START_HOUR, minute=0, second=0, microsecond=0)
    else:
        next_day = ksa_dt + timedelta(days=1)
        shift_ksa = next_day.replace(hour=WORK_SHIFT_START_HOUR, minute=0, second=0, microsecond=0)
    return shift_ksa.astimezone(timezone.utc)

def format_shift_start_ar(shift_utc: datetime, now_utc: Optional[datetime] = None) -> str:
    ksa_now = get_ksa_now(now_utc)
    if shift_utc.tzinfo is None:
        shift_utc = shift_utc.replace(tzinfo=timezone.utc)
    ksa_target = shift_utc.astimezone(KSA_TZ)
    if ksa_target.date() == ksa_now.date():
        return "اليوم الساعة 1:00 ظهراً"
    if ksa_target.date() == (ksa_now + timedelta(days=1)).date():
        return "غداً الساعة 1:00 ظهراً"
    return f"{ksa_target.strftime('%Y-%m-%d')} الساعة 1:00 ظهراً"

def working_seconds_between(start_utc: datetime, end_utc: datetime) -> float:
    if not start_utc or not end_utc:
        return 0.0
    if start_utc.tzinfo is None:
        start_utc = start_utc.replace(tzinfo=timezone.utc)
    if end_utc.tzinfo is None:
        end_utc = end_utc.replace(tzinfo=timezone.utc)
    if end_utc <= start_utc:
        return 0.0
    start_ksa = start_utc.astimezone(KSA_TZ)
    end_ksa = end_utc.astimezone(KSA_TZ)
    total_sec = 0.0
    cur_date = start_ksa.date()
    end_date = end_ksa.date()
    max_days = 14
    days_checked = 0
    while cur_date <= end_date and days_checked < max_days:
        shift_start = datetime(cur_date.year, cur_date.month, cur_date.day, WORK_SHIFT_START_HOUR, 0, 0, tzinfo=KSA_TZ)
        shift_end = datetime(cur_date.year, cur_date.month, cur_date.day, WORK_SHIFT_END_HOUR, 0, 0, tzinfo=KSA_TZ)
        ov_start = max(start_ksa, shift_start)
        ov_end = min(end_ksa, shift_end)
        if ov_end > ov_start:
            total_sec += (ov_end - ov_start).total_seconds()
        cur_date += timedelta(days=1)
        days_checked += 1
    return total_sec

def build_florist_dispatch_message(order_data: dict, florist_name: str, items_list: list, is_shift_release: bool = False) -> str:
    items_summary = " + ".join([
        f"{it['quantity']}x {it['product_name']}" if isinstance(it, dict) else f"{it.quantity}x {it.product_name}"
        for it in items_list
    ]) if items_list else "تنسيق ورد"
    flower_colors_text = order_data.get("flower_colors") or "تنسيق قياسي أنيق"
    card_text = order_data.get("card_message") or "بدون كرت إهداء"
    slot_text = order_data.get("delivery_time_slot") or "مسائي (4ع - 8م)"
    clean_slot = slot_text.strip()
    if clean_slot.startswith("(") and clean_slot.endswith(")"):
        clean_slot = clean_slot[1:-1].strip()
    notes_text = order_data.get("notes") or "تنسيق قياسي أنيق"

    ref_imgs = order_data.get("reference_images") or []
    if isinstance(ref_imgs, str):
        try:
            ref_imgs = json.loads(ref_imgs)
        except Exception:
            ref_imgs = [ref_imgs] if ref_imgs else []
    ref_count = len(ref_imgs)
    if ref_count > 1:
        ref_text = f"مرفق {ref_count} صور مرجعية في السيستم افتح تفاصيل الطلب لمطابقتها!"
    elif order_data.get("reference_image") or ref_count == 1:
        ref_text = "مرفقة في السيستم افتح تفاصيل الطلب لمطابقتها!"
    else:
        ref_text = "بدون صورة (تنسيق نبت القياسي)"

    event_info = ""
    if (order_data.get("order_type") == "large_event") or order_data.get("event_name"):
        event_info = f"• ✨ تصنيف الطلبية: طلب خاص ({order_data.get('event_name') or 'مناسبة خاصة'})\n"
        if order_data.get("event_venue"):
            event_info += f"• 📍 موقع الفعالية/القاعة: {order_data.get('event_venue')}\n"

    header_line = "🌸 مهمة تنسيق ورد جديد (بداية أوقات العمل 1:00 ظهراً)" if is_shift_release else "🌸 مهمة تنسيق ورد جديد"
    return (
        f"{header_line}\n"
        f"مرحباً يا فنان {florist_name}\n"
        f"تم إسناد طلب جديد إليك من الإدارة للتجهيز:\n"
        f"• رقم الطلب: #{order_data.get('order_number')}\n"
        f"{event_info}"
        f"• تفاصيل الطلب: {items_summary}\n"
        f"• 🎨 ألوان الورد والتغليف: {flower_colors_text}\n"
        f"• كرت الإهداء: \"{card_text}\"\n"
        f"• موعد التسليم: {order_data.get('delivery_date')} \n"
        f"• وقت التسليم({clean_slot})\n"
        f"• ملاحظات التجهيز: {notes_text}\n"
        f"• 📸 صور مرجعية: {ref_text}\n\n"
        f"شد حيلك وأبدأ التجهيز وأكد لنا إذا جهز! 💐"
    )

def release_deferred_shift_orders(now_utc: Optional[datetime] = None):
    """
    Releases orders that arrived outside working hours (11:00 PM - 1:00 PM KSA)
    as soon as working hours begin (1:00 PM KSA), notifying the assigned florist
    and starting the SLA countdown fresh.
    """
    now_dt = now_utc or datetime.now(timezone.utc)
    if now_dt.tzinfo is None:
        now_dt = now_dt.replace(tzinfo=timezone.utc)
    if not is_within_working_hours(now_dt):
        return []

    now_utc_str = now_dt.strftime("%Y-%m-%d %H:%M:%S")
    today_ksa = get_ksa_now(now_dt).strftime("%Y-%m-%d")

    released_actions = []
    messages_to_dispatch = []

    with _DEFERRED_RELEASE_LOCK:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT o.*, e.name as current_florist_name, e.phone as current_florist_phone
            FROM orders o
            JOIN employees e ON o.florist_id = e.id
            WHERE o.status = 'new'
              AND o.acceptance_status = 'deferred_to_shift'
              AND o.florist_id IS NOT NULL
              AND (o.florist_notify_at IS NULL OR o.florist_notify_at <= ?)
        """, (now_utc_str,))
        rows = cursor.fetchall()

        for row in rows:
            ord_dict = dict(row)
            order_id = ord_dict["id"]
            deliv_date = ord_dict.get("delivery_date") or ""
            new_acceptance = "scheduled" if (deliv_date and deliv_date > today_ksa) else "pending"

            cursor.execute("""
                UPDATE orders
                SET acceptance_status = ?,
                    florist_assigned_at = ?,
                    florist_notify_at = NULL,
                    florist_reminder_count = 0,
                    florist_reminded_at = NULL,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND acceptance_status = 'deferred_to_shift'
            """, (new_acceptance, now_utc_str, order_id))

            if cursor.rowcount == 0:
                continue

            cursor.execute("SELECT product_name, quantity FROM order_items WHERE order_id = ?", (order_id,))
            o_items = [dict(it) for it in cursor.fetchall()]

            florist_name = ord_dict.get("current_florist_name") or "المنسق"
            florist_phone = ord_dict.get("current_florist_phone")
            florist_msg = build_florist_dispatch_message(ord_dict, florist_name, o_items, is_shift_release=True)

            if florist_phone:
                cursor.execute("""
                    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
                    VALUES (?, ?, 'outbound', 'florist_alert', ?, 'delivered', ?)
                """, (florist_phone, florist_name, florist_msg, order_id))
                messages_to_dispatch.append((florist_phone, florist_msg))

            released_actions.append({
                "order_id": order_id,
                "order_number": ord_dict.get("order_number"),
                "action": "released_at_shift_start",
                "florist": florist_name
            })

        if released_actions:
            conn.commit()
        conn.close()

    for phone, msg in messages_to_dispatch:
        try:
            dispatch_via_gateway_if_configured(phone, msg)
        except Exception as e:
            print(f"[Shift Release WhatsApp Error]: {e}")

    if released_actions:
        try:
            from routes.dashboard import _DASH_CACHE
            _DASH_CACHE.clear()
        except Exception:
            pass

    return released_actions

def build_florist_24h_reminder_message(order_data: dict, florist_name: str, items_list: list) -> str:
    items_summary = " + ".join([
        f"{it['quantity']}x {it['product_name']}" if isinstance(it, dict) else f"{it.quantity}x {it.product_name}"
        for it in items_list
    ]) if items_list else "تنسيق ورد"
    flower_colors_text = order_data.get("flower_colors") or "تنسيق قياسي أنيق"
    card_text = order_data.get("card_message") or "بدون كرت إهداء"
    slot_text = order_data.get("delivery_time_slot") or "مسائي (4ع - 8م)"
    clean_slot = slot_text.strip()
    if clean_slot.startswith("(") and clean_slot.endswith(")"):
        clean_slot = clean_slot[1:-1].strip()
    notes_text = order_data.get("notes") or "تنسيق قياسي أنيق"

    ref_imgs = order_data.get("reference_images") or []
    if isinstance(ref_imgs, str):
        try:
            ref_imgs = json.loads(ref_imgs)
        except Exception:
            ref_imgs = [ref_imgs] if ref_imgs else []
    ref_count = len(ref_imgs)
    if ref_count > 1:
        ref_text = f"مرفق {ref_count} صور مرجعية في السيستم افتح تفاصيل الطلب لمطابقتها!"
    elif order_data.get("reference_image") or ref_count == 1:
        ref_text = "مرفقة في السيستم افتح تفاصيل الطلب لمطابقتها!"
    else:
        ref_text = "بدون صورة (تنسيق نبت القياسي)"

    event_info = ""
    if (order_data.get("order_type") == "large_event") or order_data.get("event_name"):
        event_info = f"• ✨ تصنيف الطلبية: طلب خاص ({order_data.get('event_name') or 'مناسبة خاصة'})\n"
        if order_data.get("event_venue"):
            event_info += f"• 📍 موقع الفعالية/القاعة: {order_data.get('event_venue')}\n"

    return (
        f"⏰ تذكير بطلب مجدول (متبقي 24 ساعة على الموعد) 🌸\n"
        f"مرحباً يا فنان {florist_name}\n"
        f"نذكّرك بأن لديك طلب مجدول موعد تسليمه غداً:\n"
        f"• رقم الطلب: #{order_data.get('order_number')}\n"
        f"{event_info}"
        f"• تفاصيل الطلب: {items_summary}\n"
        f"• 🎨 ألوان الورد والتغليف: {flower_colors_text}\n"
        f"• كرت الإهداء: \"{card_text}\"\n"
        f"• موعد التسليم: غداً {order_data.get('delivery_date')} ({clean_slot})\n"
        f"• ملاحظات التجهيز: {notes_text}\n"
        f"• 📸 صور مرجعية: {ref_text}\n\n"
        f"يرجى الاستعداد وتجهيز الورد والمواد اللازمة ليكون جاهزاً بوقته! 💐✨"
    )

def send_upcoming_24h_florist_reminders(now_utc: Optional[datetime] = None):
    """
    Sends a one-time WhatsApp reminder to the assigned florist 24 hours before
    a future/scheduled order's delivery_date (i.e. on the day before delivery,
    during working hours 1:00 PM - 11:00 PM KSA).
    Only applies to orders created/assigned prior to today so freshly created
    next-day orders don't receive an immediate duplicate message.
    """
    now_dt = now_utc or datetime.now(timezone.utc)
    if now_dt.tzinfo is None:
        now_dt = now_dt.replace(tzinfo=timezone.utc)
    if not is_within_working_hours(now_dt):
        return []

    ksa_now = get_ksa_now(now_dt)
    today_ksa = ksa_now.strftime("%Y-%m-%d")
    tomorrow_ksa = (ksa_now + timedelta(days=1)).strftime("%Y-%m-%d")
    now_utc_str = now_dt.strftime("%Y-%m-%d %H:%M:%S")

    reminded_actions = []
    messages_to_dispatch = []

    with _REMINDER_24H_LOCK:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT o.*, e.name as current_florist_name, e.phone as current_florist_phone
            FROM orders o
            JOIN employees e ON o.florist_id = e.id
            WHERE o.status IN ('new', 'preparing')
              AND o.florist_id IS NOT NULL
              AND COALESCE(o.acceptance_status, '') != 'deferred_to_shift'
              AND o.florist_24h_reminded_at IS NULL
              AND o.delivery_date = ?
        """, (tomorrow_ksa,))
        rows = cursor.fetchall()

        for row in rows:
            ord_dict = dict(row)
            order_id = ord_dict["id"]

            # Skip if this order was created/assigned today (florist already just got the dispatch today)
            ref_time_str = ord_dict.get("florist_assigned_at") or ord_dict.get("received_at") or ord_dict.get("created_at")
            ref_dt = parse_db_utc(ref_time_str)
            if ref_dt and get_ksa_now(ref_dt).strftime("%Y-%m-%d") >= today_ksa:
                continue

            cursor.execute("""
                UPDATE orders
                SET florist_24h_reminded_at = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND florist_24h_reminded_at IS NULL
            """, (now_utc_str, order_id))
            if cursor.rowcount == 0:
                continue

            cursor.execute("SELECT product_name, quantity FROM order_items WHERE order_id = ?", (order_id,))
            o_items = [dict(it) for it in cursor.fetchall()]

            florist_name = ord_dict.get("current_florist_name") or "المنسق"
            florist_phone = ord_dict.get("current_florist_phone")
            reminder_msg = build_florist_24h_reminder_message(ord_dict, florist_name, o_items)

            if florist_phone:
                cursor.execute("""
                    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
                    VALUES (?, ?, 'outbound', 'florist_alert', ?, 'delivered', ?)
                """, (florist_phone, florist_name, reminder_msg, order_id))
                messages_to_dispatch.append((florist_phone, reminder_msg))

            reminded_actions.append({
                "order_id": order_id,
                "order_number": ord_dict.get("order_number"),
                "action": "24h_reminder_sent",
                "florist": florist_name
            })

        if reminded_actions:
            conn.commit()
        conn.close()

    for phone, msg in messages_to_dispatch:
        try:
            dispatch_via_gateway_if_configured(phone, msg)
        except Exception as e:
            print(f"[24h Florist Reminder WhatsApp Error]: {e}")

    return reminded_actions

def maybe_release_deferred_orders():
    global _LAST_DEFERRED_CHECK_TS
    if not is_within_working_hours():
        return
    now_ts = time.time()
    if now_ts - _LAST_DEFERRED_CHECK_TS < 15.0:
        return
    _LAST_DEFERRED_CHECK_TS = now_ts
    try:
        release_deferred_shift_orders()
    except Exception as e:
        print(f"[Deferred Shift Release Error]: {e}")
    try:
        send_upcoming_24h_florist_reminders()
    except Exception as e:
        print(f"[24h Florist Reminder Error]: {e}")

class OrderItemSchema(BaseModel):
    product_id: Optional[int] = None
    product_name: str
    quantity: int = 1
    unit_price: float

class OrderCreateSchema(BaseModel):
    customer_id: Optional[int] = None
    customer_name: str
    customer_phone: str
    recipient_name: Optional[str] = None
    recipient_phone: Optional[str] = None
    recipient_address: Optional[str] = None
    location_url: Optional[str] = None
    card_message: Optional[str] = None
    reference_image: Optional[str] = None
    reference_images: Optional[List[str]] = []
    order_type: Optional[str] = "regular" # regular, large_event
    event_name: Optional[str] = None
    event_venue: Optional[str] = None
    event_coordinator_contact: Optional[str] = None
    flower_colors: Optional[str] = None
    delivery_date: str
    delivery_time_slot: Optional[str] = None
    driver_id: Optional[int] = None
    florist_id: Optional[int] = None
    created_by: Optional[str] = "المدير (Admin)"
    delivery_fee: float = 35.0
    discount: float = 0.0
    payment_status: str = "unpaid" # paid, unpaid, partial
    paid_amount: Optional[float] = 0.0
    payment_method: str = "pos" # cash, pos, transfer, stc_pay, online
    notes: Optional[str] = None
    items: List[OrderItemSchema]



class OrderStatusUpdateSchema(BaseModel):
    status: str # new, preparing, ready, out_for_delivery, delivered, cancelled

class OrderAcceptSchema(BaseModel):
    florist_id: Optional[int] = None
    florist_name: Optional[str] = None

class OrderRejectSchema(BaseModel):
    florist_id: Optional[int] = None
    florist_name: Optional[str] = None
    reason: Optional[str] = "المنسق مشغول بطلبات أخرى حالياً"

class OrderCompleteWorkSchema(BaseModel):
    completed_image: str
    florist_id: Optional[int] = None
    florist_name: Optional[str] = None
    materials_used: Optional[List[dict]] = []
    materials_notes: Optional[str] = None

class OrderApproveSchema(BaseModel):
    approved_by: str = "فيصل (الآدمن)" # or نادر (المدير)
    action: str = "approve" # approve or request_revision
    notes: Optional[str] = None

class AssignDriverSchema(BaseModel):
    driver_id: int

class AssignFloristSchema(BaseModel):
    florist_id: int

@router.post("/upload-reference")
async def upload_reference_image(file: UploadFile = File(...)):
    """
    Upload customer reference design image for florist
    """
    filename = file.filename or "reference.jpg"
    ext = os.path.splitext(filename)[1].lower()
    if ext not in [".jpg", ".jpeg", ".png", ".webp", ".gif"]:
        ext = ".jpg"
    
    unique_name = f"ref_{uuid.uuid4().hex[:12]}{ext}"
    uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "static", "uploads", "orders")
    os.makedirs(uploads_dir, exist_ok=True)
    target_path = os.path.join(uploads_dir, unique_name)
    
    with open(target_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    return {
        "success": True,
        "image_url": f"/static/uploads/orders/{unique_name}",
        "filename": unique_name
    }

@router.post("/upload-multiple-references")
async def upload_multiple_reference_images(files: List[UploadFile] = File(...)):
    """
    Upload multiple customer reference design images
    """
    uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "static", "uploads", "orders")
    os.makedirs(uploads_dir, exist_ok=True)
    urls = []
    for file in files:
        filename = file.filename or "reference.jpg"
        ext = os.path.splitext(filename)[1].lower()
        if ext not in [".jpg", ".jpeg", ".png", ".webp", ".gif"]:
            ext = ".jpg"
        unique_name = f"ref_{uuid.uuid4().hex[:12]}{ext}"
        target_path = os.path.join(uploads_dir, unique_name)
        with open(target_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        urls.append(f"/static/uploads/orders/{unique_name}")
    return {
        "success": True,
        "image_urls": urls
    }

@router.post("/upload-completed")
async def upload_completed_order_image(file: UploadFile = File(...)):
    """
    Upload florist completed bouquet/gift photo before manager/admin approval
    """
    filename = file.filename or "completed.jpg"
    ext = os.path.splitext(filename)[1].lower()
    if ext not in [".jpg", ".jpeg", ".png", ".webp", ".gif"]:
        ext = ".jpg"
    
    unique_name = f"done_{uuid.uuid4().hex[:12]}{ext}"
    uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "static", "uploads", "orders")
    os.makedirs(uploads_dir, exist_ok=True)
    target_path = os.path.join(uploads_dir, unique_name)
    
    with open(target_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    return {
        "success": True,
        "image_url": f"/static/uploads/orders/{unique_name}",
        "filename": unique_name
    }

@router.get("")
def get_orders(
    status: Optional[str] = None, 
    date_filter: Optional[str] = None, 
    search: Optional[str] = None,
    florist_id: Optional[int] = None,
    order_type: Optional[str] = None
):
    maybe_release_deferred_orders()
    conn = get_db()
    cursor = conn.cursor()

    query = """
    SELECT o.*, d.name as driver_name, d.phone as driver_phone,
           e.name as florist_name, e.phone as florist_phone,
           inv.id as invoice_id, inv.invoice_number, inv.status as invoice_status,
           COALESCE(inv.paid_amount, CASE WHEN o.payment_status = 'paid' THEN o.total_amount ELSE 0.0 END) as paid_amount,
           COALESCE(inv.remaining_amount, CASE WHEN o.payment_status = 'paid' THEN 0.0 ELSE o.total_amount END) as remaining_amount
    FROM orders o
    LEFT JOIN drivers d ON o.driver_id = d.id
    LEFT JOIN employees e ON o.florist_id = e.id
    LEFT JOIN invoices inv ON inv.order_id = o.id
    WHERE 1=1
    """
    params = []

    if florist_id:
        query += " AND o.florist_id = ? AND COALESCE(o.acceptance_status, '') != 'deferred_to_shift'"
        params.append(florist_id)

    if order_type and order_type != "all":
        query += " AND o.order_type = ?"
        params.append(order_type)

    if status and status != "all":
        query += " AND o.status = ?"
        params.append(status)
    if date_filter:
        query += " AND o.delivery_date = ?"
        params.append(date_filter)
    if search:
        query += " AND (o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ? OR o.recipient_name LIKE ? OR o.event_name LIKE ?)"
        term = f"%{search}%"
        params.extend([term, term, term, term, term])

    query += " ORDER BY o.id DESC"
    cursor.execute(query, params)
    orders = [dict(row) for row in cursor.fetchall()]

    # High-Performance Batch Item Fetching (1 Query instead of N queries)
    items_by_order = {}
    if orders:
        order_ids = [o["id"] for o in orders]
        placeholders = ",".join("?" for _ in order_ids)
        cursor.execute(f"SELECT * FROM order_items WHERE order_id IN ({placeholders})", order_ids)
        for r in cursor.fetchall():
            row_dict = dict(r)
            items_by_order.setdefault(row_dict["order_id"], []).append(row_dict)

    # Parse images and attach items
    for o in orders:
        o["items"] = items_by_order.get(o["id"], [])

        # Parse reference_images list
        ref_imgs = []
        if o.get("reference_images"):
            try:
                ref_imgs = json.loads(o["reference_images"])
            except Exception:
                ref_imgs = [o["reference_images"]]
        elif o.get("reference_image"):
            ref_imgs = [o["reference_image"]]
        o["reference_images"] = ref_imgs

        # Parse materials_used list
        mats = []
        if o.get("materials_used"):
            try:
                mats = json.loads(o["materials_used"])
            except Exception:
                mats = []
        o["materials_used"] = mats

    conn.close()
    return orders

@router.get("/{order_id}")
def get_order_detail(order_id: int):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
    SELECT o.*, d.name as driver_name, d.phone as driver_phone,
           e.name as florist_name, e.phone as florist_phone,
           inv.id as invoice_id, inv.invoice_number, inv.status as invoice_status,
           COALESCE(inv.paid_amount, CASE WHEN o.payment_status = 'paid' THEN o.total_amount ELSE 0.0 END) as paid_amount,
           COALESCE(inv.remaining_amount, CASE WHEN o.payment_status = 'paid' THEN 0.0 ELSE o.total_amount END) as remaining_amount
    FROM orders o
    LEFT JOIN drivers d ON o.driver_id = d.id
    LEFT JOIN employees e ON o.florist_id = e.id
    LEFT JOIN invoices inv ON inv.order_id = o.id
    WHERE o.id = ?
    """, (order_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Order not found")

    order = dict(row)
    cursor.execute("SELECT * FROM order_items WHERE order_id = ?", (order_id,))
    order["items"] = [dict(r) for r in cursor.fetchall()]

    # Parse reference_images
    ref_imgs = []
    if order.get("reference_images"):
        try:
            ref_imgs = json.loads(order["reference_images"])
        except Exception:
            ref_imgs = [order["reference_images"]]
    elif order.get("reference_image"):
        ref_imgs = [order["reference_image"]]
    order["reference_images"] = ref_imgs

    # Parse materials_used
    mats = []
    if order.get("materials_used"):
        try:
            mats = json.loads(order["materials_used"])
        except Exception:
            mats = []
    order["materials_used"] = mats

    # Also fetch related WhatsApp messages
    cursor.execute("SELECT * FROM whatsapp_messages WHERE related_order_id = ? ORDER BY id DESC", (order_id,))
    order["whatsapp_messages"] = [dict(r) for r in cursor.fetchall()]

    conn.close()
    return order

@router.post("")
def create_order(payload: OrderCreateSchema):
    conn = get_db()
    cursor = conn.cursor()

    # 1. Ensure or find customer
    customer_id = payload.customer_id
    if not customer_id:
        cursor.execute("SELECT id FROM customers WHERE phone = ?", (payload.customer_phone,))
        existing_cust = cursor.fetchone()
        if existing_cust:
            customer_id = existing_cust[0]
        else:
            cursor.execute("""
            INSERT INTO customers (name, phone, address, special_occasions)
            VALUES (?, ?, ?, '[]')
            """, (payload.customer_name, payload.customer_phone, payload.recipient_address or ""))
            customer_id = cursor.lastrowid

    # 2. Calculate totals (Prices are TAX-INCLUSIVE 15%)
    gross_items = sum(item.quantity * item.unit_price for item in payload.items)
    total_amount = round(max(0.0, gross_items + payload.delivery_fee - payload.discount), 2)
    subtotal = round(total_amount / 1.15, 2)
    tax = round(total_amount - subtotal, 2)
    taxable_amount = subtotal

    # 3. Generate Order Number
    year_prefix = date.today().strftime("%y")
    cursor.execute("SELECT COALESCE(MAX(id), 0) FROM orders")
    count = cursor.fetchone()[0] + 1
    order_number = f"NBT-{year_prefix}{count:04d}"

    # 3.5. Smart Florist Assignment
    from routes.employees import get_best_available_florist, check_employee_availability_on_date
    from routes.whatsapp import dispatch_via_gateway_if_configured, clean_phone_number
    import urllib.parse

    assigned_florist = None
    if payload.florist_id:
        is_avail, unavail_reason = check_employee_availability_on_date(cursor, payload.florist_id, payload.delivery_date)
        if not is_avail:
            conn.close()
            raise HTTPException(status_code=400, detail=f"عذراً! {unavail_reason} يرجى اختيار منسق آخر أو ترك الحقل فارغاً للإسناد التلقائي.")
        
        cursor.execute("SELECT * FROM employees WHERE id = ? AND role = 'florist'", (payload.florist_id,))
        f_row = cursor.fetchone()
        if f_row:
            assigned_florist = dict(f_row)
    
    if not assigned_florist:
        assigned_florist = get_best_available_florist(cursor, target_date=payload.delivery_date)

    florist_id = assigned_florist['id'] if assigned_florist else None

    # Prepare reference images & primary image
    ref_imgs = payload.reference_images or []
    if payload.reference_image and payload.reference_image not in ref_imgs:
        ref_imgs.insert(0, payload.reference_image)
    primary_ref_img = ref_imgs[0] if ref_imgs else payload.reference_image
    ref_imgs_json = json.dumps(ref_imgs, ensure_ascii=False) if ref_imgs else None

    # 4. Insert Order
    now_utc = datetime.now(timezone.utc)
    today_ksa = get_ksa_now(now_utc).strftime("%Y-%m-%d")
    is_future_order = bool(payload.delivery_date and payload.delivery_date > today_ksa)
    in_work_hours = is_within_working_hours(now_utc)

    florist_deferred = False
    florist_notify_at_val = None
    florist_notify_label = None

    if florist_id and not in_work_hours:
        next_shift_utc = get_next_shift_start_utc(now_utc)
        next_shift_str = next_shift_utc.strftime("%Y-%m-%d %H:%M:%S")
        initial_acceptance = 'deferred_to_shift'
        assigned_at_val = next_shift_str
        florist_notify_at_val = next_shift_str
        florist_deferred = True
        florist_notify_label = format_shift_start_ar(next_shift_utc, now_utc)
    else:
        initial_acceptance = 'scheduled' if is_future_order else 'pending'
        assigned_at_val = now_utc.strftime("%Y-%m-%d %H:%M:%S") if florist_id else None

    # Determine payment calculations
    req_status = (payload.payment_status or "unpaid").strip().lower()
    if req_status == "paid":
        final_payment_status = "paid"
        paid_amt = total_amount
        rem_amt = 0.0
    elif req_status == "partial":
        req_paid = round(max(0.0, float(payload.paid_amount or 0.0)), 2)
        if req_paid >= total_amount:
            final_payment_status = "paid"
            paid_amt = total_amount
            rem_amt = 0.0
        else:
            final_payment_status = "partial"
            paid_amt = req_paid
            rem_amt = round(max(0.0, total_amount - paid_amt), 2)
    else:
        final_payment_status = "unpaid"
        paid_amt = 0.0
        rem_amt = total_amount

    cursor.execute("""
    INSERT INTO orders (
        order_number, customer_id, customer_name, customer_phone,
        recipient_name, recipient_phone, recipient_address, location_url,
        card_message, reference_image, reference_images, order_type, event_name, event_venue, event_coordinator_contact,
        flower_colors, delivery_date, delivery_time_slot, driver_id, florist_id,
        status, subtotal, delivery_fee, discount, tax, total_amount,
        payment_status, payment_method, notes, received_at,
        florist_assigned_at, florist_reminder_count, acceptance_status, florist_notify_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, 0, ?, ?)
    """, (
        order_number, customer_id, payload.customer_name, payload.customer_phone,
        payload.recipient_name or payload.customer_name,
        payload.recipient_phone or payload.customer_phone,
        payload.recipient_address, payload.location_url,
        payload.card_message, primary_ref_img, ref_imgs_json, payload.order_type or 'regular',
        payload.event_name, payload.event_venue, payload.event_coordinator_contact,
        payload.flower_colors, payload.delivery_date, payload.delivery_time_slot,
        payload.driver_id, florist_id, subtotal, payload.delivery_fee, payload.discount, tax, total_amount,
        final_payment_status, payload.payment_method, payload.notes,
        assigned_at_val, initial_acceptance, florist_notify_at_val
    ))
    order_id = cursor.lastrowid

    # Increment active workload of florist if assigned
    if florist_id:
        cursor.execute("UPDATE employees SET active_orders_count = active_orders_count + 1 WHERE id = ?", (florist_id,))

    # 5. Insert Items
    for item in payload.items:
        cursor.execute("""
        INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, total_price)
        VALUES (?, ?, ?, ?, ?, ?)
        """, (order_id, item.product_id, item.product_name, item.quantity, item.unit_price, item.quantity * item.unit_price))

        # Decrement product stock if product_id is provided
        if item.product_id:
            cursor.execute("UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?", (item.quantity, item.product_id))

    # 6. Create Invoice
    invoice_number = f"INV-{year_prefix}{count:04d}"

    cursor.execute("""
    INSERT INTO invoices (
        invoice_number, order_id, customer_id, customer_name, subtotal,
        tax_amount, total_amount, paid_amount, remaining_amount,
        status, payment_method, issue_date, due_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        invoice_number, order_id, customer_id, payload.customer_name,
        taxable_amount, tax, total_amount, paid_amt, rem_amt,
        final_payment_status, payload.payment_method, payload.delivery_date, payload.delivery_date
    ))
    invoice_id = cursor.lastrowid

    # 7. Record Payment if paid or partially paid
    if paid_amt > 0:
        cursor.execute("SELECT COALESCE(MAX(id), 0) FROM payments")
        p_count = cursor.fetchone()[0] + 1
        pay_note = "سداد كامل للطلب عند الإنشاء" if final_payment_status == "paid" else f"سداد دفعة / عربون بقيمة {paid_amt} ر.س ومتبقي {rem_amt} ر.س"
        cursor.execute("""
        INSERT INTO payments (payment_number, invoice_id, amount, payment_method, reference_number, notes)
        VALUES (?, ?, ?, ?, ?, ?)
        """, (f"PAY-{p_count:05d}", invoice_id, paid_amt, payload.payment_method, f"TXN-{order_number}", pay_note))

    # 8. Update Customer totals
    cursor.execute("""
    UPDATE customers 
    SET orders_count = orders_count + 1,
        total_spent = total_spent + ?
    WHERE id = ?
    """, (paid_amt, customer_id))

    # 9. Send Automated WhatsApp Confirmation to Customer (المرحلة الأولى: استكمال الطلب)
    if final_payment_status == 'paid':
        pay_status_ar = "مسدد بالكامل ✅"
    elif final_payment_status == 'partial':
        paid_str = f"{paid_amt:g}" if float(paid_amt).is_integer() else f"{paid_amt:.2f}"
        rem_str = f"{rem_amt:g}" if float(rem_amt).is_integer() else f"{rem_amt:.2f}"
        pay_status_ar = f"مسدد جزئياً (المدفوع: {paid_str} ر.س | المتبقي: {rem_str} ر.س) ⏳"
    else:
        pay_status_ar = "غير مسدد ⚠️"

    slot_text = payload.delivery_time_slot or "مسائي (4ع - 8م)"
    amount_str = f"{total_amount:g}" if float(total_amount).is_integer() else f"{total_amount:.2f}"
    wa_msg = (
        f"شكرًا لأنك اخترت نبت | Nabt\n"
        f".\n"
        f".\n"
        f"استلمنا طلبك رقم #{order_number} بنجاح!\n"
        f".\n"
        f"قيمة الطلب: {amount_str} ر.س\n"
        f"حالة السداد: ({pay_status_ar})\n"
        f".\n"
        f"تاريخ التوصيل: {payload.delivery_date} \n"
        f"موعد التوصيل:{slot_text}\n"
        f".\n"
        f".\n"
        f"من اليوم أنت جزء من نبت | Nabt 🌱"
    )
    cursor.execute("""
    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
    VALUES (?, ?, 'outbound', 'order_update', ?, 'delivered', ?)
    """, (payload.customer_phone, payload.customer_name, wa_msg, order_id))

    # 10. Send Automated WhatsApp Florist Task Dispatch (Only during working hours 1:00 PM - 11:00 PM KSA; otherwise queued for 1:00 PM)
    florist_wa_link = None
    florist_msg = None
    if assigned_florist:
        order_msg_data = {
            "order_number": order_number,
            "order_type": payload.order_type,
            "event_name": payload.event_name,
            "event_venue": payload.event_venue,
            "flower_colors": payload.flower_colors,
            "card_message": payload.card_message,
            "delivery_date": payload.delivery_date,
            "delivery_time_slot": payload.delivery_time_slot,
            "notes": payload.notes,
            "reference_image": primary_ref_img,
            "reference_images": ref_imgs
        }
        florist_msg = build_florist_dispatch_message(order_msg_data, assigned_florist['name'], payload.items, is_shift_release=False)

        clean_f_phone = clean_phone_number(assigned_florist['phone'])
        encoded_f_msg = urllib.parse.quote(florist_msg)
        florist_wa_link = f"https://wa.me/{clean_f_phone}?text={encoded_f_msg}"

        if not florist_deferred:
            cursor.execute("""
            INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
            VALUES (?, ?, 'outbound', 'florist_alert', ?, 'delivered', ?)
            """, (assigned_florist['phone'], assigned_florist['name'], florist_msg, order_id))

    # If driver assigned, also queue driver alert
    driver_row = None
    driver_msg = None
    if payload.driver_id:
        cursor.execute("SELECT name, phone FROM drivers WHERE id = ?", (payload.driver_id,))
        driver_row = cursor.fetchone()
        if driver_row:
            driver_msg = (
                f"مرحباً يا بطل {driver_row['name']} 🚗\n"
                f"طلب جديد برقم #{order_number}\n"
                f"المستلم: {payload.recipient_name or payload.customer_name}\n"
                f"جوال: {payload.recipient_phone or payload.customer_phone}\n"
                f"العنوان: {payload.recipient_address or 'يحدد لاحقاً'}\n"
                f"التاريخ: {payload.delivery_date} ({payload.delivery_time_slot})"
            )
            cursor.execute("""
            INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
            VALUES (?, ?, 'outbound', 'driver_alert', ?, 'delivered', ?)
            """, (driver_row['phone'], driver_row['name'], driver_msg, order_id))

    conn.commit()
    conn.close()

    # Asynchronous WhatsApp dispatches (after DB commit)
    if payload.customer_phone:
        dispatch_via_gateway_if_configured(payload.customer_phone, wa_msg)
    if assigned_florist and florist_msg and not florist_deferred:
        dispatch_via_gateway_if_configured(assigned_florist['phone'], florist_msg)
    if payload.driver_id and driver_row and driver_msg:
        dispatch_via_gateway_if_configured(driver_row['phone'], driver_msg)

    return {
        "success": True,
        "order_id": order_id,
        "order_number": order_number,
        "total_amount": total_amount,
        "invoice_number": invoice_number,
        "florist_deferred": florist_deferred,
        "florist_notify_at": florist_notify_at_val,
        "florist_notify_label": florist_notify_label,
        "assigned_florist": {
            "id": assigned_florist["id"],
            "name": assigned_florist["name"],
            "phone": assigned_florist["phone"],
            "wa_me_link": florist_wa_link
        } if assigned_florist else None
    }

@router.put("/{order_id}/status")
def update_order_status(order_id: int, payload: OrderStatusUpdateSchema):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM orders WHERE id = ?", (order_id,))
    order = cursor.fetchone()
    if not order:
        conn.close()
        raise HTTPException(status_code=404, detail="Order not found")

    new_status = payload.status
    timestamp_clause = ""
    if new_status == "preparing":
        timestamp_clause = ", preparing_started_at = COALESCE(preparing_started_at, CURRENT_TIMESTAMP)"
    elif new_status == "ready":
        timestamp_clause = ", prepared_at = COALESCE(prepared_at, CURRENT_TIMESTAMP)"
    elif new_status == "delivered":
        timestamp_clause = ", delivered_at = COALESCE(delivered_at, CURRENT_TIMESTAMP)"

    cursor.execute(f"UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP{timestamp_clause} WHERE id = ?", (new_status, order_id))

    # Trigger automatic WhatsApp notification based on new status
    msg = None
    if new_status == "preparing":
        msg = (
            f"يا هلا فيك ✋🏻\n"
            f".\n"
            f"طلبكم رقم #{order['order_number']}\n"
            f"بيكون جاهز بوقته من أيادي منسقينا المحترفين 🌱✨\n"
            f".\n"
            f".\n"
            f"من اليوم أنت جزء من نبت | Nabt 🌱"
        )
    elif new_status == "out_for_delivery":
        # المرحلة الثانية: استلام المندوب للطلب (بالطريق للتوصيل)
        msg = (
            f"يا هلا فيك ✋🏻\n"
            f".\n"
            f".\n"
            f"طلبكم رقم #{order['order_number']} بالطريق للتوصيل 🚗\n"
            f".\n"
            f"من اليوم أنت جزء من نبت | Nabt🌱"
        )
    elif new_status == "delivered":
        # المرحلة الثالثة: استلام الطلب
        msg = (
            f"سلمنا طلبك 🫱🏻‍🫲🏼\n"
            f".\n"
            f".\n"
            f"رقم #{order['order_number']} بنجاح\n"
            f".\n"
            f"شكراً لأنك اخترت نبت | Nabt"
        )
        # Update driver stats
        if order['driver_id']:
            cursor.execute("UPDATE drivers SET total_delivered = total_delivered + 1, status = 'available' WHERE id = ?", (order['driver_id'],))
        # Update customer spent if was unpaid and marked delivered with cash
        if order['payment_status'] == 'unpaid':
            cursor.execute("UPDATE orders SET payment_status = 'paid' WHERE id = ?", (order_id,))
            cursor.execute("UPDATE invoices SET status = 'paid', paid_amount = total_amount, remaining_amount = 0 WHERE order_id = ?", (order_id,))

    if msg:
        cursor.execute("""
        INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
        VALUES (?, ?, 'outbound', 'order_update', ?, 'delivered', ?)
        """, (order['customer_phone'], order['customer_name'], msg, order_id))

    conn.commit()
    conn.close()

    if msg and order['customer_phone']:
        dispatch_via_gateway_if_configured(order['customer_phone'], msg)

    return {"success": True, "status": new_status, "whatsapp_notified": bool(msg)}

@router.put("/{order_id}/assign-driver")
def assign_driver(order_id: int, payload: AssignDriverSchema):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM orders WHERE id = ?", (order_id,))
    order = cursor.fetchone()
    if not order:
        conn.close()
        raise HTTPException(status_code=404, detail="Order not found")

    cursor.execute("SELECT * FROM drivers WHERE id = ?", (payload.driver_id,))
    driver = cursor.fetchone()
    if not driver:
        conn.close()
        raise HTTPException(status_code=404, detail="Driver not found")

    cursor.execute("UPDATE orders SET driver_id = ?, status = 'out_for_delivery', updated_at = CURRENT_TIMESTAMP WHERE id = ?", (payload.driver_id, order_id))
    cursor.execute("UPDATE drivers SET status = 'on_delivery' WHERE id = ?", (payload.driver_id,))

    # WhatsApp Driver Dispatch Message
    driver_msg = (
        f"مرحباً يا بطل {driver['name']} 🚗🌸\n"
        f"تم إسناد طلب جديد إليك برقم: #{order['order_number']}\n"
        f"المستلم: {order['recipient_name'] or order['customer_name']}\n"
        f"الهاتف: {order['recipient_phone'] or order['customer_phone']}\n"
        f"العنوان: {order['recipient_address']}\n"
        f"رابط الموقع: {order['location_url'] or 'لم يحدد'}\n"
        f"كرت الإهداء: {order['card_message'] or 'بدون كرت'}\n"
        f"الوقت: {order['delivery_date']} ({order['delivery_time_slot']})"
    )
    cursor.execute("""
    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
    VALUES (?, ?, 'outbound', 'driver_alert', ?, 'delivered', ?)
    """, (driver['phone'], driver['name'], driver_msg, order_id))

    # المرحلة الثانية: إشعار العميل باستلام المندوب للطلب
    cust_stage2_msg = (
        f"يا هلا فيك ✋🏻\n"
        f".\n"
        f".\n"
        f"طلبكم رقم #{order['order_number']} بالطريق للتوصيل 🚗\n"
        f".\n"
        f"من اليوم أنت جزء من نبت | Nabt🌱"
    )
    cursor.execute("""
    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
    VALUES (?, ?, 'outbound', 'order_update', ?, 'delivered', ?)
    """, (order['customer_phone'], order['customer_name'], cust_stage2_msg, order_id))

    conn.commit()
    conn.close()

    dispatch_via_gateway_if_configured(driver['phone'], driver_msg)
    if order['customer_phone']:
        dispatch_via_gateway_if_configured(order['customer_phone'], cust_stage2_msg)

    return {"success": True, "driver_name": driver["name"]}

@router.put("/{order_id}/assign-florist")
def assign_florist(order_id: int, payload: AssignFloristSchema):
    conn = get_db()
    cursor = conn.cursor()

    from routes.employees import sync_leaves_with_employee_status, check_employee_availability_on_date
    sync_leaves_with_employee_status(cursor)

    cursor.execute("SELECT * FROM orders WHERE id = ?", (order_id,))
    order = cursor.fetchone()
    if not order:
        conn.close()
        raise HTTPException(status_code=404, detail="الطلب غير موجود")

    cursor.execute("SELECT * FROM employees WHERE id = ?", (payload.florist_id,))
    florist = cursor.fetchone()
    if not florist:
        conn.close()
        raise HTTPException(status_code=404, detail="المنسق غير موجود")

    # STRICT CHECK: Check availability on order delivery_date (both leave & weekly off day)
    target_date = order['delivery_date'] or date.today().strftime("%Y-%m-%d")
    is_avail, unavail_reason = check_employee_availability_on_date(cursor, payload.florist_id, target_date)
    if not is_avail:
        conn.close()
        raise HTTPException(status_code=400, detail=f"عذراً! {unavail_reason} يرجى اختيار منسق متواجد ومتاح للعمل في هذا اليوم.")

    now_utc = datetime.now(timezone.utc)
    today_ksa = get_ksa_now(now_utc).strftime("%Y-%m-%d")
    is_future_order = bool(order['delivery_date'] and order['delivery_date'] > today_ksa)
    in_work_hours = is_within_working_hours(now_utc)

    florist_deferred = False
    florist_notify_at_val = None
    florist_notify_label = None

    if not in_work_hours:
        next_shift_utc = get_next_shift_start_utc(now_utc)
        next_shift_str = next_shift_utc.strftime("%Y-%m-%d %H:%M:%S")
        new_acceptance = 'deferred_to_shift'
        assigned_at_val = next_shift_str
        florist_notify_at_val = next_shift_str
        florist_deferred = True
        florist_notify_label = format_shift_start_ar(next_shift_utc, now_utc)
    else:
        new_acceptance = 'scheduled' if is_future_order else 'pending'
        assigned_at_val = now_utc.strftime("%Y-%m-%d %H:%M:%S")

    cursor.execute("""
    UPDATE orders 
    SET florist_id = ?, 
        previous_florist_id = NULL,
        florist_assigned_at = ?, 
        florist_notify_at = ?,
        florist_reminder_count = 0, 
        florist_reminded_at = NULL, 
        florist_24h_reminded_at = NULL,
        acceptance_status = ?,
        updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
    """, (payload.florist_id, assigned_at_val, florist_notify_at_val, new_acceptance, order_id))

    florist_msg = None
    if not florist_deferred:
        cursor.execute("SELECT product_name, quantity FROM order_items WHERE order_id = ?", (order_id,))
        o_items = [dict(it) for it in cursor.fetchall()]
        florist_msg = build_florist_dispatch_message(dict(order), florist['name'], o_items, is_shift_release=False)
        cursor.execute("""
        INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
        VALUES (?, ?, 'outbound', 'florist_alert', ?, 'delivered', ?)
        """, (florist['phone'], florist['name'], florist_msg, order_id))

    conn.commit()
    conn.close()

    if florist_msg and not florist_deferred:
        dispatch_via_gateway_if_configured(florist['phone'], florist_msg)

    return {
        "success": True,
        "florist_name": florist["name"],
        "florist_deferred": florist_deferred,
        "florist_notify_at": florist_notify_at_val,
        "florist_notify_label": florist_notify_label
    }

@router.delete("/all")
def clear_all_orders():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM payments")
    cursor.execute("DELETE FROM invoices")
    cursor.execute("DELETE FROM order_items")
    cursor.execute("DELETE FROM orders")
    cursor.execute("DELETE FROM whatsapp_messages WHERE related_order_id IS NOT NULL")
    cursor.execute("UPDATE drivers SET total_delivered = 0, status = 'available' WHERE status != 'deleted'")
    cursor.execute("UPDATE employees SET active_orders_count = 0")
    cursor.execute("UPDATE customers SET orders_count = 0, total_spent = 0.0")
    cursor.execute("DELETE FROM sqlite_sequence WHERE name IN ('orders', 'order_items', 'invoices', 'payments')")
    cursor.execute("INSERT OR REPLACE INTO system_settings (key, value) VALUES ('clear_all_orders_v1', '1')")
    conn.commit()
    conn.close()
    return {"success": True, "message": "تم حذف كافة الطلبات وتصفير الفواتير بنجاح"}

@router.put("/{order_id}")
def update_order(order_id: int, payload: OrderCreateSchema):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM orders WHERE id = ?", (order_id,))
    order = cursor.fetchone()
    if not order:
        conn.close()
        raise HTTPException(status_code=404, detail="الطلب غير موجود")

    orig_order = dict(order)

    # 1. Customer Management (find or create/update)
    cursor.execute("SELECT id FROM customers WHERE phone = ?", (payload.customer_phone,))
    c_row = cursor.fetchone()
    if c_row:
        customer_id = c_row['id']
        cursor.execute("UPDATE customers SET name = ? WHERE id = ?", (payload.customer_name, customer_id))
    else:
        cursor.execute("INSERT INTO customers (name, phone) VALUES (?, ?)", (payload.customer_name, payload.customer_phone))
        customer_id = cursor.lastrowid

    # 2. Check / update florist availability if changed
    from routes.employees import check_employee_availability_on_date
    new_florist_id = payload.florist_id
    old_florist_id = orig_order.get('florist_id')

    if new_florist_id and new_florist_id != old_florist_id:
        is_avail, unavail_reason = check_employee_availability_on_date(cursor, new_florist_id, payload.delivery_date)
        if not is_avail:
            conn.close()
            raise HTTPException(status_code=400, detail=f"عذراً! {unavail_reason} يرجى اختيار منسق آخر.")

        # Update active counts
        if old_florist_id:
            cursor.execute("UPDATE employees SET active_orders_count = MAX(0, active_orders_count - 1) WHERE id = ?", (old_florist_id,))
        cursor.execute("UPDATE employees SET active_orders_count = active_orders_count + 1 WHERE id = ?", (new_florist_id,))

    # 3. Calculate financial totals
    gross_items = sum([item.quantity * item.unit_price for item in payload.items])
    total_amount = round(max(0.0, gross_items + payload.delivery_fee - payload.discount), 2)
    subtotal = round(total_amount / 1.15, 2)
    tax = round(total_amount - subtotal, 2)
    taxable_amount = subtotal

    # Determine payment calculations
    req_status = (payload.payment_status or "unpaid").strip().lower()
    if req_status == "paid":
        final_payment_status = "paid"
        paid_amt = total_amount
        rem_amt = 0.0
    elif req_status == "partial":
        req_paid = round(max(0.0, float(payload.paid_amount or 0.0)), 2)
        if req_paid >= total_amount:
            final_payment_status = "paid"
            paid_amt = total_amount
            rem_amt = 0.0
        else:
            final_payment_status = "partial"
            paid_amt = req_paid
            rem_amt = round(max(0.0, total_amount - paid_amt), 2)
    else:
        final_payment_status = "unpaid"
        paid_amt = 0.0
        rem_amt = total_amount

    # 4. Prepare reference images
    ref_imgs = payload.reference_images or []
    if payload.reference_image and payload.reference_image not in ref_imgs:
        ref_imgs.insert(0, payload.reference_image)
    primary_ref_img = ref_imgs[0] if ref_imgs else payload.reference_image
    ref_imgs_json = json.dumps(ref_imgs, ensure_ascii=False) if ref_imgs else None

    # Reset florist timer if florist changed (or reset 24h reminder if delivery_date changed)
    florist_reset_clause = ""
    extra_params = []
    if new_florist_id and new_florist_id != old_florist_id:
        now_utc = datetime.now(timezone.utc)
        today_ksa = get_ksa_now(now_utc).strftime("%Y-%m-%d")
        is_future_order = bool(payload.delivery_date and payload.delivery_date > today_ksa)
        if not is_within_working_hours(now_utc):
            next_shift_str = get_next_shift_start_utc(now_utc).strftime("%Y-%m-%d %H:%M:%S")
            florist_reset_clause = ", florist_assigned_at = ?, florist_notify_at = ?, florist_reminder_count = 0, florist_reminded_at = NULL, florist_24h_reminded_at = NULL, previous_florist_id = NULL, acceptance_status = 'deferred_to_shift'"
            extra_params = [next_shift_str, next_shift_str]
        else:
            new_acc = 'scheduled' if is_future_order else 'pending'
            florist_reset_clause = ", florist_assigned_at = CURRENT_TIMESTAMP, florist_notify_at = NULL, florist_reminder_count = 0, florist_reminded_at = NULL, florist_24h_reminded_at = NULL, previous_florist_id = NULL, acceptance_status = ?"
            extra_params = [new_acc]
    elif payload.delivery_date and payload.delivery_date != orig_order.get('delivery_date'):
        florist_reset_clause = ", florist_24h_reminded_at = NULL"

    # 5. Update Order
    update_sql = f"""
    UPDATE orders SET
        customer_id = ?,
        customer_name = ?,
        customer_phone = ?,
        recipient_name = ?,
        recipient_phone = ?,
        recipient_address = ?,
        location_url = ?,
        card_message = ?,
        reference_image = ?,
        reference_images = ?,
        order_type = ?,
        event_name = ?,
        event_venue = ?,
        event_coordinator_contact = ?,
        flower_colors = ?,
        delivery_date = ?,
        delivery_time_slot = ?,
        driver_id = ?,
        florist_id = ?,
        subtotal = ?,
        delivery_fee = ?,
        discount = ?,
        tax = ?,
        total_amount = ?,
        payment_status = ?,
        payment_method = ?,
        notes = ?,
        updated_at = CURRENT_TIMESTAMP
        {florist_reset_clause}
    WHERE id = ?
    """
    params = [
        customer_id, payload.customer_name, payload.customer_phone,
        payload.recipient_name or payload.customer_name,
        payload.recipient_phone or payload.customer_phone,
        payload.recipient_address, payload.location_url,
        payload.card_message, primary_ref_img, ref_imgs_json,
        payload.order_type or 'regular',
        payload.event_name, payload.event_venue, payload.event_coordinator_contact,
        payload.flower_colors, payload.delivery_date, payload.delivery_time_slot,
        payload.driver_id, new_florist_id,
        subtotal, payload.delivery_fee, payload.discount, tax, total_amount,
        final_payment_status, payload.payment_method, payload.notes,
        *extra_params,
        order_id
    ]

    cursor.execute(update_sql, params)

    # 6. Update Items (delete old and insert new)
    cursor.execute("DELETE FROM order_items WHERE order_id = ?", (order_id,))
    for item in payload.items:
        cursor.execute("""
        INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, total_price)
        VALUES (?, ?, ?, ?, ?, ?)
        """, (order_id, item.product_id, item.product_name, item.quantity, item.unit_price, item.quantity * item.unit_price))

    # 7. Update associated invoice
    cursor.execute("""
    UPDATE invoices SET
        customer_name = ?,
        subtotal = ?,
        tax_amount = ?,
        total_amount = ?,
        paid_amount = ?,
        remaining_amount = ?,
        status = ?,
        payment_method = ?,
        issue_date = ?,
        due_date = ?
    WHERE order_id = ?
    """, (
        payload.customer_name, taxable_amount, tax, total_amount,
        paid_amt, rem_amt, final_payment_status, payload.payment_method,
        payload.delivery_date, payload.delivery_date, order_id
    ))

    # 8. Update Payments if paid or partial
    cursor.execute("SELECT id FROM invoices WHERE order_id = ?", (order_id,))
    inv_row = cursor.fetchone()
    if inv_row:
        inv_id = inv_row['id']
        cursor.execute("SELECT id FROM payments WHERE invoice_id = ?", (inv_id,))
        existing_pay = cursor.fetchone()
        if paid_amt > 0:
            if existing_pay:
                cursor.execute("""
                UPDATE payments 
                SET amount = ?, payment_method = ?, notes = ?
                WHERE id = ?
                """, (paid_amt, payload.payment_method, f"تحديث الدفعة ({paid_amt} ر.س) بعد تعديل الطلب", existing_pay['id']))
            else:
                cursor.execute("SELECT COALESCE(MAX(id), 0) FROM payments")
                p_count = cursor.fetchone()[0] + 1
                cursor.execute("""
                INSERT INTO payments (payment_number, invoice_id, amount, payment_method, reference_number, notes)
                VALUES (?, ?, ?, ?, ?, ?)
                """, (f"PAY-{p_count:05d}", inv_id, paid_amt, payload.payment_method, f"TXN-{orig_order['order_number']}", "سداد للطلب بعد التعديل"))
        else:
            if existing_pay:
                cursor.execute("DELETE FROM payments WHERE id = ?", (existing_pay['id'],))

    # 9. Recalculate customer stats
    cursor.execute("""
        UPDATE customers 
        SET orders_count = (SELECT COUNT(*) FROM orders WHERE customer_id = ?),
            total_spent = COALESCE((
                SELECT SUM(inv.paid_amount) 
                FROM invoices inv 
                WHERE inv.customer_id = ?
            ), 0.0)
        WHERE id = ?
    """, (customer_id, customer_id, customer_id))

    conn.commit()
    conn.close()

    return {
        "success": True,
        "message": f"تم تعديل الطلب #{orig_order['order_number']} بنجاح",
        "order_id": order_id,
        "order_number": orig_order['order_number'],
        "total_amount": total_amount
    }

@router.delete("/{order_id}")
def delete_order(order_id: int):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM orders WHERE id = ?", (order_id,))
    order = cursor.fetchone()
    if not order:
        conn.close()
        raise HTTPException(status_code=404, detail="الطلب غير موجود")

    order_num = order['order_number']
    cust_id = order['customer_id']
    florist_id = order['florist_id']

    # Delete related records (payments, invoices, order_items, whatsapp_messages, orders)
    cursor.execute("DELETE FROM payments WHERE invoice_id IN (SELECT id FROM invoices WHERE order_id = ?)", (order_id,))
    cursor.execute("DELETE FROM invoices WHERE order_id = ?", (order_id,))
    cursor.execute("DELETE FROM order_items WHERE order_id = ?", (order_id,))
    cursor.execute("DELETE FROM whatsapp_messages WHERE related_order_id = ?", (order_id,))
    cursor.execute("DELETE FROM orders WHERE id = ?", (order_id,))

    # Decrement florist active count if applicable
    if florist_id:
        cursor.execute("UPDATE employees SET active_orders_count = MAX(0, active_orders_count - 1) WHERE id = ?", (florist_id,))

    # Recalculate customer stats if customer exists
    if cust_id:
        cursor.execute("""
            UPDATE customers 
            SET orders_count = (SELECT COUNT(*) FROM orders WHERE customer_id = ?),
                total_spent = COALESCE((SELECT SUM(total_amount) FROM orders WHERE customer_id = ? AND payment_status = 'paid'), 0.0)
            WHERE id = ?
        """, (cust_id, cust_id, cust_id))

    conn.commit()
    conn.close()
    return {"success": True, "message": f"تم حذف الطلب #{order_num} نهائياً بنجاح"}

# ========================================================
# WORKFLOW: FLORIST ACCEPTANCE & REJECTION / AUTO-FORWARD
# ========================================================

@router.put("/{order_id}/accept")
def accept_order(order_id: int, payload: OrderAcceptSchema):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM orders WHERE id = ?", (order_id,))
    order = cursor.fetchone()
    if not order:
        conn.close()
        raise HTTPException(status_code=404, detail="الطلب غير موجود")

    cursor.execute("""
    UPDATE orders
    SET acceptance_status = 'accepted',
        status = 'preparing',
        accepted_at = CURRENT_TIMESTAMP,
        preparing_started_at = COALESCE(preparing_started_at, CURRENT_TIMESTAMP),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
    """, (order_id,))

    # Log internal notification / whatsapp alert
    florist_name = payload.florist_name or "المنسق"
    accept_msg = f"✅ تم قبول الطلب #{order['order_number']} بنجاح بواسطة المنسق ({florist_name}) وبدأ التنسيق والتجهيز 🌿"
    cursor.execute("""
    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
    VALUES ('0500475452', 'فيصل (الآدمن)', 'inbound', 'order_update', ?, 'delivered', ?)
    """, (accept_msg, order_id))

    cust_preparing_msg = None
    if order['customer_phone']:
        cust_preparing_msg = (
            f"يا هلا فيك ✋🏻\n"
            f".\n"
            f"طلبكم رقم #{order['order_number']}\n"
            f"بيكون جاهز بوقته من أيادي منسقينا المحترفين 🌱✨\n"
            f".\n"
            f".\n"
            f"من اليوم أنت جزء من نبت | Nabt 🌱"
        )
        cursor.execute("""
        INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
        VALUES (?, ?, 'outbound', 'order_update', ?, 'delivered', ?)
        """, (order['customer_phone'], order['customer_name'], cust_preparing_msg, order_id))

    conn.commit()
    conn.close()

    if cust_preparing_msg and order['customer_phone']:
        dispatch_via_gateway_if_configured(order['customer_phone'], cust_preparing_msg)

    return {"success": True, "message": "تم قبول الطلب وبدأ التنسيق بنجاح", "status": "preparing", "acceptance_status": "accepted"}

def parse_db_utc(dt_str):
    if not dt_str:
        return None
    s = str(dt_str).strip().replace("T", " ")
    if "." in s:
        s = s.split(".")[0]
    s = s.split("+")[0].split("Z")[0].strip()
    try:
        dt = datetime.strptime(s, "%Y-%m-%d %H:%M:%S")
        return dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None

def perform_florist_autoforward(order_id: int, reason: str, orig_florist_name: Optional[str] = None, conn=None) -> Optional[dict]:
    close_at_end = False
    if conn is None:
        conn = get_db()
        close_at_end = True
    cursor = conn.cursor()

    cursor.execute("SELECT o.*, e.name as current_florist_name, e.phone as current_florist_phone FROM orders o LEFT JOIN employees e ON o.florist_id = e.id WHERE o.id = ?", (order_id,))
    order = cursor.fetchone()
    if not order:
        if close_at_end:
            conn.close()
        return None

    orig_florist_id = order['florist_id']
    orig_name = orig_florist_name or order['current_florist_name'] or "عمر"

    # Prevent repeated transfers: if order has already been auto-forwarded once, keep with current florist and stop!
    if order['acceptance_status'] in ['auto_forwarded', 'escalated_to_management'] or order.get('previous_florist_id'):
        if close_at_end:
            conn.close()
        return {
            "success": True,
            "message": "تم تحويل الطلب مسبقاً للمنسق البديل ويبقى معه بشكل نهائي دون تحويل إضافي",
            "stopped": True
        }

    from routes.employees import check_employee_availability_on_date
    delivery_date = order['delivery_date'] or date.today().strftime("%Y-%m-%d")

    # Find other available florist (Omar <-> Rico auto-switch)
    SELECT_QUERY = """
    SELECT * FROM employees
    WHERE role = 'florist' AND id != ?
    ORDER BY active_orders_count ASC, id ASC
    """
    cursor.execute(SELECT_QUERY, (orig_florist_id or 0,))
    candidates = cursor.fetchall()
    
    # Filter candidates by availability on delivery_date
    available_candidates = []
    for cand in candidates:
        is_avail, _ = check_employee_availability_on_date(cursor, cand['id'], delivery_date)
        if is_avail:
            available_candidates.append(dict(cand))

    next_florist = None
    # If orig is Omar, prefer Rico; if orig is Rico, prefer Omar
    for cand_dict in available_candidates:
        if "عمر" in orig_name and "ريكو" in cand_dict['name']:
            next_florist = cand_dict
            break
        elif "ريكو" in orig_name and "عمر" in cand_dict['name']:
            next_florist = cand_dict
            break
    if not next_florist and available_candidates:
        next_florist = available_candidates[0]

    new_florist_id = next_florist['id'] if next_florist else None
    new_florist_name = next_florist['name'] if next_florist else "منسق احتياطي"

    # Update order with rejection history and auto-forward to next florist permanently
    cursor.execute("""
    UPDATE orders
    SET acceptance_status = 'auto_forwarded',
        previous_florist_id = ?,
        florist_id = ?,
        florist_assigned_at = CURRENT_TIMESTAMP,
        florist_reminder_count = 99,
        florist_reminded_at = CURRENT_TIMESTAMP,
        rejected_at = CURRENT_TIMESTAMP,
        rejection_reason = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
    """, (orig_florist_id, new_florist_id, reason, order_id))

    # Send Notification / WhatsApp Alert to All 3 Managers (Yasser, Faisal, Nader)
    alert_text = (
        f"🚨 إشعار عاجل لإدارة نبت (ياسر / فيصل / نادر)!\n"
        f"المنسق ({orig_name}) لم يقبل الطلب رقم #{order['order_number']}.\n"
        f"السبب: {reason}\n"
        f"🔄 تم تحويل الطلب نهائياً إلى المنسق البديل: ({new_florist_name}) لمباشرته فوراً ويبقى معه دون أي تنقل آخر!"
    )

    # 1. Alert Yasser (General Manager)
    cursor.execute("""
    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
    VALUES ('0544338827', 'ياسر (المدير العام)', 'outbound', 'florist_alert', ?, 'delivered', ?)
    """, (alert_text, order_id))

    # 2. Alert Faisal (Operations Manager)
    cursor.execute("""
    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
    VALUES ('0500475452', 'فيصل (مدير تشغيلي)', 'outbound', 'florist_alert', ?, 'delivered', ?)
    """, (alert_text, order_id))

    # 3. Alert Nader (Branch Manager)
    cursor.execute("""
    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
    VALUES ('0554346405', 'نادر (مدير فرع)', 'outbound', 'florist_alert', ?, 'delivered', ?)
    """, (alert_text, order_id))

    # 4. Dispatch to new florist (Rico or Omar)
    florist_msg = None
    if next_florist:
        cursor.execute("SELECT product_name, quantity FROM order_items WHERE order_id = ?", (order_id,))
        o_items = cursor.fetchall()
        items_summary = " + ".join([f"{it['quantity']}x {it['product_name']}" for it in o_items]) if o_items else "تنسيق ورد"
        flower_colors_text = order['flower_colors'] or "تنسيق قياسي أنيق"
        card_text = order['card_message'] or "بدون كرت إهداء"
        slot_text = order['delivery_time_slot'] or "مسائي (4ع - 8م)"
        clean_slot = slot_text.strip()
        if clean_slot.startswith("(") and clean_slot.endswith(")"):
            clean_slot = clean_slot[1:-1].strip()
        notes_text = order['notes'] or "تنسيق قياسي أنيق"
        ref_text = "مرفقة في السيستم افتح تفاصيل الطلب لمطابقتها!" if order['reference_image'] else "بدون صورة (تنسيق نبت القياسي)"

        florist_msg = (
            f"🌸 مهمة تنسيق ورد جديد (محول تلقائياً)\n"
            f"مرحباً يا فنان {new_florist_name}\n"
            f"تم إسناد طلب جديد إليك من الإدارة للتجهيز:\n"
            f"• رقم الطلب: #{order['order_number']}\n"
            f"• تفاصيل الطلب: {items_summary}\n"
            f"• 🎨 ألوان الورد والتغليف: {flower_colors_text}\n"
            f"• كرت الإهداء: \"{card_text}\"\n"
            f"• موعد التسليم: {order['delivery_date']} \n"
            f"• وقت التسليم({clean_slot})\n"
            f"• ملاحظات التجهيز: {notes_text} (محول بعد تعذر {orig_name})\n"
            f"• 📸 صورة (مساندة) مرجعية: {ref_text}\n\n"
            f"شد حيلك وأبدأ التجهيز وأكد لنا إذا جهز! 💐"
        )
        cursor.execute("""
        INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
        VALUES (?, ?, 'outbound', 'florist_alert', ?, 'delivered', ?)
        """, (next_florist['phone'], new_florist_name, florist_msg, order_id))

    conn.commit()

    if next_florist and florist_msg:
        dispatch_via_gateway_if_configured(next_florist['phone'], florist_msg)

    res = {
        "success": True,
        "message": f"لم يتم قبول الطلب من {orig_name} وتم إرسال إشعار للمدراء (ياسر، فيصل، نادر) وتحويل الطلب تلقائياً إلى ({new_florist_name}) 🌸",
        "new_florist_name": new_florist_name,
        "alert_text": alert_text
    }
    if close_at_end:
        conn.close()
    return res

def check_and_process_florist_timeouts():
    now_utc = datetime.now(timezone.utc)

    # Strictly enforce working hours (1:00 PM - 11:00 PM KSA):
    # Outside working hours, do NOT release deferred orders, send reminders, or auto-forward!
    if not is_within_working_hours(now_utc):
        return []

    # 1. Release any orders deferred from outside working hours now that shift has started (1:00 PM KSA)
    actions_taken = list(release_deferred_shift_orders(now_utc))

    # 1.5. Send 24-hour advance WhatsApp reminders to florists for tomorrow's scheduled orders
    actions_taken.extend(send_upcoming_24h_florist_reminders(now_utc))

    conn = get_db()
    cursor = conn.cursor()
    today_str = get_ksa_now(now_utc).strftime("%Y-%m-%d")

    # 2. Only process today's pending orders that have NEVER been auto-forwarded before!
    # Once forwarded to the substitute florist, it remains with them permanently without any further transfers or ping-pongs.
    cursor.execute("""
        SELECT o.*, e.name as current_florist_name, e.phone as current_florist_phone
        FROM orders o
        JOIN employees e ON o.florist_id = e.id
        WHERE o.status = 'new'
          AND (o.acceptance_status IS NULL OR o.acceptance_status = 'pending')
          AND o.previous_florist_id IS NULL
          AND (o.florist_reminder_count IS NULL OR o.florist_reminder_count < 90)
          AND o.florist_id IS NOT NULL
          AND (o.delivery_date IS NULL OR o.delivery_date <= ?)
    """, (today_str,))
    orders = cursor.fetchall()

    for row in orders:
        ord_dict = dict(row)
        order_id = ord_dict['id']
        assigned_time_str = ord_dict.get('florist_assigned_at') or ord_dict.get('received_at') or ord_dict.get('created_at')
        assigned_dt = parse_db_utc(assigned_time_str)
        if not assigned_dt:
            continue

        elapsed_sec = working_seconds_between(assigned_dt, now_utc)
        reminded_at_str = ord_dict.get('florist_reminded_at')
        reminded_dt = parse_db_utc(reminded_at_str) if reminded_at_str else None
        reminder_count = ord_dict.get('florist_reminder_count') or 0

        # Condition 2: 5 working minutes after 2nd reminder (or 10 working minutes total without acceptance) -> Auto-Forward to next florist!
        should_forward = False
        if reminder_count >= 1:
            if reminded_dt and working_seconds_between(reminded_dt, now_utc) >= 300:
                should_forward = True
            elif elapsed_sec >= 600:
                should_forward = True
        elif elapsed_sec >= 600:
            should_forward = True

        if should_forward:
            reason = "عدم قبول الطلب وتجاوز مهلة الـ 10 دقائق (التنبيه الأول والتنبيه الثاني)"
            fwd_res = perform_florist_autoforward(order_id, reason, ord_dict.get('current_florist_name'), conn=conn)
            if fwd_res:
                actions_taken.append({
                    "order_id": order_id,
                    "action": "auto_forwarded",
                    "details": fwd_res
                })
            continue

        # Condition 1: 5 minutes elapsed since assignment and 2nd reminder not yet sent -> Send Second Alert to florist!
        if elapsed_sec >= 300 and reminder_count == 0:
            cursor.execute("SELECT product_name, quantity FROM order_items WHERE order_id = ?", (order_id,))
            o_items = cursor.fetchall()
            items_summary = " + ".join([f"{it['quantity']}x {it['product_name']}" for it in o_items]) if o_items else "تنسيق ورد"
            clean_slot = (ord_dict.get('delivery_time_slot') or "مسائي (4ع - 8م)").strip()
            if clean_slot.startswith("(") and clean_slot.endswith(")"):
                clean_slot = clean_slot[1:-1].strip()

            reminder_msg = (
                f"⚠️ تنبيه عاجل وتذكير يا فنان {ord_dict['current_florist_name']} 🌸\n"
                f"لديك طلب جديد رقم #{ord_dict['order_number']} بانتظار قبولك منذ 5 دقائق!\n"
                f"• تفاصيل الطلب: {items_summary}\n"
                f"• موعد التسليم: {ord_dict['delivery_date']} ({clean_slot})\n\n"
                f"⏳ متبقي 5 دقائق فقط لقبول الطلب عبر السيستم قبل أن يتم تحويله تلقائياً للمنسق البديل وإشعار إدارة نبت! 💐"
            )

            # Insert WhatsApp message for florist
            cursor.execute("""
            INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
            VALUES (?, ?, 'outbound', 'florist_alert', ?, 'delivered', ?)
            """, (ord_dict['current_florist_phone'], ord_dict['current_florist_name'], reminder_msg, order_id))

            # Operational alert for Faisal (Operations Manager)
            manager_notice = (
                f"⚠️ متابعة مهام: تم إرسال تذكير للمنسق ({ord_dict['current_florist_name']}) "
                f"للطلب #{ord_dict['order_number']} لمرور 5 دقائق دون قبول. المهلة المتبقية للتحويل التلقائي: 5 دقائق."
            )
            cursor.execute("""
            INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
            VALUES ('0500475452', 'فيصل (مدير تشغيلي)', 'outbound', 'florist_alert', ?, 'delivered', ?)
            """, (manager_notice, order_id))

            cursor.execute("""
            UPDATE orders
            SET florist_reminder_count = 1,
                florist_reminded_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """, (order_id,))
            conn.commit()

            if ord_dict.get('current_florist_phone'):
                dispatch_via_gateway_if_configured(ord_dict['current_florist_phone'], reminder_msg)

            actions_taken.append({
                "order_id": order_id,
                "action": "second_reminder_sent",
                "florist": ord_dict['current_florist_name']
            })

    conn.close()
    return actions_taken

@router.post("/check-florist-timeouts")
def trigger_check_florist_timeouts():
    actions = check_and_process_florist_timeouts()
    return {"success": True, "actions_taken": actions}

@router.put("/{order_id}/reject")
def reject_and_autoforward_order(order_id: int, payload: OrderRejectSchema):
    res = perform_florist_autoforward(order_id, payload.reason or "المنسق مشغول بطلبات حالية", payload.florist_name)
    if not res:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    return res

# ========================================================
# WORKFLOW: FLORIST COMPLETE WORK + PHOTO UPLOAD
# ========================================================

@router.put("/{order_id}/complete-work")
def complete_florist_work(order_id: int, payload: OrderCompleteWorkSchema):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM orders WHERE id = ?", (order_id,))
    order = cursor.fetchone()
    if not order:
        conn.close()
        raise HTTPException(status_code=404, detail="الطلب غير موجود")

    final_image_url = (payload.completed_image or "").strip()

    # If image was passed as base64 string, decode and save to file cleanly on disk
    if final_image_url.startswith("data:image/"):
        import base64
        try:
            header, encoded = final_image_url.split(",", 1)
            ext = ".jpg"
            if "png" in header:
                ext = ".png"
            elif "webp" in header:
                ext = ".webp"
            img_bytes = base64.b64decode(encoded)
            unique_name = f"done_{uuid.uuid4().hex[:12]}{ext}"
            uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "static", "uploads", "orders")
            os.makedirs(uploads_dir, exist_ok=True)
            target_path = os.path.join(uploads_dir, unique_name)
            with open(target_path, "wb") as f:
                f.write(img_bytes)
            final_image_url = f"/static/uploads/orders/{unique_name}"
        except Exception as e:
            print("Failed to decode base64 completed image:", e)

    materials_json = json.dumps(payload.materials_used, ensure_ascii=False) if payload.materials_used else None

    cursor.execute("""
    UPDATE orders
    SET completed_image = ?,
        materials_used = ?,
        materials_notes = ?,
        completed_at = CURRENT_TIMESTAMP,
        prepared_at = CURRENT_TIMESTAMP,
        approval_status = 'pending',
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
    """, (final_image_url, materials_json, payload.materials_notes, order_id))

    # Send Notification for Approval specifically to Nader (Branch Manager) as requested
    florist_name = "منسق الورد"
    if order['florist_id']:
        cursor.execute("SELECT name FROM employees WHERE id = ?", (order['florist_id'],))
        f_emp = cursor.fetchone()
        if f_emp:
            florist_name = f_emp[0]
    elif payload.florist_name:
        florist_name = payload.florist_name

    # Look up Nader (Branch Manager) dynamically
    cursor.execute("SELECT name, phone FROM employees WHERE role = 'branch_manager' OR name LIKE '%نادر%' LIMIT 1")
    nader_emp = cursor.fetchone()
    nader_name = nader_emp['name'] if nader_emp else 'نادر (مدير فرع)'
    nader_phone = nader_emp['phone'] if nader_emp else '0554346405'

    materials_summary = ""
    if payload.materials_used:
        mat_lines = [f"• {m.get('name')}: {m.get('quantity') or m.get('qty')} {m.get('unit', '')}".strip() for m in payload.materials_used if m.get('name')]
        if mat_lines:
            materials_summary = "\n🌸 الورد والمواد المستهلكة فعلياً:\n" + "\n".join(mat_lines)
            if payload.materials_notes:
                materials_summary += f"\n📝 ملاحظة استهلاك: {payload.materials_notes}"

    event_info_str = ""
    order_dict = dict(order)
    if order_dict.get('order_type') == 'large_event' or order_dict.get('event_name'):
        event_info_str = f"✨ [تصنيف الطلبية: طلب خاص - {order_dict.get('event_name') or 'مناسبة خاصة'}]\n📍 الموقع: {order_dict.get('event_venue') or 'القاعة'}\n"

    nader_approval_alert = (
        f"🌸 إشعار تعميد طلب جديد يا {nader_name}!\n"
        f"انتهى المنسق ({florist_name}) من تجهيز وتنسيق الطلب وتم رفع صورة الورد الفعلية:\n"
        f"• رقم الطلب: #{order['order_number']}\n"
        f"{event_info_str}"
        f"• العميل: {order['customer_name']}\n"
        f"• موعد التسليم: {order['delivery_date']} ({order['delivery_time_slot'] or 'الافتراضي'})\n"
        f"{materials_summary}\n"
        f"• حالة الطلب: بانتظار تعميدك واعتمادك في السيستم 👑\n\n"
        f"يرجى مراجعة صورة التنسيق في لوحة التحكم وتعميد الطلب لتسليمه للمندوب 🚗✨"
    )

    cursor.execute("""
    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
    VALUES (?, ?, 'outbound', 'order_update', ?, 'delivered', ?)
    """, (nader_phone, nader_name, nader_approval_alert, order_id))

    # Also log for Yasser & Faisal in the system
    mgmt_log_alert = (
        f"📸 انتهى المنسق ({florist_name}) من تجهيز الطلب #{order['order_number']} وقام برفع صورة المنتج الفعلي!\n"
        f"تم إرسال إشعار التعميد لمدير الفرع ({nader_name}) لاعتماده قبل التسليم للمندوب 🚗✨"
    )
    cursor.execute("""
    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
    VALUES ('0544338827', 'ياسر (المدير العام)', 'outbound', 'order_update', ?, 'delivered', ?)
    """, (mgmt_log_alert, order_id))

    cursor.execute("""
    INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
    VALUES ('0500475452', 'فيصل (مدير تشغيلي)', 'outbound', 'order_update', ?, 'delivered', ?)
    """, (mgmt_log_alert, order_id))

    conn.commit()
    conn.close()

    # Dispatch dedicated WhatsApp to Nader
    dispatch_via_gateway_if_configured(nader_phone, nader_approval_alert)

    return {
        "success": True,
        "message": f"تم رفع صورة الورد بنجاح، وتم إرسال إشعار التعميد إلى ({nader_name}) عبر الواتساب للموافقة 🌸",
        "completed_image": final_image_url
    }

# ========================================================
# WORKFLOW: ADMIN / MANAGER APPROVAL (التعميد)
# ========================================================

@router.put("/{order_id}/approve")
def approve_completed_order(order_id: int, payload: OrderApproveSchema):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM orders WHERE id = ?", (order_id,))
    order = cursor.fetchone()
    if not order:
        conn.close()
        raise HTTPException(status_code=404, detail="الطلب غير موجود")

    if payload.action == "approve":
        cursor.execute("""
        UPDATE orders
        SET approval_status = 'approved',
            approved_by = ?,
            approved_at = CURRENT_TIMESTAMP,
            approval_notes = ?,
            status = 'ready',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """, (payload.approved_by, payload.notes or "تم التعميد والموافقة على التنسيق بنجاح ✅", order_id))

        msg = f"✨ تم تعميد واعتماد الطلب #{order['order_number']} بنجاح بواسطة ({payload.approved_by})! الطلب الآن جاهز ومتاح للتواصل مع المناديب للتوصيل 🚗"
    else:
        cursor.execute("""
        UPDATE orders
        SET approval_status = 'revision_requested',
            status = 'preparing',
            approval_notes = ?,
            approved_by = ?,
            notes = COALESCE(notes, '') || ' [ملاحظات التعديل: ' || ? || ']',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """, (payload.notes or "يرجى تعديل التنسيق", payload.approved_by, payload.notes or "يرجى تعديل التنسيق", order_id))

        msg = f"⚠️ تم إرجاع الطلب #{order['order_number']} بملاحظات تعديل من قبل ({payload.approved_by}): {payload.notes or 'يرجى مراجعة التنسيق'}"

        # إشعار منسق الورد المعين عبر الواتساب فوراً
        if order['florist_id']:
            cursor.execute("SELECT name, phone FROM employees WHERE id = ?", (order['florist_id'],))
            florist = cursor.fetchone()
            if florist and florist['phone']:
                florist_alert = (
                    f"⚠️ تنبيه من الإدارة ({payload.approved_by})\n"
                    f"مرحباً يا فنان {florist['name']} 🌸\n"
                    f"تم إرجاع الطلب #{order['order_number']} لوجود ملاحظات تعديل:\n"
                    f"📝 «{payload.notes or 'يرجى مراجعة التنسيق'}»\n\n"
                    f"يرجى فتح الطلب بالسيستم، وتعديل التنسيق ثم رفع الصورة الجديدة! 💐"
                )
                cursor.execute("""
                INSERT INTO whatsapp_messages (recipient_phone, recipient_name, direction, message_type, content, status, related_order_id)
                VALUES (?, ?, 'outbound', 'order_update', ?, 'delivered', ?)
                """, (florist['phone'], florist['name'], florist_alert, order_id))
                conn.commit()
                conn.close()
                dispatch_via_gateway_if_configured(florist['phone'], florist_alert)
                return {
                    "success": True,
                    "action": payload.action,
                    "approved_by": payload.approved_by,
                    "message": msg
                }

    conn.commit()
    conn.close()

    return {
        "success": True,
        "action": payload.action,
        "approved_by": payload.approved_by,
        "message": msg
    }
