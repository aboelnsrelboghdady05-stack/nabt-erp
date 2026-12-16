/**
 * Nabt Flowers ERP - Core Frontend Engine
 */

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Local Date and Live Clock Engine
function getLocalDateString(d = new Date()) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// Server Time Synchronization & Official Saudi Time (Asia/Riyadh) Engine
let serverTimeOffset = 0;

function syncServerTime() {
    fetch('/api/dashboard/stats')
        .then(res => {
            const dateHeader = res.headers.get('Date');
            if (dateHeader) {
                const serverTime = new Date(dateHeader).getTime();
                if (!isNaN(serverTime)) {
                    serverTimeOffset = serverTime - Date.now();
                }
            }
        })
        .catch(() => {});
}

// Dedicated Gregorian Date Formatter (ضمان عرض التاريخ الميلادي دائماً وبكل دقة في كل أنحاء الموقع)
const GREGORIAN_ARABIC_MONTHS = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

const GREGORIAN_ARABIC_DAYS = [
    'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'
];

const GREGORIAN_WEEKDAY_MAP = {
    'Sun': 'الأحد',
    'Mon': 'الإثنين',
    'Tue': 'الثلاثاء',
    'Wed': 'الأربعاء',
    'Thu': 'الخميس',
    'Fri': 'الجمعة',
    'Sat': 'السبت'
};

function parseUtcDate(isoString) {
    if (!isoString) return null;
    let s = String(isoString).trim().replace(' ', 'T');
    if (!s.endsWith('Z') && !/[+-]\d{2}(:\d{2})?$/.test(s)) {
        s += 'Z';
    }
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
}

function getRiyadhDateParts(date = new Date(), applyServerOffset = false) {
    try {
        let d;
        if (date instanceof Date) {
            d = date;
        } else {
            d = parseUtcDate(date) || new Date(date);
        }
        const targetDate = applyServerOffset ? new Date(d.getTime() + serverTimeOffset) : d;
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Riyadh',
            hour12: false,
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
            hour: 'numeric',
            minute: 'numeric',
            second: 'numeric',
            weekday: 'short'
        });
        const parts = formatter.formatToParts(targetDate);
        const map = {};
        parts.forEach(p => map[p.type] = p.value);
        return {
            year: parseInt(map.year, 10),
            month: parseInt(map.month, 10) - 1,
            day: parseInt(map.day, 10),
            hours: parseInt(map.hour, 10) % 24,
            minutes: parseInt(map.minute, 10),
            seconds: parseInt(map.second, 10),
            weekday: map.weekday,
            dateObj: targetDate
        };
    } catch (e) {
        const d = (date instanceof Date) ? date : new Date(date);
        return {
            year: d.getFullYear(),
            month: d.getMonth(),
            day: d.getDate(),
            hours: d.getHours(),
            minutes: d.getMinutes(),
            seconds: d.getSeconds(),
            weekday: 'Sun',
            dateObj: d
        };
    }
}

function formatGregorianDate(dateInput, includeWeekday = true) {
    if (!dateInput) return '';
    let d = (dateInput instanceof Date) ? dateInput : parseUtcDate(dateInput);
    if (!d || isNaN(d.getTime())) return String(dateInput);

    const lang = (typeof currentLang !== 'undefined' && currentLang) ? currentLang : 'ar';
    if (lang === 'en') {
        const options = { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Riyadh' };
        if (includeWeekday) options.weekday = 'long';
        return d.toLocaleDateString('en-US', options);
    }
    if (lang === 'bn') {
        const options = { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Riyadh' };
        if (includeWeekday) options.weekday = 'long';
        return d.toLocaleDateString('bn-BD', options);
    }

    const parts = getRiyadhDateParts(d, false);
    const day = parts.day;
    const month = GREGORIAN_ARABIC_MONTHS[parts.month];
    const year = parts.year;
    const dayName = GREGORIAN_WEEKDAY_MAP[parts.weekday] || GREGORIAN_ARABIC_DAYS[parts.dateObj.getDay()] || '';
    if (includeWeekday) {
        return `${dayName}، ${day} ${month} ${year} م`;
    }
    return `${day} ${month} ${year} م`;
}

let liveClockInterval = null;
function updateLiveDateTime() {
    const parts = getRiyadhDateParts(new Date(), true);
    const dateEl = document.getElementById('current-date-display');
    const timeEl = document.getElementById('current-time-display');

    if (dateEl) {
        dateEl.textContent = formatGregorianDate(parts.dateObj, true);
    }

    if (timeEl) {
        const lang = (typeof currentLang !== 'undefined' && currentLang) ? currentLang : 'ar';
        const hours12 = parts.hours % 12 || 12;
        const formattedHours = String(hours12).padStart(2, '0');
        const formattedMinutes = String(parts.minutes).padStart(2, '0');
        const formattedSeconds = String(parts.seconds).padStart(2, '0');
        const period = parts.hours >= 12 ? (lang === 'ar' ? 'م' : 'PM') : (lang === 'ar' ? 'ص' : 'AM');
        
        timeEl.innerHTML = `<span class="font-mono font-bold">${formattedHours}:${formattedMinutes}:${formattedSeconds}</span> <span class="text-[11px] font-sans font-black text-olive-700">${period}</span>`;
    }

    try {
        updateFloristSlaCounters();
    } catch (e) {}
}

function updateFloristSlaCounters() {
    const containers = document.querySelectorAll('.florist-sla-container');
    if (!containers || containers.length === 0) return;
    const now = Date.now();
    let needsReload = false;

    containers.forEach(el => {
        const ts = parseInt(el.getAttribute('data-assigned-ts'), 10);
        if (isNaN(ts)) return;
        const elapsed = Math.max(0, Math.floor((now - ts) / 1000));
        const timeEl = el.querySelector('.florist-sla-time');
        const badgeEl = el.querySelector('.florist-sla-badge');
        const labelEl = el.querySelector('.florist-sla-label');

        if (elapsed < 300) {
            const rem = 300 - elapsed;
            const mm = String(Math.floor(rem / 60)).padStart(2, '0');
            const ss = String(rem % 60).padStart(2, '0');
            if (timeEl) timeEl.textContent = `${mm}:${ss}`;
        } else if (elapsed < 600) {
            const rem = 600 - elapsed;
            const mm = String(Math.floor(rem / 60)).padStart(2, '0');
            const ss = String(rem % 60).padStart(2, '0');
            if (badgeEl && !badgeEl.classList.contains('bg-rose-100')) {
                badgeEl.className = 'florist-sla-badge inline-flex items-center gap-1 text-[10px] bg-rose-100 text-rose-950 border border-rose-400 font-black px-2 py-0.5 rounded-lg shadow-2xs animate-pulse';
            }
            if (labelEl) labelEl.textContent = '⚠️ تنبيه ثانٍ! تحويل بعد:';
            if (timeEl) timeEl.textContent = `${mm}:${ss}`;
        } else {
            if (labelEl) labelEl.textContent = '🔄 جاري التحويل التلقائي...';
            if (timeEl) timeEl.textContent = '';
        }
    });
}

function getFloristAcceptanceSlaHtml(o) {
    if (!o.florist_id || o.status !== 'new' || o.acceptance_status === 'accepted') {
        return '';
    }

    // Deferred outside working hours (1:00 PM - 11:00 PM KSA)
    if (o.acceptance_status === 'deferred_to_shift') {
        let notifyLabel = '1:00 ظهراً';
        if (o.florist_notify_at) {
            const nd = parseUtcDate(o.florist_notify_at);
            if (nd) {
                const nParts = getRiyadhDateParts(nd, false);
                const nowParts = getRiyadhDateParts(new Date(), true);
                if (nParts.day === nowParts.day && nParts.month === nowParts.month) {
                    notifyLabel = 'اليوم 1:00 ظهراً';
                } else {
                    notifyLabel = 'غداً 1:00 ظهراً';
                }
            }
        }
        return `
            <div class="mt-1">
                <span class="inline-flex items-center gap-1 text-[10px] bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold px-2 py-0.5 rounded-lg shadow-2xs" title="الطلب خارج أوقات الدوام (1 ظهراً - 11 مساءً) وسيصل للمنسق تلقائياً مع إشعار الواتساب عند بداية الدوام">
                    <span>🕐 يصل للمنسق بداية الدوام (${notifyLabel})</span>
                </span>
            </div>
        `;
    }

    // Check if future scheduled order
    const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
    if (o.acceptance_status === 'scheduled' || (o.delivery_date && o.delivery_date > todayStr)) {
        return `
            <div class="mt-1">
                <span class="inline-flex items-center gap-1 text-[10px] bg-sky-50 text-sky-800 border border-sky-200 font-bold px-2 py-0.5 rounded-lg shadow-2xs" title="طلب مجدول لتاريخ قادم">
                    <span>📅 مجدول (${o.delivery_date || 'تاريخ لاحق'})</span>
                </span>
            </div>
        `;
    }

    if (o.acceptance_status === 'auto_forwarded') {
        return `
            <div class="mt-1">
                <span class="inline-flex items-center gap-1 text-[10px] bg-purple-50 text-purple-800 border border-purple-200 font-bold px-2 py-0.5 rounded-lg shadow-2xs" title="تم التحويل التلقائي للمنسق البديل">
                    <span>🔄 محول للمنسق البديل</span>
                </span>
            </div>
        `;
    }

    if (o.acceptance_status === 'escalated_to_management') {
        return `
            <div class="mt-1">
                <span class="inline-flex items-center gap-1 text-[10px] bg-rose-50 text-rose-800 border border-rose-200 font-bold px-2 py-0.5 rounded-lg shadow-2xs" title="يتطلب متابعة مباشرة من الإدارة">
                    <span>⚠️ متابعة الإدارة يدوياً</span>
                </span>
            </div>
        `;
    }

    // Pause SLA countdown display outside working hours (1:00 PM - 11:00 PM Riyadh)
    const nowRiyadh = getRiyadhDateParts(new Date(), true);
    if (nowRiyadh.hours < 13 || nowRiyadh.hours >= 23) {
        return `
            <div class="mt-1">
                <span class="inline-flex items-center gap-1 text-[10px] bg-slate-100 text-slate-700 border border-slate-300 font-bold px-2 py-0.5 rounded-lg shadow-2xs" title="أوقات الدوام من 1 ظهراً حتى 11 مساءً - يتوقف العداد تلقائياً خارج الدوام">
                    <span>⏸️ متوقف خارج أوقات العمل (1م - 11م)</span>
                </span>
            </div>
        `;
    }

    const assignedTimeStr = o.florist_assigned_at || o.received_at || o.created_at;
    const assignedDate = parseUtcDate(assignedTimeStr);
    if (!assignedDate) return '';

    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - assignedDate.getTime()) / 1000));
    
    // Step 1: within first 5 minutes (0 - 299s)
    if (elapsedSeconds < 300) {
        const remaining = 300 - elapsedSeconds;
        const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
        const ss = String(remaining % 60).padStart(2, '0');
        return `
            <div class="florist-sla-container mt-1" data-order-id="${o.id}" data-assigned-ts="${assignedDate.getTime()}">
                <span class="florist-sla-badge inline-flex items-center gap-1 text-[10px] bg-amber-50 text-amber-900 border border-amber-300 font-bold px-2 py-0.5 rounded-lg shadow-2xs" title="مهلة قبول الطلب قبل التنبيه الثاني (5 دقائق)">
                    <span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping"></span>
                    <span class="florist-sla-label">مهلة القبول:</span>
                    <span class="florist-sla-time font-mono">${mm}:${ss}</span>
                </span>
            </div>
        `;
    }
    // Step 2: between 5 and 10 minutes (300 - 599s) - Second Alert Active!
    if (elapsedSeconds < 600) {
        const remaining = 600 - elapsedSeconds;
        const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
        const ss = String(remaining % 60).padStart(2, '0');
        return `
            <div class="florist-sla-container mt-1" data-order-id="${o.id}" data-assigned-ts="${assignedDate.getTime()}">
                <span class="florist-sla-badge inline-flex items-center gap-1 text-[10px] bg-rose-100 text-rose-950 border border-rose-400 font-black px-2 py-0.5 rounded-lg shadow-2xs animate-pulse" title="تنبيه ثانٍ! سيتم تحويل الطلب تلقائياً لمنسق آخر">
                    <span class="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                    <span class="florist-sla-label">⚠️ تنبيه ثانٍ! تحويل بعد:</span>
                    <span class="florist-sla-time font-mono">${mm}:${ss}</span>
                </span>
            </div>
        `;
    }
    // Step 3: 10 minutes or more (Auto-Forwarding)
    return `
        <div class="florist-sla-container mt-1" data-order-id="${o.id}" data-assigned-ts="${assignedDate.getTime()}">
            <span class="inline-flex items-center gap-1 text-[10px] bg-purple-100 text-purple-900 border border-purple-300 font-bold px-2 py-0.5 rounded-lg shadow-2xs">
                <span>🔄 جاري التحويل التلقائي للبديل...</span>
            </span>
        </div>
    `;
}

function startLiveClock() {
    if (liveClockInterval) clearInterval(liveClockInterval);
    syncServerTime();
    updateLiveDateTime();
    liveClockInterval = setInterval(updateLiveDateTime, 1000);
}

let isFetchingOrders = false;
let isFetchingDashboard = false;

function startLiveOrdersPolling() {
    if (liveOrdersPollingInterval) clearInterval(liveOrdersPollingInterval);
    liveOrdersPollingInterval = setInterval(() => {
        if (document.hidden || !currentUser) return;
        if (currentActiveTab === 'orders' && !isFetchingOrders) {
            loadOrders();
        } else if (currentActiveTab === 'dashboard' && !isFetchingDashboard) {
            loadDashboardData();
        }
    }, 10000);
}

let allProducts = [];
let allDrivers = [];
let activeOrderFilter = 'all';
let activeInvoiceFilter = 'all';
let currentActiveChatPhone = null;
let waPollingInterval = null;
let liveOrdersPollingInterval = null;
let currentActiveTab = 'dashboard';
let allWhatsAppConversations = [];
let lastChatMessagesCount = 0;

// User Management & Active Session
let currentUser = null;

function isManagerRole(role) {
    const r = role || (currentUser && currentUser.role);
    return ['general_manager', 'operations_manager', 'branch_manager', 'admin', 'manager'].includes(r);
}

function isFaisalUser() {
    if (!currentUser) return false;
    const uname = (currentUser.username || '').toLowerCase();
    const name = (currentUser.name || '').toLowerCase();
    const role = (currentUser.role || '').toLowerCase();
    return uname === 'faisal' || 
           uname.includes('faisal') || 
           name.includes('فيصل') || 
           currentUser.id === 2 || 
           role === 'operations_manager';
}

function canCreateOrders() {
    if (!currentUser) return true;
    const role = (currentUser.role || '').toLowerCase();
    if (role === 'florist' || role.includes('florist')) return false;
    return true;
}
window.canCreateOrders = canCreateOrders;

// Master Application Bootstrapper
function bootApp() {
    try {
        startLiveClock();
    } catch (e) {
        console.error("startLiveClock error:", e);
    }
    if (typeof applyTranslations === 'function') {
        try { applyTranslations(); } catch (e) { console.error("applyTranslations error:", e); }
    }
    initIcons();
    try { initUserProfileMenu(); } catch (e) { console.error("initUserProfileMenu error:", e); }

    // Check login state:
    const isExplicitLoginRoute = window.location.pathname === '/login' || window.location.search.includes('login');
    let savedUser = localStorage.getItem('nabt_current_user');
    if (!savedUser && window.currentUser) {
        savedUser = JSON.stringify(window.currentUser);
    }

    if (!savedUser || isExplicitLoginRoute) {
        currentUser = null;
        showLoginScreen();
    } else {
        try {
            currentUser = JSON.parse(savedUser);
            if (!currentUser || !currentUser.id || !currentUser.role) {
                throw new Error("Invalid session");
            }
            window.currentUser = currentUser;
            hideLoginScreen();
            try { updateUserInterface(); } catch(e){ console.error("updateUserInterface error:", e); }
            try { loadDashboardData(); } catch(e){ console.error("loadDashboardData error:", e); }
            try { loadOrders(); } catch(e){ console.error("loadOrders error:", e); }
            try { loadProducts(); } catch(e){ console.error("loadProducts error:", e); }
            try { loadDrivers(); } catch(e){ console.error("loadDrivers error:", e); }
            try { checkWhatsAppStatus(); } catch(e){ console.error("checkWhatsAppStatus error:", e); }
            try { startLiveOrdersPolling(); } catch(e){ console.error("startLiveOrdersPolling error:", e); }
        } catch (e) {
            console.error("Session initialization error:", e);
            currentUser = null;
            localStorage.removeItem('nabt_current_user');
            showLoginScreen();
        }
    }
}
window.bootApp = bootApp;

// Auto-run whether DOM is still loading or already loaded (handles Cloudflare/async loading perfectly)
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootApp);
} else {
    bootApp();
}

function showLoginScreen() {
    const screen = document.getElementById('login-screen');
    if (screen) {
        screen.classList.remove('hidden');
        screen.style.display = 'flex';
    }
    toggleMobileSidebar(false);
    const idInput = document.getElementById('page-login-identifier');
    const pwdInput = document.getElementById('page-login-password');
    if (idInput) idInput.value = '';
    if (pwdInput) pwdInput.value = '';
    const err = document.getElementById('page-login-error');
    if (err) err.classList.add('hidden');
    initIcons();
}

function hideLoginScreen() {
    const screen = document.getElementById('login-screen');
    if (screen) {
        screen.classList.add('hidden');
        screen.classList.remove('flex');
        screen.style.display = 'none';
        screen.setAttribute('style', 'display: none !important');
    }
    if (window.location.pathname === '/login') {
        try { window.history.replaceState({}, document.title, '/'); } catch(e){}
    }
}

function togglePasswordVisibility(inputId) {
    const input = document.getElementById(inputId);
    if (!input) return;
    input.type = input.type === 'password' ? 'text' : 'password';
}

function handleUserLogout() {
    if (!confirm("هل ترغب في تسجيل الخروج من النظام 🌸؟")) return;
    localStorage.removeItem('nabt_current_user');
    currentUser = null;
    showLoginScreen();
    const idInput = document.getElementById('page-login-identifier');
    const pwdInput = document.getElementById('page-login-password');
    if (idInput) idInput.value = '';
    if (pwdInput) pwdInput.value = '';
    const err = document.getElementById('page-login-error');
    if (err) err.classList.add('hidden');
    // Clear UI tables so no data remains
    const tbody = document.getElementById('orders-table-tbody');
    if (tbody) tbody.innerHTML = '';
    const mobileCards = document.getElementById('orders-mobile-cards');
    if (mobileCards) mobileCards.innerHTML = '';
}

function normalizeArabicDigits(str) {
    if (!str) return '';
    const eastern = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
    const persian = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
    let res = String(str);
    for (let i = 0; i < 10; i++) {
        res = res.split(eastern[i]).join(String(i)).split(persian[i]).join(String(i));
    }
    return res.trim();
}

async function handlePageLogin(event) {
    if (event) {
        try { event.preventDefault(); } catch(e){}
    }
    const rawId = document.getElementById('page-login-identifier')?.value || '';
    const rawPwd = document.getElementById('page-login-password')?.value || '';
    const identifier = normalizeArabicDigits(rawId);
    const password = normalizeArabicDigits(rawPwd);
    const err = document.getElementById('page-login-error');
    const errText = document.getElementById('page-login-error-text');
    const btn = document.getElementById('page-login-submit-btn');

    if (!identifier || !password) {
        if (err) {
            if (errText) errText.textContent = "يرجى إدخال اسم المستخدم أو الجوال وكلمة المرور";
            err.classList.remove('hidden');
            err.style.display = 'flex';
        }
        return;
    }

    if (err) {
        err.classList.add('hidden');
        err.style.display = 'none';
    }
    const originalBtnHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span>جاري التحقق والدخول... 🌸</span>';
    }

    try {
        const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier, password })
        });
        const data = await res.json();

        if (res.ok && data.success) {
            const u = data.user;
            currentUser = {
                role: u.role,
                id: u.id,
                name: u.name,
                username: u.username,
                phone: u.phone
            };
            window.currentUser = currentUser;
            try {
                localStorage.setItem('nabt_current_user', JSON.stringify(currentUser));
            } catch(e){}
            
            hideLoginScreen();
            try { updateUserInterface(); } catch(e){}
            
            // Safe post-login data loading
            try { loadOrders(); } catch(e){}
            try { loadDashboardData(); } catch(e){}
            try { loadProducts(); } catch(e){}
            try { loadDrivers(); } catch(e){}
            try { checkWhatsAppStatus(); } catch(e){}
            try { startLiveOrdersPolling(); } catch(e){}
            try { loadPurchases(); } catch(e){}
            try { if (typeof loadCreativeTasks === 'function') loadCreativeTasks(); } catch(e){}
        } else {
            if (err) {
                if (errText) errText.textContent = data.detail || "اسم المستخدم أو كلمة المرور غير صحيحة";
                err.classList.remove('hidden');
                err.style.display = 'flex';
            }
        }
    } catch (e) {
        console.error("Login request error:", e);
        if (err) {
            if (errText) errText.textContent = "تعذر الاتصال بالخادم، يرجى المحاولة مرة أخرى";
            err.classList.remove('hidden');
            err.style.display = 'flex';
        }
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = originalBtnHtml || '<span>تسجيل الدخول للمحل 🌸</span>';
        }
    }
}
window.handlePageLogin = handlePageLogin;

function quickLoginUser(username, password) {
    const idInput = document.getElementById('page-login-identifier');
    const pwdInput = document.getElementById('page-login-password');
    if (idInput) idInput.value = username;
    if (pwdInput) pwdInput.value = password;
    handlePageLogin();
}
window.quickLoginUser = quickLoginUser;

let _iconRafId = null;
function initIcons() {
    if (typeof lucide !== 'undefined' && lucide.createIcons) {
        if (_iconRafId) cancelAnimationFrame(_iconRafId);
        _iconRafId = requestAnimationFrame(() => {
            try {
                lucide.createIcons();
            } catch (e) {
                console.warn("Lucide createIcons warning:", e);
            }
        });
    }
}

// MOBILE DRAWER TOGGLE
function toggleMobileSidebar(forceState = null) {
    const sidebar = document.getElementById('sidebar-main');
    const overlay = document.getElementById('mobile-sidebar-overlay');
    if (!sidebar) return;

    const isOpen = sidebar.classList.contains('mobile-open');
    const shouldOpen = (forceState !== null) ? forceState : !isOpen;

    if (shouldOpen) {
        sidebar.classList.add('mobile-open');
        if (overlay) overlay.classList.remove('hidden');
    } else {
        sidebar.classList.remove('mobile-open');
        if (overlay) overlay.classList.add('hidden');
    }
}

// TAB NAVIGATION
function switchTab(tabId) {
    // Auto close mobile drawer when user picks a section
    toggleMobileSidebar(false);

    // Florist Protection: Cannot access Invoices or Expenses
    if (currentUser && currentUser.role === 'florist' && (tabId === 'invoices' || tabId === 'expenses')) {
        tabId = 'orders';
    }

    // WhatsApp Hub & Connection Protection: Faisal ONLY
    if (tabId === 'whatsapp' && !isFaisalUser()) {
        alert("عذراً! قسم ومركز الواتس اب مخصص لحساب (فيصل) فقط.");
        tabId = 'dashboard';
    }

    // Forward any legacy creative-tasks or regulations request directly
    if (tabId === 'creative-tasks') {
        tabId = 'monthly-targets';
    }
    if (tabId === 'regulations') {
        tabId = 'dashboard';
    }

    currentActiveTab = tabId;

    const tabs = ['dashboard', 'orders', 'whatsapp', 'invoices', 'drivers', 'customers', 'expenses', 'products', 'employees', 'purchases', 'monthly-targets', 'evaluations', 'daily-reports'];
    tabs.forEach(t => {
        const view = document.getElementById(`view-${t}`);
        const nav = document.getElementById(`nav-${t}`);
        if (view) view.classList.add('hidden');
        if (nav) {
            nav.classList.remove('bg-olive-700', 'text-cream-50', 'shadow-md', 'shadow-olive-950/40');
            nav.classList.add('text-cream-200/80', 'hover:bg-olive-800', 'hover:text-white');
        }
    });

    const activeView = document.getElementById(`view-${tabId}`);
    const activeNav = document.getElementById(`nav-${tabId}`);
    if (activeView) activeView.classList.remove('hidden');
    if (activeNav) {
        activeNav.classList.add('bg-olive-700', 'text-cream-50', 'shadow-md', 'shadow-olive-950/40');
        activeNav.classList.remove('text-cream-200/80', 'hover:bg-olive-800', 'hover:text-white');
    }

    // Always scroll smoothly to top when switching sections
    const mainContainer = document.getElementById('main-container');
    if (mainContainer) {
        mainContainer.scrollTop = 0;
    }
    window.scrollTo(0, 0);

    // Update header title
    const titles = {
        dashboard: { title: (typeof t === 'function' ? t('nav_dashboard', 'لوحة التحكم') : 'لوحة التحكم'), icon: 'layout-dashboard' },
        orders: { title: (typeof t === 'function' ? t('orders_title', 'إدارة الطلبات وتنسيق الورد') : 'إدارة الطلبات وتنسيق الورد'), icon: 'shopping-bag' },
        whatsapp: { title: (typeof t === 'function' ? t('nav_whatsapp', 'مركز محادثات الواتس اب') : 'مركز محادثات الواتس اب'), icon: 'message-circle' },
        invoices: { title: (typeof t === 'function' ? t('nav_invoices', 'الحسابات والفواتير وسندات القبض') : 'الحسابات والفواتير وسندات القبض'), icon: 'receipt' },
        drivers: { title: (typeof t === 'function' ? t('nav_drivers', 'إدارة المناديب والتوصيل') : 'إدارة المناديب والتوصيل'), icon: 'truck' },
        customers: { title: (typeof t === 'function' ? t('nav_customers', 'إدارة العملاء والمناسبات') : 'إدارة العملاء والمناسبات'), icon: 'users' },
        expenses: { title: (typeof t === 'function' ? t('nav_expenses', 'المصروفات والأرباح الصافية') : 'المصروفات والأرباح الصافية'), icon: 'wallet' },
        products: { title: (typeof t === 'function' ? t('nav_products', 'كتالوج الورد والهدايا') : 'كتالوج الورد والهدايا'), icon: 'boxes' },
        employees: { title: (typeof t === 'function' ? t('nav_employees', 'إدارة المنسقين والموظفين والإجازات') : 'إدارة المنسقين والموظفين والإجازات'), icon: 'user-check' },
        purchases: { title: (typeof t === 'function' ? t('nav_purchases', 'طلبات المشتريات والتعميد والموافقات') : 'طلبات المشتريات والتعميد والموافقات'), icon: 'shopping-cart' },
        'creative-tasks': { title: (typeof t === 'function' ? t('nav_monthly_targets', 'مهام وأهداف الشهر') : 'مهام وأهداف الشهر'), icon: 'check-square' },
        'monthly-targets': { title: (typeof t === 'function' ? t('nav_monthly_targets', 'مهام وأهداف الشهر') : 'مهام وأهداف الشهر'), icon: 'check-square' },
        evaluations: { title: 'تقييم إنجاز المنسقين والطلبات', icon: 'award' },
        'daily-reports': { title: 'التقرير اليومي للموظفين والمنسقين', icon: 'clipboard-list' }
    };

    const header = document.getElementById('current-tab-title');
    if (header && titles[tabId]) {
        header.innerHTML = `<i data-lucide="${titles[tabId].icon}" class="w-5 h-5 text-terracotta-600"></i> ${titles[tabId].title}`;
    }

    // Trigger tab-specific refresh
    if (waPollingInterval) {
        clearInterval(waPollingInterval);
        waPollingInterval = null;
    }

    if (tabId === 'dashboard') loadDashboardData();
    if (tabId === 'orders') loadOrders();
    if (tabId === 'whatsapp') {
        if (window.innerWidth < 768 && !currentActiveChatPhone) {
            backToWhatsAppConversationsList();
        }
        loadWhatsAppConversations();
        waPollingInterval = setInterval(pollWhatsAppLive, 4000);
    }
    if (tabId === 'invoices') loadInvoices();
    if (tabId === 'drivers') loadDriversView();
    if (tabId === 'customers') loadCustomers();
    if (tabId === 'expenses') loadExpenses();
    if (tabId === 'products') loadProducts();
    if (tabId === 'employees') { loadEmployees(); loadLeaves(); }
    if (tabId === 'purchases') loadPurchases();
    if (tabId === 'creative-tasks') loadCreativeTasks();
    if (tabId === 'monthly-targets') loadMonthlyTargets();
    if (tabId === 'evaluations') loadEmployeeEvaluations();
    if (tabId === 'daily-reports') loadDailyReports();

    initIcons();
}

// 1. DASHBOARD LOGIC
async function loadDashboardData() {
    if (isFetchingDashboard) return;
    isFetchingDashboard = true;
    try {
        let statsUrl = '/api/dashboard/stats';
        if (currentUser && currentUser.role === 'florist' && currentUser.id) {
            statsUrl += `?florist_id=${currentUser.id}`;
        }
        const res = await fetch(statsUrl);
        const data = await res.json();

        // Cards Population
        if (currentUser && currentUser.role === 'florist') {
            const elToday = document.getElementById('dash-florist-today-orders');
            const elPrep = document.getElementById('dash-florist-preparing-orders');
            const elReady = document.getElementById('dash-florist-ready-orders');
            const elMonth = document.getElementById('dash-florist-month-orders');
            if (elToday) elToday.textContent = data.today_orders_count;
            if (elPrep) elPrep.textContent = data.status_counts.preparing || 0;
            if (elReady) elReady.textContent = (data.status_counts.ready || 0);
            if (elMonth) elMonth.textContent = data.monthly_orders_count;
        } else {
            const elTodaySales = document.getElementById('dash-today-sales');
            const elTodayCount = document.getElementById('dash-today-orders-count');
            const elMonthSales = document.getElementById('dash-month-sales');
            const elMonthCount = document.getElementById('dash-month-orders-count');
            const elUnpaid = document.getElementById('dash-unpaid-invoices');
            const elProfit = document.getElementById('dash-net-profit');

            if (elTodaySales) elTodaySales.textContent = `${data.today_sales.toLocaleString()} ر.س`;
            if (elTodayCount) elTodayCount.textContent = data.today_orders_count;
            if (elMonthSales) elMonthSales.textContent = `${data.monthly_sales.toLocaleString()} ر.س`;
            if (elMonthCount) elMonthCount.textContent = data.monthly_orders_count;
            if (elUnpaid) elUnpaid.textContent = `${data.total_unpaid.toLocaleString()} ر.س`;
            if (elProfit) elProfit.textContent = `${data.net_profit.toLocaleString()} ر.س`;
        }

        // Status counts
        const sc = data.status_counts;
        document.getElementById('status-count-new').textContent = sc.new || 0;
        document.getElementById('status-count-preparing').textContent = sc.preparing || 0;
        document.getElementById('status-count-ready').textContent = sc.ready || 0;
        document.getElementById('status-count-out_for_delivery').textContent = sc.out_for_delivery || 0;
        document.getElementById('status-count-delivered').textContent = sc.delivered || 0;
        document.getElementById('status-count-cancelled').textContent = sc.cancelled || 0;

        const badgeNavOrders = document.getElementById('badge-nav-orders');
        if (badgeNavOrders) {
            badgeNavOrders.textContent = (currentUser && currentUser.role === 'florist')
                ? ((sc.new || 0) + (sc.preparing || 0))
                : ((sc.new || 0) + (sc.preparing || 0) + (sc.out_for_delivery || 0));
            const badgeBottom = document.getElementById('badge-bottom-orders');
            if (badgeBottom) badgeBottom.textContent = badgeNavOrders.textContent;
        }

        // Urgent Orders Table & Mobile Cards
        const tbody = document.getElementById('dash-urgent-orders-tbody');
        const urgentMobile = document.getElementById('dash-urgent-mobile-cards');
        if (tbody) tbody.innerHTML = '';
        if (urgentMobile) urgentMobile.innerHTML = '';

        if (data.urgent_orders.length === 0) {
            if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="text-center py-6 text-slate-400 text-xs">لا توجد طلبات جارية معلقة حالياً 🌸</td></tr>`;
            if (urgentMobile) urgentMobile.innerHTML = `<div class="p-4 bg-white rounded-xl border border-cream-200 text-center text-slate-400 text-xs">لا توجد طلبات جارية معلقة حالياً 🌸</div>`;
        } else {
            data.urgent_orders.forEach(o => {
                const typeBadge = o.order_type === 'large_event'
                    ? `<span class="inline-block mr-1 px-1.5 py-0.5 text-[10px] bg-purple-100 text-purple-800 rounded font-bold border border-purple-200">طلب خاص ✨${o.event_name ? ` (${o.event_name})` : ''}</span>`
                    : `<span class="inline-block mr-1 px-1.5 py-0.5 text-[10px] bg-emerald-50 text-emerald-800 rounded font-medium border border-emerald-100">طلب يومي 🌸</span>`;

                const deliveryDateDisplay = o.delivery_date ? `${o.delivery_date}${o.delivery_time_slot ? ' (' + o.delivery_time_slot + ')' : ''}` : (o.delivery_time_slot || 'اليوم');

                // Desktop row
                if (tbody) {
                    const tr = document.createElement('tr');
                    tr.className = 'hover:bg-slate-50 transition-colors text-xs';
                    tr.innerHTML = `
                        <td class="py-2.5 px-3 font-bold text-slate-800">
                            <div>${o.order_number}</div>
                            <div class="mt-0.5">${typeBadge}</div>
                        </td>
                        <td class="py-2.5 px-3">
                            <strong class="text-slate-800">${o.customer_name}</strong>
                            ${o.recipient_name && o.recipient_name !== o.customer_name ? `<span class="block text-[11px] text-slate-500">لـ: ${o.recipient_name}</span>` : ''}
                        </td>
                        <td class="py-2.5 px-3 font-medium text-slate-600">${deliveryDateDisplay}</td>
                        <td class="py-2.5 px-3 font-medium text-slate-700">${o.driver_name || '<span class="text-amber-600">غير معين</span>'}</td>
                        <td class="py-2.5 px-3 font-black text-slate-900">${currentUser && currentUser.role === 'florist' ? '-' : `${o.total_amount} ر.س`}</td>
                        <td class="py-2.5 px-3">${renderStatusBadge(o.status)}</td>
                        <td class="py-2.5 px-3 text-center">
                            <div class="inline-flex items-center gap-1.5 justify-center">
                                <button onclick="openOrderDetailModal(${o.id})" title="عرض تفاصيل الطلب" class="p-1 rounded-lg bg-slate-100 hover:bg-olive-100 text-olive-800 border border-slate-200 cursor-pointer">
                                    <i data-lucide="eye" class="w-3.5 h-3.5"></i>
                                </button>
                                <button onclick="printOrderDetails(${o.id})" title="طباعة تفاصيل الطلب" class="text-[11px] bg-olive-50 hover:bg-olive-100 text-olive-900 font-bold px-2 py-1 rounded-lg border border-olive-200 cursor-pointer flex items-center gap-1">
                                    <i data-lucide="printer" class="w-3 h-3"></i>
                                    <span>طباعة</span>
                                </button>
                                <button onclick="advanceOrderStatus(${o.id}, '${o.status}')" class="text-[11px] bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold px-2.5 py-1 rounded-lg border border-brand-200 cursor-pointer">
                                    ${getNextStatusLabel(o.status)}
                                </button>
                            </div>
                        </td>
                    `;
                    tbody.appendChild(tr);
                }

                // Mobile card (100% full width, perfect on mobile)
                if (urgentMobile) {
                    const card = document.createElement('div');
                    card.className = 'mobile-card bg-cream-50/70 p-3.5 rounded-2xl border border-cream-200 shadow-xs space-y-2';
                    card.innerHTML = `
                        <div class="flex items-center justify-between border-b border-cream-200/60 pb-2">
                            <div>
                                <span class="font-bold text-xs text-olive-900">${o.order_number}</span>
                                <div class="mt-0.5">${typeBadge}</div>
                            </div>
                            <div>${renderStatusBadge(o.status)}</div>
                        </div>
                        <div class="text-xs">
                            <strong class="text-slate-800 block">${o.customer_name}</strong>
                            ${o.recipient_name && o.recipient_name !== o.customer_name ? `<span class="text-[11px] text-slate-500 block">لـ: ${o.recipient_name}</span>` : ''}
                        </div>
                        <div class="flex items-center justify-between text-xs text-slate-600">
                            <span>موعد التسليم: <strong>${deliveryDateDisplay}</strong></span>
                            <span>المندوب: <strong>${o.driver_name || 'غير معين'}</strong></span>
                        </div>
                        ${(!currentUser || currentUser.role !== 'florist') ? `<div class="text-xs font-black text-slate-900">${o.total_amount} ر.س</div>` : ''}
                        <div class="pt-2 border-t border-cream-200/60 flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2">
                                <button onclick="openOrderDetailModal(${o.id})" class="text-xs text-olive-700 hover:underline font-bold flex items-center gap-1 cursor-pointer">
                                    <i data-lucide="eye" class="w-3.5 h-3.5"></i> التفاصيل
                                </button>
                                <button onclick="printOrderDetails(${o.id})" class="text-xs bg-olive-50 hover:bg-olive-100 text-olive-900 border border-olive-200 px-2 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer">
                                    <i data-lucide="printer" class="w-3 h-3"></i> طباعة
                                </button>
                            </div>
                            <button onclick="advanceOrderStatus(${o.id}, '${o.status}')" class="text-xs bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold px-3 py-1.5 rounded-lg border border-brand-200 cursor-pointer">
                                ${getNextStatusLabel(o.status)}
                            </button>
                        </div>
                    `;
                    urgentMobile.appendChild(card);
                }
            });
        }

        // Special Orders & Occasions list
        const occList = document.getElementById('dash-occasions-list');
        occList.innerHTML = '';
        const specialOrders = data.special_orders || [];
        const occasions = data.upcoming_occasions || [];

        if (specialOrders.length === 0 && occasions.length === 0) {
            occList.innerHTML = `<p class="text-xs text-slate-400 py-3 text-center">لا توجد طلبات خاصة أو مناسبات قادمة مسجلة حالياً</p>`;
        } else {
            // First render Special Orders (الطلبات الخاصة والفعاليات)
            specialOrders.forEach(sp => {
                const div = document.createElement('div');
                div.className = 'p-3 bg-gradient-to-br from-amber-50/70 to-orange-50/40 border border-amber-200/80 rounded-xl space-y-1.5 text-xs shadow-xs hover:border-amber-300 transition-all';
                
                const eventTitle = sp.event_name ? sp.event_name : `طلب خاص #${sp.order_number}`;
                const venueText = sp.event_venue ? `<span class="text-slate-600 block text-[11px]"><i data-lucide="map-pin" class="w-3 h-3 inline text-amber-600 ml-0.5"></i> ${sp.event_venue}</span>` : '';
                
                div.innerHTML = `
                    <div class="flex items-center justify-between">
                        <div class="flex items-center gap-1.5">
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-200 text-amber-900 flex items-center gap-1">
                                <i data-lucide="sparkles" class="w-2.5 h-2.5 text-amber-700"></i>
                                طلب خاص
                            </span>
                            <span class="font-mono font-bold text-slate-700 text-[11px]">#${sp.order_number}</span>
                        </div>
                        <span class="font-black text-brand-800 text-xs">${sp.total_amount ? sp.total_amount.toFixed(2) + ' ر.س' : ''}</span>
                    </div>
                    <div>
                        <strong class="text-slate-900 text-xs block">${eventTitle}</strong>
                        ${venueText}
                        <span class="text-slate-500 text-[11px] block">العميل: ${sp.customer_name}</span>
                    </div>
                    <div class="flex items-center justify-between pt-1 border-t border-amber-200/50 text-[11px]">
                        <span class="text-amber-800 font-bold flex items-center gap-1">
                            <i data-lucide="calendar" class="w-3 h-3"></i>
                            ${sp.delivery_date} ${sp.delivery_time_slot ? `(${sp.delivery_time_slot})` : ''}
                        </span>
                        <div class="flex items-center gap-1">
                            <button onclick="openOrderDetailModal(${sp.id})" class="text-xs bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 px-2 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer">
                                التفاصيل 🔍
                            </button>
                            <button onclick="printOrderDetails(${sp.id})" title="طباعة تفاصيل الطلب" class="text-xs bg-olive-800 hover:bg-olive-900 text-white px-2 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer">
                                <i data-lucide="printer" class="w-3 h-3"></i>
                                <span>طباعة</span>
                            </button>
                            ${sp.customer_phone ? `
                            <button onclick="openWhatsAppChatDirect('${sp.customer_phone}', '${sp.customer_name}', 'أهلاً بك عميلنا العزيز ${sp.customer_name} من نبت للورد 🌸 بخصوص طلبكم الخاص (${eventTitle})')" class="text-emerald-700 bg-white border border-emerald-300 hover:bg-emerald-50 px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer">
                                <i data-lucide="message-circle" class="w-3 h-3 text-emerald-600"></i>
                            </button>` : ''}
                        </div>
                    </div>
                `;
                occList.appendChild(div);
            });

            // Then render registered customer occasions if any
            occasions.forEach(occ => {
                const div = document.createElement('div');
                div.className = 'p-3 bg-purple-50/50 border border-purple-100 rounded-xl flex items-center justify-between text-xs';
                div.innerHTML = `
                    <div>
                        <strong class="text-slate-800 block">${occ.customer_name}</strong>
                        <span class="text-purple-700 font-semibold">${occ.occasion_type} - ${occ.date}</span>
                        ${occ.notes ? `<p class="text-[11px] text-slate-500 mt-0.5">${occ.notes}</p>` : ''}
                    </div>
                    <button onclick="openWhatsAppChatDirect('${occ.customer_phone}', '${occ.customer_name}', 'أهلاً بك عميلنا العزيز ${occ.customer_name} من نبت للورد 🌸 نقترب من مناسبة (${occ.occasion_type})، يسعدنا تقديم خصم خاص على تشكيلة الورود المميزة!')" class="text-emerald-700 bg-white border border-emerald-300 hover:bg-emerald-50 px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1">
                        <i data-lucide="message-circle" class="w-3 h-3 text-emerald-600"></i>
                        واتساب
                    </button>
                `;
                occList.appendChild(div);
            });
        }

        // Top Products
        const prodList = document.getElementById('dash-top-products-list');
        prodList.innerHTML = '';
        data.top_products.forEach(p => {
            const div = document.createElement('div');
            div.className = 'flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0';
            div.innerHTML = `
                <span class="text-slate-700 font-medium truncate max-w-[200px]">${p.product_name}</span>
                <span class="text-brand-700 font-bold bg-brand-50 px-2 py-0.5 rounded-full">${p.total_qty} ورد</span>
            `;
            prodList.appendChild(div);
        });

        initIcons();
    } catch (err) {
        console.error("Dashboard stats error:", err);
    } finally {
        isFetchingDashboard = false;
    }
}

// USER PROFILE MENU & ROLE-BASED VISIBILITY
function toggleUserSwitchDropdown() {
    const dropdown = document.getElementById('user-switch-dropdown');
    if (!dropdown) return;
    dropdown.classList.toggle('hidden');
}

function initUserProfileMenu() {
    // Close dropdown on outside click
    document.addEventListener('click', (e) => {
        const btn = document.getElementById('current-user-btn');
        const dropdown = document.getElementById('user-switch-dropdown');
        if (dropdown && !dropdown.classList.contains('hidden')) {
            if (!dropdown.contains(e.target) && !btn?.contains(e.target)) {
                dropdown.classList.add('hidden');
            }
        }
    });
}

// ========================================================
// AUTHENTICATION & PASSWORD MANAGEMENT
// ========================================================

function openChangePasswordModal() {
    const dropdown = document.getElementById('user-switch-dropdown');
    if (dropdown) dropdown.classList.add('hidden');

    const subtitle = document.getElementById('pwd-modal-user-subtitle');
    if (subtitle) {
        const uname = currentUser.username || (currentUser.id === 1 ? 'yasser' : currentUser.id === 2 ? 'faisal' : currentUser.id === 3 ? 'nader' : currentUser.id === 4 ? 'omar' : 'rico');
        subtitle.textContent = `تغيير كلمة المرور لحساب: ${currentUser.name} (@${uname})`;
    }

    // Reset inputs
    document.getElementById('pwd-current-input').value = '';
    document.getElementById('pwd-new-input').value = '';
    document.getElementById('pwd-confirm-input').value = '';

    const err = document.getElementById('pwd-error-msg');
    const succ = document.getElementById('pwd-success-msg');
    if (err) { err.classList.add('hidden'); err.textContent = ''; }
    if (succ) { succ.classList.add('hidden'); succ.textContent = ''; }

    openModal('modal-change-password');
}

async function handleFormChangePassword(event) {
    event.preventDefault();
    const currPwd = document.getElementById('pwd-current-input').value.trim();
    const newPwd = document.getElementById('pwd-new-input').value.trim();
    const confirmPwd = document.getElementById('pwd-confirm-input').value.trim();

    const err = document.getElementById('pwd-error-msg');
    const succ = document.getElementById('pwd-success-msg');
    if (err) err.classList.add('hidden');
    if (succ) succ.classList.add('hidden');

    if (newPwd !== confirmPwd) {
        if (err) {
            err.textContent = "⚠️ كلمة المرور الجديدة وتأكيدها غير متطابقين!";
            err.classList.remove('hidden');
        }
        return;
    }

    if (newPwd.length < 3) {
        if (err) {
            err.textContent = "⚠️ يجب أن تتكون كلمة المرور من 3 خانات على الأقل";
            err.classList.remove('hidden');
        }
        return;
    }

    try {
        const res = await fetch('/api/auth/change-password', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                employee_id: currentUser.id || 1,
                current_password: currPwd,
                new_password: newPwd
            })
        });

        const data = await res.json();
        if (res.ok && data.success) {
            if (succ) {
                succ.textContent = `✅ ${data.message}`;
                succ.classList.remove('hidden');
            }
            setTimeout(() => {
                closeModal('modal-change-password');
                alert("✨ تم حفظ وتغيير كلمة المرور الجديدة بنجاح!");
            }, 1000);
        } else {
            if (err) {
                err.textContent = `❌ ${data.detail || 'تعذر تغيير كلمة المرور'}`;
                err.classList.remove('hidden');
            }
        }
    } catch (e) {
        console.error("Change password error:", e);
        if (err) {
            err.textContent = "❌ حدث خطأ في الاتصال بالخادم";
            err.classList.remove('hidden');
        }
    }
}

function updateUserInterface() {
    if (!currentUser) return;

    const avatar = document.getElementById('current-user-avatar');
    const nameEl = document.getElementById('current-user-name');
    const roleBadgeEl = document.getElementById('current-user-role-badge');

    const menuAvatar = document.getElementById('menu-user-avatar');
    const menuName = document.getElementById('menu-user-name');
    const menuRole = document.getElementById('menu-user-role');

    const floristBanner = document.getElementById('florist-mode-banner');
    const floristBannerTitle = document.getElementById('florist-banner-title');
    const floristBannerDesc = document.getElementById('florist-banner-desc');

    // Navigation elements to hide/show for florist
    const navInvoices = document.getElementById('nav-invoices');
    const navExpenses = document.getElementById('nav-expenses');

    // Dashboard elements
    const dashAccountingBanner = document.getElementById('dash-accounting-banner');
    const dashAdminCards = document.getElementById('dash-admin-kpi-cards');
    const dashFloristCards = document.getElementById('dash-florist-kpi-cards');
    const dashOrderFlowTitle = document.getElementById('dash-order-flow-title');
    const dashUrgentTableTitle = document.getElementById('dash-urgent-table-title');
    const dashUrgentTableContainer = document.getElementById('dash-urgent-table-container');
    const dashSideWidgets = document.getElementById('dash-side-widgets');

    const isManager = isManagerRole(currentUser.role);

    if (currentUser.role === 'florist') {
        const initial = (currentUser.name || 'م').charAt(0);
        if (avatar) {
            avatar.textContent = initial;
            avatar.className = 'w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-tr from-purple-700 to-pink-600 text-white flex items-center justify-center font-bold text-xs shadow-xs';
        }
        if (nameEl) nameEl.textContent = currentUser.name;
        if (roleBadgeEl) {
            roleBadgeEl.className = 'text-[10px] text-purple-600 font-semibold flex items-center gap-1';
            roleBadgeEl.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-purple-500"></span> يوزر منسق ورد 🌸 (طلباتي فقط)';
        }

        if (menuAvatar) {
            menuAvatar.textContent = initial;
            menuAvatar.className = 'w-9 h-9 rounded-full bg-purple-700 text-white flex items-center justify-center font-bold text-xs shadow-xs';
        }
        if (menuName) menuName.textContent = currentUser.name;
        if (menuRole) menuRole.textContent = 'منسق ورد 🌸 (طلباتي فقط)';

        // Show florist banner
        if (floristBanner) {
            floristBanner.classList.remove('hidden');
            if (floristBannerTitle) floristBannerTitle.textContent = `لوحة مهام المنسق (${currentUser.name}) 🌸`;
            if (floristBannerDesc) floristBannerDesc.textContent = `الطلبات المسندة إليك للبدء بتنسيقها وتجهيزها.`;
        }

        // HIDE Invoices & Expenses from Sidebar Navigation
        if (navInvoices) navInvoices.classList.add('hidden');
        if (navExpenses) navExpenses.classList.add('hidden');

        // DASHBOARD: Hide accounting live sync banner & store financial KPI cards
        if (dashAccountingBanner) dashAccountingBanner.classList.add('hidden');
        if (dashAdminCards) dashAdminCards.classList.add('hidden');
        if (dashFloristCards) dashFloristCards.classList.remove('hidden');

        // Update Dashboard Titles for Florist
        if (dashOrderFlowTitle) dashOrderFlowTitle.textContent = 'متابعة تدفق وحالات طلباتي المسندة 🌸';
        if (dashUrgentTableTitle) dashUrgentTableTitle.textContent = 'طلباتي المستعجلة والمقررة اليوم للتنسيق 🌸';

        // Focus dashboard on florist urgent table (full width)
        if (dashSideWidgets) dashSideWidgets.classList.add('hidden');
        if (dashUrgentTableContainer) {
            dashUrgentTableContainer.classList.remove('lg:col-span-2');
            dashUrgentTableContainer.classList.add('lg:col-span-3');
        }

        // If currently viewing hidden invoices or expenses, redirect immediately to orders
        const viewInvoices = document.getElementById('view-invoices');
        const viewExpenses = document.getElementById('view-expenses');
        if ((viewInvoices && !viewInvoices.classList.contains('hidden')) || (viewExpenses && !viewExpenses.classList.contains('hidden'))) {
            switchTab('orders');
        }

    } else {
        // MANAGERS: ياسر (مدير عام)، فيصل (مدير تشغيلي)، نادر (مدير فرع)
        let initial = 'م';
        let roleBadgeText = 'إدارة النظام • صلاحيات شاملة 🛡️';
        let roleBadgeClass = 'text-[10px] text-slate-700 font-semibold flex items-center gap-1';
        let dotColor = 'bg-slate-500';
        let avatarBg = 'from-slate-800 to-slate-900';
        let menuRoleText = 'إدارة النظام 👑';

        if (currentUser.role === 'general_manager') {
            initial = 'ي';
            roleBadgeText = 'المدير العام • صلاحيات شاملة 👑';
            roleBadgeClass = 'text-[10px] text-amber-700 font-semibold flex items-center gap-1';
            dotColor = 'bg-amber-500';
            avatarBg = 'from-amber-600 to-amber-700';
            menuRoleText = 'المدير العام (صلاحيات شاملة) 👑';
        } else if (currentUser.role === 'operations_manager') {
            initial = 'ف';
            roleBadgeText = 'مدير تشغيلي • صلاحيات شاملة ⚙️';
            roleBadgeClass = 'text-[10px] text-emerald-700 font-semibold flex items-center gap-1';
            dotColor = 'bg-emerald-500';
            avatarBg = 'from-slate-900 to-olive-800';
            menuRoleText = 'مدير تشغيلي (صلاحيات شاملة) ⚙️';
        } else if (currentUser.role === 'branch_manager') {
            initial = 'ن';
            roleBadgeText = 'مدير الفرع • صلاحيات شاملة 🏢';
            roleBadgeClass = 'text-[10px] text-blue-700 font-semibold flex items-center gap-1';
            dotColor = 'bg-blue-500';
            avatarBg = 'from-blue-700 to-indigo-800';
            menuRoleText = 'مدير الفرع (صلاحيات شاملة) 🏢';
        }

        if (avatar) {
            avatar.textContent = initial;
            avatar.className = `w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-tr ${avatarBg} text-white flex items-center justify-center font-bold text-xs shadow-xs`;
        }
        if (nameEl) nameEl.textContent = currentUser.name || 'المدير';
        if (roleBadgeEl) {
            roleBadgeEl.className = roleBadgeClass;
            roleBadgeEl.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${dotColor}"></span> ${roleBadgeText}`;
        }

        if (menuAvatar) {
            menuAvatar.textContent = initial;
            menuAvatar.className = `w-9 h-9 rounded-full bg-gradient-to-tr ${avatarBg} text-white flex items-center justify-center font-bold text-xs shadow-xs`;
        }
        if (menuName) menuName.textContent = currentUser.name || 'المدير';
        if (menuRole) menuRole.textContent = menuRoleText;

        if (floristBanner) floristBanner.classList.add('hidden');

        // SHOW Invoices & Expenses for Managers
        if (navInvoices) navInvoices.classList.remove('hidden');
        if (navExpenses) navExpenses.classList.remove('hidden');

        // DASHBOARD: Show full admin/manager dashboard
        if (dashAccountingBanner) dashAccountingBanner.classList.remove('hidden');
        if (dashAdminCards) dashAdminCards.classList.remove('hidden');
        if (dashFloristCards) dashFloristCards.classList.add('hidden');

        if (dashOrderFlowTitle) dashOrderFlowTitle.textContent = (typeof t === 'function' ? t('order_flow_title', 'متابعة تدفق وحالات الطلبات في المحل') : 'متابعة تدفق وحالات الطلبات في المحل');
        if (dashUrgentTableTitle) dashUrgentTableTitle.textContent = 'الطلبات الجارية والتوصيل (اليوم والقادمة)';

        if (dashSideWidgets) dashSideWidgets.classList.remove('hidden');
        if (dashUrgentTableContainer) {
            dashUrgentTableContainer.classList.add('lg:col-span-2');
            dashUrgentTableContainer.classList.remove('lg:col-span-3');
        }
    }

    const clearOrdersBtn = document.getElementById('btn-clear-all-orders');
    if (clearOrdersBtn) {
        if (isManagerRole(currentUser.role)) {
            clearOrdersBtn.classList.remove('hidden');
            clearOrdersBtn.classList.add('flex');
        } else {
            clearOrdersBtn.classList.add('hidden');
            clearOrdersBtn.classList.remove('flex');
        }
    }

    // New Order Buttons: Only Managers (Yasser, Faisal, Nader), completely hidden for Florists
    const btnTopNewOrder = document.getElementById('btn-top-new-order');
    const btnOrdersNewOrder = document.getElementById('btn-orders-new-order');
    const allowOrders = canCreateOrders();

    if (allowOrders) {
        if (btnTopNewOrder) {
            btnTopNewOrder.classList.remove('hidden');
            btnTopNewOrder.classList.add('flex');
        }
        if (btnOrdersNewOrder) {
            btnOrdersNewOrder.classList.remove('hidden');
            btnOrdersNewOrder.classList.add('flex');
        }
    } else {
        if (btnTopNewOrder) {
            btnTopNewOrder.classList.add('hidden');
            btnTopNewOrder.classList.remove('flex');
        }
        if (btnOrdersNewOrder) {
            btnOrdersNewOrder.classList.add('hidden');
            btnOrdersNewOrder.classList.remove('flex');
        }
    }

    // WhatsApp Hub: Faisal ONLY per owner request
    const navWhatsApp = document.getElementById('nav-whatsapp');
    const mobileBottomWhatsApp = document.getElementById('mobile-bottom-whatsapp');

    if (isFaisalUser()) {
        if (navWhatsApp) navWhatsApp.classList.remove('hidden');
        if (mobileBottomWhatsApp) mobileBottomWhatsApp.classList.remove('hidden');
    } else {
        if (navWhatsApp) navWhatsApp.classList.add('hidden');
        if (mobileBottomWhatsApp) mobileBottomWhatsApp.classList.add('hidden');

        if (currentActiveTab === 'whatsapp') {
            switchTab('dashboard');
        }
    }

    initIcons();
}

async function confirmClearAllOrders() {
    if (!isManagerRole()) {
        alert("عذراً! صلاحية مسح الطلبات محصورة على المديرين فقط.");
        return;
    }
    const ans = prompt("تنبيه أمان: هل تريد بالتأكيد حذف كافة الطلبات وتصفير الفواتير من السيستم؟\nللتأكيد اكتب كلمة (حذف) ثم اضغط موافق:");
    if (ans !== "حذف") {
        return;
    }
    try {
        const res = await fetch('/api/orders/all', { method: 'DELETE' });
        const data = await res.json();
        if (res.ok && data.success) {
            alert(data.message || "تم مسح جميع الطلبات بنجاح وتصفير السجل");
            await loadOrders();
            await loadDashboardData();
            if (typeof loadDrivers === 'function') await loadDrivers();
        } else {
            alert(data.detail || "تعذر مسح الطلبات");
        }
    } catch (err) {
        console.error("Clear all orders error:", err);
        alert("حدث خطأ أثناء محاولة مسح الطلبات");
    }
}

// 2. ORDERS LOGIC
function getDeliveryCountdownText(deliveryDateStr) {
    if (!deliveryDateStr) return '';
    try {
        const today = new Date();
        today.setHours(0,0,0,0);
        const parts = deliveryDateStr.split('-');
        if (parts.length !== 3) return '';
        const target = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        target.setHours(0,0,0,0);
        const diffDays = Math.round((target - today) / (1000 * 60 * 60 * 24));
        if (diffDays === 0) return 'اليوم 🚨';
        if (diffDays === 1) return 'غداً ⚠️';
        if (diffDays === 2) return 'بعد يومين ⏳';
        if (diffDays > 2) return `متبقي ${diffDays} يوم ⏳`;
        if (diffDays === -1) return 'أمس';
        return `منذ ${Math.abs(diffDays)} يوم`;
    } catch (e) {
        return '';
    }
}

async function loadOrders() {
    if (isFetchingOrders) return;
    isFetchingOrders = true;
    try {
        const search = document.getElementById('order-search-input')?.value || '';
        let url = `/api/orders?status=all`;
        if (activeOrderFilter === 'large_event') {
            url += `&order_type=large_event`;
        } else if (activeOrderFilter === 'regular') {
            url += `&order_type=regular`;
        } else if (activeOrderFilter !== 'all') {
            url = `/api/orders?status=${activeOrderFilter}`;
        }
        if (search) url += `&search=${encodeURIComponent(search)}`;
        
        // If current user is a florist, fetch only their assigned orders!
        if (currentUser && currentUser.role === 'florist' && currentUser.id) {
            url += `&florist_id=${currentUser.id}`;
        }

        const res = await fetch(url);
        const orders = await res.json();

        const tbody = document.getElementById('orders-table-tbody');
        const mobileContainer = document.getElementById('orders-mobile-cards');
        if (tbody) tbody.innerHTML = '';
        if (mobileContainer) mobileContainer.innerHTML = '';

        if (orders.length === 0) {
            const emptyText = (currentUser && currentUser.role === 'florist')
                ? `لا توجد طلبات مسندة للمنسق (${currentUser.name || ''}) حالياً في هذا الفلتر 🌸`
                : (activeOrderFilter === 'large_event' ? `لا توجد طلبات خاصة مسجلة حالياً ✨` : (activeOrderFilter === 'regular' ? `لا توجد طلبات يومية مسجلة حالياً 🌸` : `لا توجد طلبات تطابق الفلتر المحدد`));
            if (tbody) tbody.innerHTML = `<tr><td colspan="10" class="text-center py-10 text-slate-400 text-xs">${emptyText}</td></tr>`;
            if (mobileContainer) mobileContainer.innerHTML = `<div class="p-6 bg-white rounded-2xl border border-cream-200 text-center text-slate-400 text-xs">${emptyText}</div>`;
            return;
        }

        orders.forEach(o => {
            const itemsSummary = o.items ? o.items.map(it => `${it.product_name} (×${it.quantity})`).join(', ') : '-';
            const isLargeEvent = (o.order_type === 'large_event') || !!o.event_name;
            const isDaftraSale = (o.order_type === 'daftra_sale') || !!(o.notes && o.notes.includes('دفترة'));
            const countdownText = getDeliveryCountdownText(o.delivery_date);

            let eventBadgeHtml = '';
            if (isDaftraSale) {
                eventBadgeHtml = `
                    <div class="mt-1 flex items-center gap-1 flex-wrap">
                        <span class="inline-flex items-center gap-1 text-[10px] bg-sky-100 text-sky-800 border border-sky-300 font-bold px-2 py-0.5 rounded-lg shadow-2xs">
                            <i data-lucide="receipt" class="w-3 h-3 text-sky-700"></i>
                            <span>فاتورة دفترة 📁 (مرجع محاسبي)</span>
                        </span>
                    </div>
                `;
            } else if (isLargeEvent) {
                eventBadgeHtml = `
                    <div class="mt-1 flex items-center gap-1 flex-wrap">
                        <span class="inline-flex items-center gap-1 text-[10px] bg-amber-500 text-white font-black px-2 py-0.5 rounded-lg shadow-2xs">
                            <i data-lucide="sparkles" class="w-3 h-3 text-amber-100"></i>
                            <span>طلب خاص ✨</span>
                        </span>
                        ${o.event_name ? `<span class="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 font-bold px-1.5 py-0.5 rounded-md truncate max-w-[130px]" title="${o.event_name}">${o.event_name}</span>` : ''}
                        ${countdownText ? `<span class="text-[9px] bg-amber-50 text-amber-800 border border-amber-200 font-bold px-1.5 py-0.5 rounded">${countdownText}</span>` : ''}
                    </div>
                `;
            }

            // Reference image button
            let refBtnHtml = '';
            if (o.reference_images && o.reference_images.length > 1) {
                refBtnHtml = `
                    <button onclick="viewReferenceImageModal('${o.reference_images[0]}', '${o.order_number} (${o.reference_images.length} صور مرجعية)')" class="inline-flex items-center gap-1 text-[10px] bg-sky-100 hover:bg-sky-200 text-sky-800 border border-sky-300 px-1.5 py-0.5 rounded-md font-bold mt-1 transition-all cursor-pointer">
                        <i data-lucide="images" class="w-3 h-3 text-sky-600"></i>
                        <span>${o.reference_images.length} صور ريفرنس 🖼️</span>
                    </button>
                `;
            } else if (o.reference_image || (o.reference_images && o.reference_images.length === 1)) {
                const img = o.reference_image || o.reference_images[0];
                refBtnHtml = `
                    <button onclick="viewReferenceImageModal('${img}', '${o.order_number}')" class="inline-flex items-center gap-1 text-[10px] bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 px-1.5 py-0.5 rounded font-bold mt-1 transition-all cursor-pointer">
                        <i data-lucide="image" class="w-3 h-3 text-sky-600"></i>
                        <span>صورة ريفرنس 🖼️</span>
                    </button>
                `;
            }

            // Shared Action Buttons HTML
            const actionsHtml = isDaftraSale ? `
                <button onclick="openInvoicePrintModalByOrder(${o.id})" title="عرض وتفاصيل فاتورة دفترة كاملة" class="text-xs bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 font-bold px-2.5 py-1.5 rounded-xl shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer">
                    <i data-lucide="receipt" class="w-3.5 h-3.5 text-sky-600"></i>
                    <span>تفاصيل الفاتورة 📄</span>
                </button>
                <button onclick="openOrderDetailModal(${o.id})" title="عرض تفاصيل الطلب" class="p-1.5 rounded-lg hover:bg-olive-100 text-olive-800 transition-all cursor-pointer">
                    <i data-lucide="eye" class="w-4 h-4"></i>
                </button>
                <button onclick="printOrderDetails(${o.id})" title="طباعة تفاصيل الطلب" class="px-2 py-1.5 rounded-lg bg-olive-50 hover:bg-olive-100 text-olive-900 border border-olive-200 transition-all cursor-pointer flex items-center gap-1 text-[11px] font-bold">
                    <i data-lucide="printer" class="w-3.5 h-3.5 text-olive-700"></i>
                    <span>طباعة</span>
                </button>
                ${(!currentUser || currentUser.role !== 'florist') ? `
                    <button onclick="openEditOrderModal(${o.id})" title="تعديل بيانات الطلب" class="p-1.5 rounded-lg hover:bg-amber-100 text-amber-700 transition-all cursor-pointer">
                        <i data-lucide="edit-3" class="w-4 h-4"></i>
                    </button>
                    <button onclick="deleteSingleOrder(${o.id}, '${o.order_number}')" title="حذف هذا الطلب نهائياً" class="p-1.5 rounded-lg hover:bg-rose-100 text-rose-600 transition-all cursor-pointer">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                ` : ''}
            ` : `
                <!-- View details eye icon + Print Order Details button -->
                <button onclick="openOrderDetailModal(${o.id})" title="عرض تفاصيل الطلب والتوقيتات ومسار التنسيق" class="p-1.5 rounded-lg hover:bg-olive-100 text-olive-800 transition-all cursor-pointer">
                    <i data-lucide="eye" class="w-4 h-4"></i>
                </button>
                <button onclick="printOrderDetails(${o.id})" title="طباعة تفاصيل الطلب" class="px-2 py-1.5 rounded-lg bg-olive-50 hover:bg-olive-100 text-olive-900 border border-olive-200 transition-all cursor-pointer flex items-center gap-1 text-[11px] font-bold">
                    <i data-lucide="printer" class="w-3.5 h-3.5 text-olive-700"></i>
                    <span>طباعة</span>
                </button>

                <!-- Edit Order Button -->
                ${(!currentUser || currentUser.role !== 'florist') ? `
                    <button onclick="openEditOrderModal(${o.id})" title="تعديل بيانات الطلب" class="p-1.5 rounded-lg hover:bg-amber-100 text-amber-700 transition-all cursor-pointer">
                        <i data-lucide="edit-3" class="w-4 h-4"></i>
                    </button>
                ` : ''}

                <!-- FLORIST WORKFLOW BUTTONS -->
                ${currentUser && currentUser.role === 'florist' && o.status === 'new' && o.acceptance_status !== 'accepted' ? `
                    <button onclick="acceptOrderByFlorist(${o.id})" class="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-xl shadow-sm transition-all cursor-pointer">
                        قبول الطلب ✅
                    </button>
                    <button onclick="rejectOrderByFlorist(${o.id})" class="text-xs bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer" title="اعتذار وتحويل تلقائي للزميل البديل (ريكو)">
                        اعتذار ❌
                    </button>
                ` : ''}

                ${((currentUser && currentUser.role === 'florist') || isManagerRole()) && (o.status === 'preparing' || o.status === 'ready' || !o.completed_image) ? `
                    <button onclick="openFloristCompleteWorkModal(${o.id}, '${o.order_number}')" class="text-xs ${o.approval_status === 'revision_requested' ? 'bg-rose-600 hover:bg-rose-700 animate-pulse text-white' : 'bg-purple-600 hover:bg-purple-700 text-white'} font-bold px-2.5 py-1.5 rounded-xl shadow-sm flex items-center gap-1 transition-all cursor-pointer">
                        <i data-lucide="${o.approval_status === 'revision_requested' ? 'refresh-cw' : 'camera'}" class="w-3.5 h-3.5"></i>
                        <span>${o.approval_status === 'revision_requested' ? 'إرسال التعديل 🔄' : (o.completed_image ? 'تحديث الصورة 📸' : 'رفع صورة الورد 📸')}</span>
                    </button>
                ` : ''}

                <!-- ADMIN / MANAGER APPROVAL BUTTON -->
                ${isManagerRole() && o.completed_image && o.approval_status !== 'approved' ? `
                    <button onclick="openManagerApprovalModal(${o.id})" class="text-xs bg-amber-500 hover:bg-amber-600 text-white font-black px-3 py-1.5 rounded-xl shadow-md animate-pulse flex items-center gap-1.5 transition-all cursor-pointer">
                        <i data-lucide="shield-check" class="w-4 h-4"></i>
                        <span>تعميد الطلب 👑</span>
                    </button>
                ` : ''}

                <!-- Advance status button for Managers (Ready -> Out for delivery -> Delivered) -->
                ${isManagerRole() && (o.status !== 'new' || o.acceptance_status === 'accepted') ? `
                    <button onclick="advanceOrderStatus(${o.id}, '${o.status}')" title="ترقية الحالة" class="text-xs bg-terracotta-50 hover:bg-terracotta-100 text-terracotta-700 font-bold px-2.5 py-1.5 rounded-xl border border-terracotta-200 transition-all cursor-pointer">
                        ${getNextStatusLabel(o.status)}
                    </button>
                ` : ''}

                <button onclick="openInvoicePrintModalByOrder(${o.id})" title="عرض وطباعة الفاتورة" class="p-1.5 rounded-lg hover:bg-cream-200 text-olive-700 cursor-pointer">
                    <i data-lucide="printer" class="w-4 h-4"></i>
                </button>
                <button onclick="openWhatsAppChatDirect('${o.customer_phone}', '${o.customer_name}', 'أهلاً بك عميلنا العزيز في نبت 🌸 بخصوص طلبك رقم ${o.order_number}')" title="محادثة واتساب" class="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600 cursor-pointer">
                    <i data-lucide="message-circle" class="w-4 h-4"></i>
                </button>

                <!-- Delete Order Button -->
                ${(!currentUser || currentUser.role !== 'florist') ? `
                    <button onclick="deleteSingleOrder(${o.id}, '${o.order_number}')" title="حذف هذا الطلب نهائياً" class="p-1.5 rounded-lg hover:bg-rose-100 text-rose-600 transition-all cursor-pointer">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                ` : ''}
            `;

            // 1. Desktop Table Row
            if (tbody) {
                const tr = document.createElement('tr');
                tr.className = `hover:bg-slate-50 transition-colors text-xs border-b border-slate-100 ${isLargeEvent ? 'bg-amber-50/30' : ''}`;
                tr.innerHTML = `
                    <td class="py-3 px-4 font-bold text-slate-900">
                        <button onclick="openOrderDetailModal(${o.id})" class="font-bold text-olive-900 hover:text-terracotta-600 hover:underline flex items-center gap-1 cursor-pointer" title="عرض تفاصيل الطلب والتوقيتات">
                            <span>${o.order_number}</span>
                            <i data-lucide="info" class="w-3 h-3 text-olive-500"></i>
                        </button>
                        ${eventBadgeHtml}
                        ${o.card_message ? `<span class="block text-[10px] text-rose-600 font-medium mt-0.5">💌 كرت إهداء</span>` : ''}
                        ${refBtnHtml}
                        ${o.completed_image ? `
                            <button onclick="viewReferenceImageModal('${o.completed_image}', '${o.order_number} - صورة العمل المنجز')" class="inline-flex items-center gap-1 text-[10px] bg-purple-100 hover:bg-purple-200 text-purple-900 border border-purple-300 px-1.5 py-0.5 rounded font-bold mt-1 transition-all cursor-pointer">
                                <i data-lucide="camera" class="w-3 h-3 text-purple-700"></i>
                                <span>صورة المنجز 📸</span>
                            </button>
                        ` : ''}
                    </td>
                    <td class="py-3 px-4">
                        <strong class="text-slate-800 text-xs block">${o.customer_name}</strong>
                        <span class="text-slate-500 font-mono text-[11px]">${o.customer_phone}</span>
                    </td>
                    <td class="py-3 px-4">
                        <strong class="text-slate-800 block">${o.recipient_name || o.customer_name}</strong>
                        ${o.recipient_phone ? `<span class="text-slate-600 font-mono text-[11px] block font-semibold">${o.recipient_phone}</span>` : ''}
                        <p class="text-slate-500 truncate max-w-[180px] text-[11px]">${o.recipient_address || (o.event_venue || 'استلام من المعرض')}</p>
                        ${o.location_url ? `<a href="${o.location_url}" target="_blank" class="text-[10px] text-blue-600 hover:underline flex items-center gap-0.5 mt-0.5"><i data-lucide="map-pin" class="w-3 h-3"></i> خرائط جوجل</a>` : ''}
                    </td>
                    <td class="py-3 px-4 text-slate-600 max-w-[200px]" title="${itemsSummary}">
                        <span class="block truncate font-medium">${itemsSummary}</span>
                        ${o.flower_colors ? `<span class="inline-flex items-center gap-1 text-[10px] bg-rose-50 text-rose-700 border border-rose-200 px-1.5 py-0.5 rounded font-semibold mt-1"><i data-lucide="palette" class="w-3 h-3 text-rose-500"></i> ${o.flower_colors}</span>` : ''}
                    </td>
                    <td class="py-3 px-4">
                        <span class="block font-semibold text-slate-800">${o.delivery_date}</span>
                        <span class="text-[11px] text-slate-500">${o.delivery_time_slot || ''}</span>
                        ${countdownText ? `<span class="inline-block text-[10px] text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded mt-0.5">${countdownText}</span>` : ''}
                    </td>
                    <td class="py-3 px-4">
                        ${isDaftraSale ? `
                            <span class="text-slate-400 font-medium text-[11px]">مرجع محاسبي</span>
                        ` : (o.florist_name 
                            ? `<span class="inline-flex items-center gap-1 font-semibold text-purple-800 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200 text-xs"><i data-lucide="flower" class="w-3.5 h-3.5 text-purple-600"></i> ${o.florist_name}</span>`
                            : `<button onclick="promptAssignFlorist(${o.id})" class="text-[11px] text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2 py-0.5 rounded-md font-bold cursor-pointer">تعيين منسق +</button>`
                        )}
                        ${isDaftraSale ? '' : getFloristAcceptanceSlaHtml(o)}
                    </td>
                    <td class="py-3 px-4">
                        ${isDaftraSale ? `
                            <span class="text-slate-400 font-medium text-[11px]">مكتمل بدفترة</span>
                        ` : (o.driver_name 
                            ? `<span class="inline-flex items-center gap-1 font-semibold text-slate-800"><i data-lucide="truck" class="w-3 h-3 text-brand-600"></i> ${o.driver_name}</span>`
                            : `<button onclick="promptAssignDriver(${o.id})" class="text-[11px] text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-md font-bold cursor-pointer">تعيين مندوب +</button>`
                        )}
                    </td>
                    <td class="py-3 px-4">
                        ${currentUser && currentUser.role === 'florist' ? '-' : `
                            <span class="font-black text-slate-900 block">${o.total_amount} ر.س</span>
                            ${o.payment_status === 'paid' 
                                ? `<span class="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded">مسدد ✅</span>` 
                                : o.payment_status === 'partial'
                                ? `<span class="text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded block">مسدد جزئياً ⏳</span><span class="text-[10px] text-amber-700 font-bold block mt-0.5">متبقي: ${(o.remaining_amount !== undefined && o.remaining_amount !== null ? o.remaining_amount : Math.max(0, o.total_amount - (o.paid_amount || 0))).toFixed(2)} ر.س</span>`
                                : `<span class="text-[10px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded">غير مسدد ⚠️</span>`}
                        `}
                    </td>
                    <td class="py-3 px-4">
                        ${isDaftraSale ? `
                            <span class="badge-status bg-slate-100 text-slate-800 border border-slate-200 font-bold">مكتملة (دفترة) ✅</span>
                        ` : renderStatusBadge(o.status)}
                        ${o.approval_status === 'approved' ? `
                            <div class="mt-1.5 flex items-center gap-1 flex-wrap">
                                <span class="inline-flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold px-2 py-0.5 rounded-lg shadow-2xs">
                                    <span>تم التعميد 👑</span>
                                </span>
                                <button onclick="openNoteViewModal('${o.order_number}', 'ملاحظات التعميد والموافقة', '${o.approved_by || 'الإدارة'}', '${(o.approval_notes || 'تم التعميد واعتماد التنسيق بنجاح بدون ملاحظات ✅').replace(/'/g, "\\'")}', 'approved')" class="text-[10px] bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-bold px-1.5 py-0.5 rounded-md border border-emerald-300 flex items-center gap-0.5 transition-all cursor-pointer shadow-2xs" title="عرض ملاحظة التعميد">
                                    <i data-lucide="file-text" class="w-3 h-3 text-emerald-700"></i>
                                    <span>الملاحظة 📝</span>
                                </button>
                            </div>
                        ` : ''}
                        ${o.approval_status === 'revision_requested' ? `
                            <div class="mt-1.5 flex items-center gap-1 flex-wrap">
                                <span class="inline-flex items-center gap-1 text-[10px] bg-rose-50 text-rose-800 border border-rose-300 font-bold px-2 py-0.5 rounded-lg shadow-2xs">
                                    <span>رجوع الطلب ⚠️</span>
                                </span>
                                <button onclick="openNoteViewModal('${o.order_number}', 'ملاحظات إرجاع الطلب والتعديل', '${o.approved_by || 'نادر'}', '${(o.approval_notes || o.notes || 'يرجى مراجعة التنسيق وتعديله وإعادة رفع الصورة').replace(/'/g, "\\'")}', 'revision')" class="text-[10px] bg-rose-100 hover:bg-rose-200 text-rose-900 font-black px-1.5 py-0.5 rounded-md border border-rose-300 flex items-center gap-0.5 transition-all cursor-pointer shadow-2xs animate-pulse" title="عرض ملاحظات الإرجاع">
                                    <i data-lucide="alert-triangle" class="w-3 h-3 text-rose-600"></i>
                                    <span>الملاحظة 📝</span>
                                </button>
                            </div>
                            <div class="mt-1 p-1.5 bg-rose-50/70 border border-rose-200 rounded-lg text-[10px] text-rose-900 font-medium line-clamp-2" title="${o.approval_notes || 'ملاحظات التعديل'}">
                                «${o.approval_notes || 'يرجى مراجعة التنسيق'}»
                            </div>
                        ` : ''}
                        ${o.completed_image && o.approval_status === 'pending' ? `<span class="block text-[9px] text-amber-700 bg-amber-50 px-1 py-0.5 rounded border border-amber-200 mt-1">⏳ بانتظار التعميد</span>` : ''}
                        ${o.acceptance_status === 'auto_forwarded' ? `<span class="block text-[9px] text-amber-700 bg-amber-50 px-1 py-0.5 rounded border border-amber-200 mt-1">🔄 محول تلقائياً</span>` : ''}
                    </td>
                    <td class="py-3 px-4 text-center">
                        <div class="flex items-center justify-center gap-1 flex-wrap">
                            ${actionsHtml}
                        </div>
                    </td>
                `;
                tbody.appendChild(tr);
            }

            // 2. Mobile Responsive Card (100% Fit, Touch-Friendly, No Horizontal Scroll)
            if (mobileContainer) {
                const card = document.createElement('div');
                card.className = `mobile-card bg-cream-50/60 p-3.5 rounded-2xl border ${isLargeEvent ? 'border-amber-300 bg-amber-50/30' : 'border-cream-200'} shadow-xs space-y-2.5 text-xs`;
                card.innerHTML = `
                    <div class="flex items-center justify-between border-b border-cream-200/70 pb-2">
                        <div class="flex items-center gap-2">
                            <button onclick="openOrderDetailModal(${o.id})" class="font-black text-sm text-olive-900 hover:text-terracotta-600 flex items-center gap-1 cursor-pointer">
                                <span>${o.order_number}</span>
                                <i data-lucide="info" class="w-3.5 h-3.5 text-olive-500"></i>
                            </button>
                            ${isLargeEvent ? `<span class="text-[10px] bg-amber-500 text-white font-black px-1.5 py-0.5 rounded shadow-2xs">✨ طلب خاص</span>` : ''}
                            ${o.card_message ? `<span class="text-[10px] bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded font-bold border border-rose-200">💌 كرت</span>` : ''}
                        </div>
                        <div>${renderStatusBadge(o.status)}</div>
                    </div>

                    ${isLargeEvent && o.event_name ? `
                        <div class="p-2 bg-amber-100/70 border border-amber-200 rounded-xl text-xs flex items-center justify-between text-amber-950 font-bold">
                            <span class="truncate">👑 ${o.event_name}</span>
                            ${countdownText ? `<span class="text-[10px] bg-amber-600 text-white px-2 py-0.5 rounded-full shrink-0">${countdownText}</span>` : ''}
                        </div>
                    ` : ''}

                    ${o.approval_status === 'approved' ? `
                        <div class="flex items-center justify-between bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-xl text-xs text-emerald-950">
                            <span class="font-bold flex items-center gap-1">
                                <span>تم التعميد 👑</span>
                                <span class="text-[10px] font-normal text-emerald-700">(${o.approved_by || 'الإدارة'})</span>
                            </span>
                            <button onclick="openNoteViewModal('${o.order_number}', 'ملاحظات التعميد والموافقة', '${o.approved_by || 'الإدارة'}', '${(o.approval_notes || 'تم التعميد واعتماد التنسيق بنجاح بدون ملاحظات ✅').replace(/'/g, "\\'")}', 'approved')" class="text-[10px] bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-bold px-2 py-0.5 rounded-lg border border-emerald-300 flex items-center gap-1 cursor-pointer transition-all shadow-2xs">
                                <i data-lucide="file-text" class="w-3 h-3 text-emerald-700"></i>
                                <span>الملاحظة 📝</span>
                            </button>
                        </div>
                    ` : ''}

                    ${o.approval_status === 'revision_requested' ? `
                        <div class="bg-rose-50 border-2 border-rose-300 p-2.5 rounded-xl text-xs text-rose-950 space-y-1.5">
                            <div class="flex items-center justify-between">
                                <span class="font-black flex items-center gap-1 text-rose-800">
                                    <i data-lucide="alert-triangle" class="w-3.5 h-3.5 text-rose-600"></i>
                                    <span>رجوع الطلب ⚠️</span>
                                    <span class="text-[10px] bg-rose-100 px-1.5 py-0.5 rounded text-rose-800 font-bold">(${o.approved_by || 'نادر'})</span>
                                </span>
                                <button onclick="openNoteViewModal('${o.order_number}', 'ملاحظات إرجاع الطلب والتعديل', '${o.approved_by || 'نادر'}', '${(o.approval_notes || o.notes || 'يرجى مراجعة التنسيق وتعديله وإعادة رفع الصورة').replace(/'/g, "\\'")}', 'revision')" class="text-[10px] bg-rose-200 hover:bg-rose-300 text-rose-950 font-black px-2 py-0.5 rounded-lg border border-rose-300 flex items-center gap-1 cursor-pointer animate-pulse shadow-2xs">
                                    <i data-lucide="message-square" class="w-3 h-3 text-rose-700"></i>
                                    <span>الملاحظة 📝</span>
                                </button>
                            </div>
                            <p class="text-[11px] font-bold text-rose-900 bg-white/90 p-1.5 rounded-lg border border-rose-200 leading-snug">«${o.approval_notes || 'يرجى مراجعة التنسيق'}»</p>
                        </div>
                    ` : ''}

                    <div class="grid grid-cols-2 gap-2">
                        <div class="bg-white p-2 rounded-xl border border-cream-200/60">
                            <span class="text-[10px] text-olive-700 font-bold block">👤 العميل:</span>
                            <strong class="text-slate-800 text-xs block truncate">${o.customer_name}</strong>
                            <a href="tel:${o.customer_phone}" class="text-[11px] text-olive-800 font-mono mt-0.5 block">${o.customer_phone}</a>
                        </div>
                        <div class="bg-white p-2 rounded-xl border border-cream-200/60">
                            <span class="text-[10px] text-olive-700 font-bold block">📍 المستلم:</span>
                            <strong class="text-slate-800 text-xs block truncate">${o.recipient_name || o.customer_name}</strong>
                            ${o.recipient_phone ? `<a href="tel:${o.recipient_phone}" class="text-[11px] text-olive-800 font-mono mt-0.5 block">${o.recipient_phone}</a>` : ''}
                            <span class="text-[10px] text-slate-500 block truncate">${o.recipient_address || (o.event_venue || 'استلام من المعرض')}</span>
                        </div>
                    </div>

                    <div class="bg-white p-2.5 rounded-xl border border-cream-200/60">
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0 flex-1">
                                <span class="text-[10px] font-bold text-olive-700 block">💐 الورد والطلب:</span>
                                <p class="text-slate-700 font-medium text-xs mt-0.5 leading-snug">${itemsSummary}</p>
                            </div>
                            ${refBtnHtml}
                            ${o.completed_image ? `
                                <button onclick="viewReferenceImageModal('${o.completed_image}', '${o.order_number} - صورة العمل المنجز')" class="shrink-0 flex items-center gap-1 text-[10px] bg-purple-100 text-purple-900 border border-purple-300 px-2 py-1 rounded-lg font-bold cursor-pointer">
                                    <i data-lucide="camera" class="w-3 h-3 text-purple-700"></i>
                                    <span>المنجز 📸</span>
                                </button>
                            ` : ''}
                        </div>
                        ${o.flower_colors ? `
                            <div class="mt-1.5 flex items-center gap-1 text-[11px] text-rose-800 font-bold bg-rose-50 border border-rose-200/80 px-2 py-0.5 rounded-lg">
                                <i data-lucide="palette" class="w-3 h-3 text-rose-500"></i>
                                <span>الألوان: ${o.flower_colors}</span>
                            </div>
                        ` : ''}
                    </div>

                    <div class="flex items-center justify-between pt-1 border-t border-cream-200/70">
                        <div>
                            <span class="text-[10px] text-slate-400 block">موعد التسليم:</span>
                            <span class="font-bold text-slate-800 text-xs">${o.delivery_date} <span class="text-[10px] font-normal text-slate-500">(${o.delivery_time_slot || 'اليوم'})</span></span>
                        </div>
                        ${(!currentUser || currentUser.role !== 'florist') ? `
                            <div class="text-left">
                                <span class="text-[10px] text-slate-400 block">الإجمالي:</span>
                                <span class="font-black text-sm text-olive-900">${o.total_amount} ر.س</span>
                                ${o.payment_status === 'paid' 
                                    ? '<span class="text-[9px] text-emerald-700 font-bold block">مسدد ✅</span>' 
                                    : o.payment_status === 'partial'
                                    ? `<span class="text-[9px] text-blue-700 font-bold block">مسدد جزئياً ⏳</span><span class="text-[9px] text-amber-700 font-bold block">متبقي: ${(o.remaining_amount !== undefined && o.remaining_amount !== null ? o.remaining_amount : Math.max(0, o.total_amount - (o.paid_amount || 0))).toFixed(2)} ر.س</span>`
                                    : '<span class="text-[9px] text-amber-700 font-bold block">غير مسدد ⚠️</span>'}
                            </div>
                        ` : ''}
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5 pt-1">
                        ${o.florist_name ? `<span class="text-[11px] bg-purple-50 text-purple-800 px-2 py-0.5 rounded-lg border border-purple-200 font-semibold flex items-center gap-1"><i data-lucide="flower" class="w-3 h-3 text-purple-600"></i> ${o.florist_name}</span>` : `<button onclick="promptAssignFlorist(${o.id})" class="text-[10px] text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded font-bold cursor-pointer">تعيين منسق +</button>`}
                        ${o.driver_name ? `<span class="text-[11px] bg-slate-100 text-slate-800 px-2 py-0.5 rounded-lg border border-slate-200 font-semibold flex items-center gap-1"><i data-lucide="truck" class="w-3 h-3 text-brand-600"></i> ${o.driver_name}</span>` : `<button onclick="promptAssignDriver(${o.id})" class="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded font-bold cursor-pointer">تعيين مندوب +</button>`}
                        ${o.acceptance_status === 'auto_forwarded' ? `<span class="text-[9px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">🔄 محول تلقائياً</span>` : ''}
                        ${o.approval_status === 'approved' ? `<span class="text-[9px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">👑 معتمد</span>` : ''}
                    </div>
                    ${getFloristAcceptanceSlaHtml(o)}

                    <div class="pt-2 border-t border-cream-200/70 flex flex-wrap items-center justify-between gap-1.5">
                        <div class="flex items-center gap-1 flex-wrap">
                            ${actionsHtml}
                        </div>
                    </div>
                `;
                mobileContainer.appendChild(card);
            }
        });

        initIcons();
    } catch (err) {
        console.error("Load orders error:", err);
    } finally {
        isFetchingOrders = false;
    }
}

function setOrderFilter(status) {
    activeOrderFilter = status;
    document.querySelectorAll('.order-filter-btn').forEach(btn => {
        const btnStatus = btn.getAttribute('data-status');
        if (btnStatus === status) {
            if (status === 'large_event') {
                btn.className = 'order-filter-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 text-white shadow-xs';
            } else if (status === 'regular') {
                btn.className = 'order-filter-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-olive-800 text-white shadow-xs';
            } else {
                btn.className = 'order-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-olive-700 text-cream-50';
            }
        } else {
            if (btnStatus === 'large_event') {
                btn.className = 'order-filter-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300';
            } else if (btnStatus === 'regular') {
                btn.className = 'order-filter-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-cream-100 text-olive-800 hover:bg-cream-200';
            } else {
                btn.className = 'order-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-cream-100 text-olive-800 hover:bg-cream-200';
            }
        }
    });
    loadOrders();
}

function filterOrdersByStatus(status) {
    switchTab('orders');
    setOrderFilter(status);
}

let searchTimer = null;
function debounceOrdersSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        loadOrders();
    }, 300);
}

function renderStatusBadge(status) {
    const map = {
        'new': '<span class="badge-status bg-amber-100 text-amber-800">طلب جديد 🟡</span>',
        'preparing': '<span class="badge-status bg-blue-100 text-blue-800">قيد التنسيق 🌿</span>',
        'ready': '<span class="badge-status bg-purple-100 text-purple-800">جاهز للتسليم 🌸</span>',
        'out_for_delivery': '<span class="badge-status bg-indigo-100 text-indigo-800">مع المندوب 🚗</span>',
        'delivered': '<span class="badge-status bg-emerald-100 text-emerald-800">تم التوصيل 💐</span>',
        'cancelled': '<span class="badge-status bg-rose-100 text-rose-800">ملغي ❌</span>',
    };
    return map[status] || `<span class="badge-status bg-slate-100 text-slate-700">${status}</span>`;
}

function getNextStatusLabel(curr) {
    const next = {
        'new': 'بدء التنسيق 🌿',
        'preparing': 'جاهز للتسليم 🌸',
        'ready': 'إسناد للمندوب 🚗',
        'out_for_delivery': 'تأكيد التوصيل 💐',
        'delivered': 'مكتمل ✅',
        'cancelled': 'إعادة تنشيط'
    };
    return next[curr] || 'تحديث';
}

async function advanceOrderStatus(orderId, currentStatus) {
    const progression = {
        'new': 'preparing',
        'preparing': 'ready',
        'ready': 'out_for_delivery',
        'out_for_delivery': 'delivered'
    };

    const nextStatus = progression[currentStatus];
    if (!nextStatus) {
        alert("هذا الطلب وصل لنهاية مراحله بالفعل");
        return;
    }

    if (currentStatus === 'ready') {
        openAssignDriverModal(orderId);
        return;
    }

    try {
        const res = await fetch(`/api/orders/${orderId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: nextStatus })
        });
        const data = await res.json();
        if (data.success) {
            loadDashboardData();
            loadOrders();
        }
    } catch (err) {
        console.error("Status update error:", err);
    }
}

// ========================================================
// WORKFLOW HANDLERS (ACCEPT, REJECT/FORWARD, PHOTO, APPROVE)
// ========================================================

async function acceptOrderByFlorist(orderId) {
    if (!confirm("هل تؤكد قبول هذا الطلب وبدء العمل على تنسيقه الآن 🌿؟")) return;
    try {
        const res = await fetch(`/api/orders/${orderId}/accept`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                florist_id: currentUser.id,
                florist_name: currentUser.name
            })
        });
        const data = await res.json();
        if (data.success) {
            alert("🌸 تم قبول الطلب وبدأ التنسيق! بالتوفيق يا فنان.");
            loadOrders();
            loadDashboardData();
        } else {
            alert(data.detail || "حدث خطأ أثناء قبول الطلب");
        }
    } catch (e) {
        console.error(e);
    }
}

async function rejectOrderByFlorist(orderId) {
    const reason = prompt("يرجى ذكر سبب الاعتذار عن استلام الطلب ليتم تحويله للزميل البديل وإشعار إدارة نبت (ياسر / فيصل / نادر):", "المنسق مشغول بطلبات حالية");
    if (!reason) return;

    try {
        const res = await fetch(`/api/orders/${orderId}/reject`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                florist_id: currentUser.id,
                florist_name: currentUser.name,
                reason: reason
            })
        });
        const data = await res.json();
        if (data.success) {
            alert(`🚨 تم الاعتذار عن الطلب.\n${data.message}`);
            loadOrders();
            loadDashboardData();
        } else {
            alert(data.detail || "حدث خطأ أثناء معالجة الطلب");
        }
    } catch (e) {
        console.error(e);
    }
}

// Florist Flower & Material Consumption Logging
let floristMaterialRowCounter = 0;
function addFloristMaterialRow(defaultName = '', defaultQty = 1, defaultUnit = 'حبة') {
    const container = document.getElementById('florist-materials-container');
    if (!container) return;
    floristMaterialRowCounter++;
    const rowId = `mat-row-${floristMaterialRowCounter}-${Date.now()}`;

    const div = document.createElement('div');
    div.id = rowId;
    div.className = 'grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-xl border border-emerald-200 shadow-2xs';
    div.innerHTML = `
        <div class="col-span-6">
            <input type="text" value="${defaultName}" placeholder="اسم الورد (مثال: جوري أحمر، بيبي جوري)" class="mat-name-input w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 font-bold text-slate-800">
        </div>
        <div class="col-span-3">
            <input type="number" min="0.5" step="any" value="${defaultQty}" placeholder="الكمية" class="mat-qty-input w-full text-xs px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold focus:outline-none focus:border-emerald-600">
        </div>
        <div class="col-span-2">
            <select class="mat-unit-select w-full text-[11px] px-1.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-700 focus:outline-none">
                <option value="حبة" ${defaultUnit === 'حبة' ? 'selected' : ''}>حبة</option>
                <option value="غصن" ${defaultUnit === 'غصن' ? 'selected' : ''}>غصن</option>
                <option value="ربطة" ${defaultUnit === 'ربطة' ? 'selected' : ''}>ربطة</option>
                <option value="بكت" ${defaultUnit === 'بكت' ? 'selected' : ''}>بكت</option>
                <option value="فازة" ${defaultUnit === 'فازة' ? 'selected' : ''}>فازة</option>
                <option value="بوكس" ${defaultUnit === 'بوكس' ? 'selected' : ''}>بوكس</option>
                <option value="رول" ${defaultUnit === 'رول' ? 'selected' : ''}>رول</option>
            </select>
        </div>
        <div class="col-span-1 text-center">
            <button type="button" onclick="removeFloristMaterialRow('${rowId}')" title="حذف" class="text-slate-400 hover:text-rose-600 p-1.5 transition-all cursor-pointer">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
        </div>
    `;
    container.appendChild(div);
    initIcons();
}

function removeFloristMaterialRow(rowId) {
    const el = document.getElementById(rowId);
    if (el) el.remove();
}

async function openFloristCompleteWorkModal(orderId, orderNum) {
    document.getElementById('complete-modal-order-id').value = orderId;
    document.getElementById('complete-modal-order-num').textContent = orderNum || `#${orderId}`;
    const fileInput = document.getElementById('complete-file-input');
    if (fileInput) fileInput.value = '';
    const urlInput = document.getElementById('complete-image-url');
    if (urlInput) urlInput.value = '';
    
    const previewBox = document.getElementById('complete-preview-box');
    if (previewBox) previewBox.classList.add('hidden');
    const previewImg = document.getElementById('complete-preview-img');
    if (previewImg) previewImg.src = '';
    
    const statusBox = document.getElementById('complete-upload-status');
    if (statusBox) {
        statusBox.className = 'hidden';
        statusBox.textContent = '';
    }

    const revBanner = document.getElementById('florist-revision-banner');
    const revAuthor = document.getElementById('florist-revision-author');
    const revText = document.getElementById('florist-revision-text');
    if (revBanner) revBanner.classList.add('hidden');

    const submitBtn = document.getElementById('complete-submit-btn');
    if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<i data-lucide="check-circle" class="w-4 h-4"></i><span>إرسال الصورة للتعميد</span>`;
    }

    // Reset materials consumption container
    const matContainer = document.getElementById('florist-materials-container');
    const matNotesInput = document.getElementById('florist-materials-notes');
    if (matContainer) matContainer.innerHTML = '';
    if (matNotesInput) matNotesInput.value = '';

    openModal('modal-florist-complete-work');
    initIcons();

    // Check if order has revision requested notes and previous materials
    try {
        const res = await fetch(`/api/orders/${orderId}`);
        if (res.ok) {
            const ord = await res.json();
            if (ord.approval_status === 'revision_requested') {
                if (revBanner) revBanner.classList.remove('hidden');
                if (revAuthor) revAuthor.textContent = ord.approved_by || 'نادر';
                if (revText) revText.textContent = ord.approval_notes || ord.notes || 'يرجى مراجعة التنسيق وتعديله وإعادة رفع الصورة';
                if (submitBtn) {
                    submitBtn.innerHTML = `<i data-lucide="refresh-cw" class="w-4 h-4"></i><span>إرسال الصورة بعد التعديل 🔄</span>`;
                }
                initIcons();
            }

            // Populate materials used
            if (ord.materials_used && ord.materials_used.length > 0) {
                ord.materials_used.forEach(m => {
                    addFloristMaterialRow(m.name, m.quantity, m.unit);
                });
            } else if (ord.items && ord.items.length > 0) {
                ord.items.forEach(it => {
                    addFloristMaterialRow(it.product_name, it.quantity, 'حبة');
                });
            } else {
                addFloristMaterialRow('', 1, 'حبة');
            }

            if (matNotesInput && ord.materials_notes) {
                matNotesInput.value = ord.materials_notes;
            }
        }
    } catch (e) {
        console.error("Error fetching order in complete work modal:", e);
    }
}

function compressImageFile(file, maxWidth = 1280, quality = 0.85) {
    return new Promise((resolve) => {
        if (!file || !file.type || !file.type.startsWith('image/')) {
            resolve(file);
            return;
        }

        const img = new Image();
        const reader = new FileReader();

        reader.onload = function(e) {
            img.onload = function() {
                let width = img.width;
                let height = img.height;

                if (width > maxWidth || height > maxWidth) {
                    if (width > height) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    } else {
                        width = Math.round((width * maxWidth) / height);
                        height = maxWidth;
                    }
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                canvas.toBlob((blob) => {
                    if (blob) {
                        const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
                            type: 'image/jpeg',
                            lastModified: Date.now()
                        });
                        resolve(compressedFile);
                    } else {
                        resolve(file);
                    }
                }, 'image/jpeg', quality);
            };
            img.onerror = () => resolve(file);
            img.src = e.target.result;
        };
        reader.onerror = () => resolve(file);
        reader.readAsDataURL(file);
    });
}

let activeCompletedPhotoUploadPromise = null;

async function previewCompletedPhoto(event) {
    const file = event.target.files ? event.target.files[0] : null;
    if (!file) return;

    const previewImg = document.getElementById('complete-preview-img');
    const previewBox = document.getElementById('complete-preview-box');
    const statusBox = document.getElementById('complete-upload-status');
    const submitBtn = document.getElementById('complete-submit-btn');

    if (previewImg) {
        try {
            previewImg.src = URL.createObjectURL(file);
            if (previewBox) previewBox.classList.remove('hidden');
        } catch (e) {
            console.error(e);
        }
    }

    if (statusBox) {
        statusBox.className = 'text-xs p-2.5 rounded-xl border bg-amber-50 text-amber-900 border-amber-200 font-bold flex items-center gap-2';
        statusBox.innerHTML = `<span class="inline-block w-3.5 h-3.5 border-2 border-amber-600 border-t-transparent rounded-full animate-spin"></span> جاري ضغط ورفع الصورة للسيرفر...`;
    }
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span> <span>جاري الرفع...</span>`;
    }

    activeCompletedPhotoUploadPromise = (async () => {
        try {
            const compressed = await compressImageFile(file);
            const formData = new FormData();
            formData.append('file', compressed);

            const res = await fetch('/api/orders/upload-completed', {
                method: 'POST',
                body: formData
            });
            const data = await res.json();

            if (res.ok && data.success && data.image_url) {
                document.getElementById('complete-image-url').value = data.image_url;
                if (statusBox) {
                    statusBox.className = 'text-xs p-2.5 rounded-xl border bg-emerald-50 text-emerald-800 border-emerald-200 font-bold flex items-center gap-2';
                    statusBox.innerHTML = `✓ تم رفع الصورة بنجاح على السيستم (${data.filename}) 🌸`;
                }
                return data.image_url;
            } else {
                throw new Error(data.detail || "تعذر الرفع");
            }
        } catch (err) {
            console.error("Upload error, using fallback preview:", err);
            const reader = new FileReader();
            return new Promise((resolve) => {
                reader.onload = (e) => {
                    document.getElementById('complete-image-url').value = e.target.result;
                    if (statusBox) {
                        statusBox.className = 'text-xs p-2.5 rounded-xl border bg-purple-50 text-purple-900 border-purple-200 font-bold';
                        statusBox.textContent = `جاهزة للإرسال والتعميد ✅`;
                    }
                    resolve(e.target.result);
                };
                reader.readAsDataURL(file);
            });
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = `<i data-lucide="check-circle" class="w-4 h-4"></i><span>إرسال الصورة للتعميد</span>`;
                initIcons();
            }
        }
    })();
}

async function handleFloristSubmitCompletedWork(event) {
    event.preventDefault();
    const orderId = document.getElementById('complete-modal-order-id').value;
    const submitBtn = document.getElementById('complete-submit-btn');

    if (activeCompletedPhotoUploadPromise) {
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span> <span>جاري إكمال الرفع...</span>`;
        }
        await activeCompletedPhotoUploadPromise;
    }

    const fileInput = document.getElementById('complete-file-input');
    let imageUrl = document.getElementById('complete-image-url')?.value;

    // Fallback: if imageUrl is still empty but file is chosen, upload now
    if (!imageUrl && fileInput && fileInput.files && fileInput.files[0]) {
        try {
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = `<span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span> <span>جاري الرفع الآن...</span>`;
            }
            const compressed = await compressImageFile(fileInput.files[0]);
            const formData = new FormData();
            formData.append('file', compressed);
            const res = await fetch('/api/orders/upload-completed', { method: 'POST', body: formData });
            const data = await res.json();
            if (data.success && data.image_url) {
                imageUrl = data.image_url;
                document.getElementById('complete-image-url').value = imageUrl;
            }
        } catch (e) {
            console.error("Direct upload attempt error:", e);
        }
    }

    if (!imageUrl) {
        imageUrl = document.getElementById('complete-preview-img')?.src;
    }

    if (!imageUrl || imageUrl.length < 5) {
        alert("يرجى اختيار صورة الورد المنجز أولاً");
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = `<i data-lucide="check-circle" class="w-4 h-4"></i><span>إرسال الصورة للتعميد</span>`;
            initIcons();
        }
        return;
    }

    try {
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span> <span>جاري الحفظ في السيستم...</span>`;
        }

        const matRows = document.querySelectorAll('#florist-materials-container > div');
        const materialsUsed = [];
        matRows.forEach(r => {
            const name = r.querySelector('.mat-name-input')?.value.trim();
            const qty = r.querySelector('.mat-qty-input')?.value.trim();
            const unit = r.querySelector('.mat-unit-select')?.value.trim() || 'حبة';
            if (name && qty) {
                materialsUsed.push({ name, quantity: qty, unit });
            }
        });
        const materialsNotes = document.getElementById('florist-materials-notes')?.value.trim() || null;

        const res = await fetch(`/api/orders/${orderId}/complete-work`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                completed_image: imageUrl,
                florist_id: currentUser ? currentUser.id : null,
                florist_name: currentUser ? (currentUser.name || currentUser.username) : "المنسق",
                materials_used: materialsUsed,
                materials_notes: materialsNotes
            })
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-florist-complete-work');
            closeModal('modal-order-detail');
            alert(data.message || "📸 تم رفع صورة الورد بنجاح!\nتم إرسال إشعار تعميد فوري إلى مدير الفرع (نادر) عبر الواتساب للموافقة 🌸");
            loadOrders();
            loadDashboardData();
        } else {
            alert(data.detail || "تعذر حفظ الإجراء");
        }
    } catch (e) {
        console.error(e);
        alert("حدث خطأ أثناء الاتصال بالخادم لحفظ صورة العمل المنجز");
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = `<i data-lucide="check-circle" class="w-4 h-4"></i><span>إرسال الصورة للتعميد</span>`;
            initIcons();
        }
    }
}

async function openManagerApprovalModal(orderId) {
    try {
        const res = await fetch(`/api/orders/${orderId}`);
        const ord = await res.json();

        document.getElementById('approval-modal-order-id').value = ord.id;
        document.getElementById('approval-modal-order-num').textContent = `#${ord.order_number}`;
        document.getElementById('approval-florist-name').textContent = ord.florist_name || 'غير محدد';
        document.getElementById('approval-flower-colors').textContent = ord.flower_colors || 'طبيعي مختلط';
        document.getElementById('approval-notes-input').value = '';

        // Completed image
        document.getElementById('approval-completed-img').src = ord.completed_image || '';

        // Reference image
        const refContainer = document.getElementById('approval-ref-container');
        const noRefMsg = document.getElementById('approval-no-ref-msg');
        if (ord.reference_image) {
            document.getElementById('approval-reference-img').src = ord.reference_image;
            refContainer.classList.remove('hidden');
            noRefMsg.classList.add('hidden');
        } else {
            refContainer.classList.add('hidden');
            noRefMsg.classList.remove('hidden');
        }

        openModal('modal-manager-approval');
    } catch (e) {
        console.error("Open manager approval error:", e);
    }
}

async function submitOrderApprovalDecision(action) {
    const orderId = document.getElementById('approval-modal-order-id').value;
    const notes = document.getElementById('approval-notes-input').value;
    const approverName = currentUser.name || "ياسر (المدير العام)";

    if (action === 'request_revision' && !notes.trim()) {
        alert("يرجى كتابة ملاحظات التعديل للمنسق");
        return;
    }

    try {
        const res = await fetch(`/api/orders/${orderId}/approve`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                approved_by: approverName,
                action: action,
                notes: notes
            })
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-manager-approval');
            if (action === 'approve') {
                alert(`👑 تم تعميد الورد بنجاح بواسطة (${approverName})!\nحالة الطلب الآن: جاهز للتسليم (Ready) 🌸\nيمكنك الآن إسناد الطلب للمندوب.`);
            } else {
                alert(`⚠️ تم إرسال طلب التعديل للمنسق.`);
            }
            loadOrders();
            loadDashboardData();
        } else {
            alert(data.detail || "تعذر تنفيذ القرار");
        }
    } catch (e) {
        console.error(e);
    }
}

// Function to open Note View Modal (ملاحظات التعميد والإرجاع)
function openNoteViewModal(orderNum, title, author, noteText, type = 'revision') {
    const iconWrap = document.getElementById('modal-view-note-icon-wrap');
    const icon = document.getElementById('modal-view-note-icon');
    const titleEl = document.getElementById('modal-view-note-title');
    const orderNumEl = document.getElementById('modal-view-note-order-num');
    const authorEl = document.getElementById('modal-view-note-author');
    const noteTextEl = document.getElementById('modal-view-note-text');

    if (titleEl) titleEl.textContent = title || 'ملاحظة الطلب';
    if (orderNumEl) orderNumEl.textContent = orderNum ? `طلب #${orderNum}` : '';
    if (authorEl) authorEl.textContent = author || 'الإدارة';
    if (noteTextEl) noteTextEl.textContent = noteText || 'لا توجد ملاحظة إضافية مسجلة';

    if (type === 'revision' || type === 'revision_requested') {
        if (iconWrap) iconWrap.className = 'w-9 h-9 rounded-xl flex items-center justify-center bg-rose-100 text-rose-700 shadow-xs';
        if (icon) icon.setAttribute('data-lucide', 'alert-triangle');
    } else {
        if (iconWrap) iconWrap.className = 'w-9 h-9 rounded-xl flex items-center justify-center bg-emerald-100 text-emerald-700 shadow-xs';
        if (icon) icon.setAttribute('data-lucide', 'check-circle-2');
    }

    openModal('modal-view-note');
    initIcons();
}

// Store Pickup vs Delivery Mode Handler
function setOrderDeliveryMode(mode) {
    const btnPickup = document.getElementById('btn-delivery-mode-pickup');
    const btnDelivery = document.getElementById('btn-delivery-mode-delivery');
    const addrInput = document.getElementById('order-rec-address');
    const locInput = document.getElementById('order-rec-location');
    const feeInput = document.getElementById('order-delivery-fee');
    const driverSelect = document.getElementById('order-driver-select');

    if (mode === 'pickup') {
        if (btnPickup) {
            btnPickup.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer bg-amber-600 text-white border-amber-700 shadow-sm';
        }
        if (btnDelivery) {
            btnDelivery.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer bg-white text-slate-700 hover:bg-cream-50 border-slate-200';
        }
        if (addrInput) {
            addrInput.value = 'استلام من المحل (معرض نبت للورد)';
        }
        if (locInput) {
            locInput.value = '';
            locInput.placeholder = 'استلام مباشر من المعرض 🏪';
        }
        if (feeInput) {
            feeInput.value = '0';
            calculateOrderModalTotals();
        }
        if (driverSelect) {
            driverSelect.value = '';
        }
    } else {
        if (btnPickup) {
            btnPickup.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer bg-white text-slate-700 hover:bg-amber-50 border-slate-200';
        }
        if (btnDelivery) {
            btnDelivery.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer bg-olive-700 text-white border-olive-800 shadow-sm';
        }
        if (addrInput && addrInput.value.includes('استلام من المحل')) {
            addrInput.value = '';
            addrInput.placeholder = 'مثال: الرياض - حي الملقا - شارع وادي حنيفة - فيلا 12';
        }
        if (locInput) {
            locInput.placeholder = 'https://maps.google.com/?q=...';
        }
        if (feeInput && (feeInput.value === '0' || feeInput.value === '')) {
            feeInput.value = '35';
            calculateOrderModalTotals();
        }
    }
}

// 3. NEW ORDER MODAL & CREATION
let currentOrderType = 'regular';
let currentOrderReferenceImages = [];

function setOrderType(type) {
    currentOrderType = type;
    const typeInput = document.getElementById('order-type-input');
    if (typeInput) typeInput.value = type;

    const btnReg = document.getElementById('btn-order-type-regular');
    const btnLarge = document.getElementById('btn-order-type-large');
    const eventSection = document.getElementById('large-event-details-section');

    if (type === 'large_event' || type === 'special' || type === 'large') {
        currentOrderType = 'large_event';
        if (typeInput) typeInput.value = 'large_event';
        if (btnLarge) {
            btnLarge.className = 'p-3 rounded-xl border-2 transition-all flex items-center justify-center gap-2 text-xs font-black cursor-pointer bg-amber-600 text-white border-amber-700 shadow-md ring-4 ring-amber-300';
            btnLarge.style.backgroundColor = '#d97706';
            btnLarge.style.color = '#ffffff';
        }
        if (btnReg) {
            btnReg.className = 'p-3 rounded-xl border-2 transition-all flex items-center justify-center gap-2 text-xs font-black cursor-pointer bg-white text-slate-700 border-slate-200 hover:bg-slate-50';
            btnReg.style.backgroundColor = '#ffffff';
            btnReg.style.color = '#334155';
        }
        if (eventSection) {
            eventSection.classList.remove('hidden');
            eventSection.style.display = 'block';
        }
    } else {
        currentOrderType = 'regular';
        if (typeInput) typeInput.value = 'regular';
        if (btnReg) {
            btnReg.className = 'p-3 rounded-xl border-2 transition-all flex items-center justify-center gap-2 text-xs font-black cursor-pointer bg-olive-800 text-white border-olive-900 shadow-md ring-4 ring-olive-300';
            btnReg.style.backgroundColor = '#283618';
            btnReg.style.color = '#ffffff';
        }
        if (btnLarge) {
            btnLarge.className = 'p-3 rounded-xl border-2 transition-all flex items-center justify-center gap-2 text-xs font-black cursor-pointer bg-white text-amber-900 border-amber-300 hover:bg-amber-50';
            btnLarge.style.backgroundColor = '#ffffff';
            btnLarge.style.color = '#78350f';
        }
        if (eventSection) {
            eventSection.classList.add('hidden');
            eventSection.style.display = 'none';
        }
    }
}
window.setOrderType = setOrderType;

let editingOrderId = null;

async function openNewOrderModal() {
    if (!canCreateOrders()) {
        alert("عذراً! صلاحية إضافة طلب جديد محصورة على الإدارة (ياسر، فيصل، نادر) فقط 🌸");
        return;
    }

    editingOrderId = null;
    const editIdInput = document.getElementById('editing-order-id');
    if (editIdInput) editIdInput.value = '';

    const titleEl = document.getElementById('modal-order-title');
    if (titleEl) titleEl.textContent = 'إنشاء طلب ورد وتنسيق جديد 🌸';

    const subtitleEl = document.getElementById('modal-order-subtitle');
    if (subtitleEl) subtitleEl.textContent = 'إدخال تفاصيل الورد، كرت الإهداء، والمستلم والفوترة';

    const submitTextEl = document.getElementById('modal-order-submit-text');
    if (submitTextEl) submitTextEl.textContent = 'حفظ وإصدار الفاتورة 🌸';

    // Clear customer & recipient fields
    const custName = document.getElementById('order-cust-name');
    if (custName) custName.value = '';
    const custPhone = document.getElementById('order-cust-phone');
    if (custPhone) custPhone.value = '';
    const recName = document.getElementById('order-rec-name');
    if (recName) recName.value = '';
    const recPhone = document.getElementById('order-rec-phone');
    if (recPhone) recPhone.value = '';
    const recAddr = document.getElementById('order-rec-address');
    if (recAddr) recAddr.value = '';
    const recLoc = document.getElementById('order-rec-location');
    if (recLoc) recLoc.value = '';
    const cardMsg = document.getElementById('order-card-message');
    if (cardMsg) cardMsg.value = '';
    const discountInput = document.getElementById('order-discount');
    if (discountInput) discountInput.value = '0';
    const payStatus = document.getElementById('order-payment-status');
    if (payStatus) payStatus.value = 'paid';
    const payMethod = document.getElementById('order-payment-method');
    if (payMethod) payMethod.value = 'pos';
    const notesInput = document.getElementById('order-notes');
    if (notesInput) notesInput.value = '';

    const today = getLocalDateString();
    document.getElementById('order-delivery-date').value = today;
    setOrderDeliveryMode('delivery');
    setOrderType('regular');

    // Reset event inputs
    const evName = document.getElementById('order-event-name');
    if (evName) evName.value = '';
    const evVenue = document.getElementById('order-event-venue');
    if (evVenue) evVenue.value = '';
    const evCoord = document.getElementById('order-event-coordinator');
    if (evCoord) evCoord.value = '';

    // Reset reference images state
    currentOrderReferenceImages = [];
    renderReferenceImagesGallery();
    removeReferenceImage();

    // Reset items
    const rows = document.getElementById('order-items-rows');
    rows.innerHTML = '';
    addOrderItemRow(); // add first row

    // Populate drivers in select
    const driverSelect = document.getElementById('order-driver-select');
    driverSelect.innerHTML = `<option value="">-- اختياري: تعيين لاحقاً --</option>`;
    allDrivers.forEach(d => {
        driverSelect.innerHTML += `<option value="${d.id}">${d.name} (${d.vehicle})</option>`;
    });

    // Populate available florists present in shop filtered by delivery date
    await refreshOrderModalFlorists();
    const dateInput = document.getElementById('order-delivery-date');
    if (dateInput) {
        dateInput.onchange = refreshOrderModalFlorists;
    }

    const colorsInput = document.getElementById('order-flower-colors-input');
    if (colorsInput) colorsInput.value = '';

    const feeInput = document.getElementById('order-delivery-fee');
    if (feeInput) feeInput.value = '35';

    const timeSlotInput = document.getElementById('order-time-slot');
    if (timeSlotInput) timeSlotInput.value = '';

    if (payStatus) payStatus.value = 'unpaid';
    const paidInput = document.getElementById('order-paid-amount');
    if (paidInput) paidInput.value = '0';
    if (typeof handleOrderPaymentStatusChange === 'function') handleOrderPaymentStatusChange();

    calculateOrderModalTotals();
    openModal('modal-new-order');
}

async function openEditOrderModal(orderId) {
    if (!canCreateOrders()) {
        alert("عذراً! صلاحية تعديل الطلب محصورة على الإدارة (ياسر، فيصل، نادر) فقط 🌸");
        return;
    }

    try {
        const res = await fetch(`/api/orders/${orderId}`);
        if (!res.ok) {
            alert("تعذر جلب تفاصيل الطلب للتعديل");
            return;
        }
        const o = await res.json();
        editingOrderId = o.id;

        const editIdInput = document.getElementById('editing-order-id');
        if (editIdInput) editIdInput.value = o.id;

        // Change modal header & submit button
        const titleEl = document.getElementById('modal-order-title');
        if (titleEl) titleEl.textContent = `تعديل الطلب #${o.order_number} ✏️`;

        const subtitleEl = document.getElementById('modal-order-subtitle');
        if (subtitleEl) subtitleEl.textContent = `تعديل بيانات العميل، تفاصيل الورد، الفوترة، ومواعيد التسليم`;

        const submitTextEl = document.getElementById('modal-order-submit-text');
        if (submitTextEl) submitTextEl.textContent = `حفظ التعديلات 💾`;

        // Order Type
        const oType = o.order_type || (o.event_name ? 'large_event' : 'regular');
        setOrderType(oType);

        const evName = document.getElementById('order-event-name');
        if (evName) evName.value = o.event_name || '';
        const evVenue = document.getElementById('order-event-venue');
        if (evVenue) evVenue.value = o.event_venue || '';
        const evCoord = document.getElementById('order-event-coordinator');
        if (evCoord) evCoord.value = o.event_coordinator_contact || '';

        // Customer & Recipient
        const custName = document.getElementById('order-cust-name');
        if (custName) custName.value = o.customer_name || '';
        const custPhone = document.getElementById('order-cust-phone');
        if (custPhone) custPhone.value = o.customer_phone || '';
        const recName = document.getElementById('order-rec-name');
        if (recName) recName.value = o.recipient_name || '';
        const recPhone = document.getElementById('order-rec-phone');
        if (recPhone) recPhone.value = o.recipient_phone || '';

        // Delivery Mode
        if (o.recipient_address === 'استلام من المحل') {
            setOrderDeliveryMode('pickup');
        } else {
            setOrderDeliveryMode('delivery');
        }
        const recAddr = document.getElementById('order-rec-address');
        if (recAddr) recAddr.value = o.recipient_address || '';
        const recLoc = document.getElementById('order-rec-location');
        if (recLoc) recLoc.value = o.location_url || '';

        // Card message
        const cardMsg = document.getElementById('order-card-message');
        if (cardMsg) cardMsg.value = o.card_message || '';

        // Reference images
        currentOrderReferenceImages = Array.isArray(o.reference_images) && o.reference_images.length > 0 
            ? o.reference_images 
            : (o.reference_image ? [o.reference_image] : []);
        renderReferenceImagesGallery();

        // Flower colors
        const colorsInput = document.getElementById('order-flower-colors-input');
        if (colorsInput) colorsInput.value = o.flower_colors || '';

        // Delivery date & slot
        const dateInput = document.getElementById('order-delivery-date');
        if (dateInput) dateInput.value = o.delivery_date || getLocalDateString();
        const slotInput = document.getElementById('order-time-slot');
        if (slotInput) slotInput.value = o.delivery_time_slot || '';

        // Drivers select
        const driverSelect = document.getElementById('order-driver-select');
        if (driverSelect) {
            driverSelect.innerHTML = `<option value="">-- اختياري: تعيين لاحقاً --</option>`;
            allDrivers.forEach(d => {
                const isSel = (o.driver_id && o.driver_id == d.id) ? 'selected' : '';
                driverSelect.innerHTML += `<option value="${d.id}" ${isSel}>${d.name} (${d.vehicle})</option>`;
            });
        }

        // Florists select
        await refreshOrderModalFlorists();
        const floristSelect = document.getElementById('order-florist-select');
        if (floristSelect && o.florist_id) {
            floristSelect.value = o.florist_id;
        }

        // Financials
        const feeInput = document.getElementById('order-delivery-fee');
        if (feeInput) feeInput.value = (o.delivery_fee !== undefined && o.delivery_fee !== null) ? o.delivery_fee : 35;
        const discountInput = document.getElementById('order-discount');
        if (discountInput) discountInput.value = o.discount || 0;
        const payStatus = document.getElementById('order-payment-status');
        if (payStatus) payStatus.value = o.payment_status || 'unpaid';
        const paidInput = document.getElementById('order-paid-amount');
        if (paidInput) paidInput.value = (o.paid_amount !== undefined && o.paid_amount !== null) ? o.paid_amount : 0;
        if (typeof handleOrderPaymentStatusChange === 'function') handleOrderPaymentStatusChange();
        const payMethod = document.getElementById('order-payment-method');
        if (payMethod) payMethod.value = o.payment_method || 'pos';
        const notesInput = document.getElementById('order-notes');
        if (notesInput) notesInput.value = o.notes || '';

        // Items rows
        const rows = document.getElementById('order-items-rows');
        if (rows) {
            rows.innerHTML = '';
            if (o.items && o.items.length > 0) {
                o.items.forEach(it => {
                    addOrderItemRow(it.product_name, it.unit_price, it.quantity);
                });
            } else {
                addOrderItemRow();
            }
        }

        calculateOrderModalTotals();
        openModal('modal-new-order');
    } catch (err) {
        console.error("Open edit order modal error:", err);
        alert("حدث خطأ أثناء فتح شاشة تعديل الطلب");
    }
}
window.openEditOrderModal = openEditOrderModal;

async function deleteSingleOrder(orderId, orderNumber) {
    if (!canCreateOrders()) {
        alert("عذراً! صلاحية حذف الطلب محصورة على الإدارة (ياسر، فيصل، نادر) فقط 🌸");
        return;
    }
    if (!confirm(`هل أنت متأكد من حذف الطلب #${orderNumber} نهائياً؟\n⚠️ سيتم حذف تفاصيل الطلب وكافة السجلات والفاتورة المرتبطة به ولا يمكن التراجع.`)) {
        return;
    }
    try {
        const res = await fetch(`/api/orders/${orderId}`, {
            method: 'DELETE'
        });
        const data = await res.json();
        if (data.success) {
            alert(data.message || `تم حذف الطلب #${orderNumber} بنجاح`);
            loadOrders();
            loadDashboardData();
            loadInvoices();
        } else {
            alert(data.detail || "تعذر حذف الطلب");
        }
    } catch (err) {
        console.error("Delete order error:", err);
        alert("حدث خطأ أثناء محاولة حذف الطلب");
    }
}
window.deleteSingleOrder = deleteSingleOrder;

async function refreshOrderModalFlorists() {
    const floristSelect = document.getElementById('order-florist-select');
    if (!floristSelect) return;
    const dateInput = document.getElementById('order-delivery-date');
    const selectedDate = dateInput ? dateInput.value : '';

    floristSelect.innerHTML = `<option value="">🤖 توجيه تلقائي ذكي (للمنسق المتواجد بالمحل والأقل ضغطاً بتاريخ التسليم - موصى به)</option>`;
    try {
        const res = await fetch(`/api/employees/available-florists${selectedDate ? '?delivery_date=' + encodeURIComponent(selectedDate) : ''}`);
        const florists = await res.json();
        florists.forEach(f => {
            if (f.is_available_on_date) {
                floristSelect.innerHTML += `<option value="${f.id}">🌿 ${f.name} (${f.specialty || 'منسق'} - طلبات جارية: ${f.current_workload}) [متاح للعمل ✅]</option>`;
            } else {
                floristSelect.innerHTML += `<option value="${f.id}" disabled class="bg-slate-100 text-slate-400">⏸️ ${f.name} (غير متاح: ${f.unavailability_reason}) [مستبعد ❌]</option>`;
            }
        });
    } catch (e) {
        console.error("Failed to load available florists:", e);
    }
}

function toggleColorBadge(colorName) {
    const input = document.getElementById('order-flower-colors-input');
    if (!input) return;
    let val = input.value.trim();
    if (!val) {
        input.value = colorName;
    } else {
        if (val.includes(colorName)) {
            val = val.replace(` + ${colorName}`, '').replace(`${colorName} + `, '').replace(colorName, '').trim();
            input.value = val;
        } else {
            input.value = `${val} + ${colorName}`;
        }
    }
}

async function handleMultipleReferenceImagesUpload(event) {
    const files = Array.from(event.target.files || []);
    if (!files || files.length === 0) return;

    const countBadge = document.getElementById('order-ref-count-badge');
    if (countBadge) countBadge.textContent = 'جاري الرفع... ⏳';

    try {
        const formData = new FormData();
        for (const rawFile of files) {
            const compressed = await compressImageFile(rawFile, 1280, 0.82);
            formData.append('files', compressed, compressed.name || 'reference.jpg');
        }

        const res = await fetch('/api/orders/upload-multiple-references', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.image_urls)) {
            data.image_urls.forEach(url => {
                if (!currentOrderReferenceImages.includes(url)) {
                    currentOrderReferenceImages.push(url);
                }
            });
            renderReferenceImagesGallery();
        } else {
            alert(data.detail || "حدث خطأ أثناء رفع الصور");
        }
    } catch (err) {
        console.error("Multi-image upload error:", err);
        alert("فشل رفع الصور، يرجى المحاولة مرة أخرى");
    } finally {
        if (event.target) event.target.value = '';
    }
}

function renderReferenceImagesGallery() {
    const galleryContainer = document.getElementById('order-ref-gallery-container');
    const countBadge = document.getElementById('order-ref-count-badge');
    const jsonInput = document.getElementById('order-ref-images-json');
    const urlInput = document.getElementById('order-ref-image-url');

    if (jsonInput) jsonInput.value = JSON.stringify(currentOrderReferenceImages);
    if (urlInput) urlInput.value = currentOrderReferenceImages[0] || '';

    if (countBadge) {
        countBadge.textContent = `${currentOrderReferenceImages.length} صور`;
        if (currentOrderReferenceImages.length > 0) {
            countBadge.className = 'text-[10px] bg-sky-600 text-white font-black px-2 py-0.5 rounded-full shadow-2xs';
        } else {
            countBadge.className = 'text-[10px] bg-sky-200 text-sky-900 font-black px-2 py-0.5 rounded-full';
        }
    }

    if (!galleryContainer) return;

    if (currentOrderReferenceImages.length === 0) {
        galleryContainer.classList.add('hidden');
        galleryContainer.innerHTML = '';
        return;
    }

    galleryContainer.classList.remove('hidden');
    galleryContainer.innerHTML = '';

    currentOrderReferenceImages.forEach((imgUrl, idx) => {
        const card = document.createElement('div');
        card.className = 'relative w-16 h-16 rounded-lg overflow-hidden border border-sky-300 bg-slate-100 group shrink-0';
        card.innerHTML = `
            <img src="${imgUrl}" alt="صورة ${idx + 1}" class="w-full h-full object-cover cursor-pointer hover:scale-105 transition-all" onclick="viewReferenceImageModal('${imgUrl}', 'صورة تصميم ${idx + 1}')">
            <button type="button" onclick="removeReferenceImageByIndex(${idx})" title="حذف هذه الصورة" class="absolute top-0.5 left-0.5 bg-rose-600/90 hover:bg-rose-700 text-white rounded-full w-5 h-5 flex items-center justify-center text-[10px] shadow-xs cursor-pointer">
                ✕
            </button>
            <span class="absolute bottom-0 right-0 bg-black/60 text-[9px] text-white px-1 font-mono rounded-tl">${idx + 1}</span>
        `;
        galleryContainer.appendChild(card);
    });
}

function removeReferenceImageByIndex(idx) {
    if (idx >= 0 && idx < currentOrderReferenceImages.length) {
        currentOrderReferenceImages.splice(idx, 1);
        renderReferenceImagesGallery();
    }
}

async function handleReferenceImageUpload(event) {
    // For single file upload backward-compatibility
    handleMultipleReferenceImagesUpload(event);
}

function removeReferenceImage() {
    const fileInput = document.getElementById('order-ref-image-file');
    if (fileInput) fileInput.value = '';
    const urlInput = document.getElementById('order-ref-image-url');
    if (urlInput) urlInput.value = '';
    const jsonInput = document.getElementById('order-ref-images-json');
    if (jsonInput) jsonInput.value = '[]';
    currentOrderReferenceImages = [];
    renderReferenceImagesGallery();
}

function viewReferenceImageModal(imgUrl, orderNum) {
    if (!imgUrl) return;
    const numEl = document.getElementById('ref-modal-order-number');
    if (numEl) numEl.textContent = orderNum || '';
    const imgEl = document.getElementById('ref-modal-img');
    if (imgEl) imgEl.src = imgUrl;
    const linkEl = document.getElementById('ref-modal-open-link');
    if (linkEl) linkEl.href = imgUrl;
    openModal('modal-view-reference-image');
}

function formatAppDateTime(isoString) {
    if (!isoString) return null;
    try {
        const d = parseUtcDate(isoString);
        if (!d) return isoString;

        const lang = (typeof currentLang !== 'undefined' && currentLang) ? currentLang : 'ar';
        const parts = getRiyadhDateParts(d, false);
        const hours12 = parts.hours % 12 || 12;
        const formattedHours = hours12;
        const minutes = String(parts.minutes).padStart(2, '0');

        const period = parts.hours >= 12
            ? ((lang === 'en' || lang === 'bn') ? 'PM' : 'م')
            : ((lang === 'en' || lang === 'bn') ? 'AM' : 'ص');

        const dateStr = formatGregorianDate(d, false);
        return `${dateStr} (${formattedHours}:${minutes} ${period})`;
    } catch (e) {
        return isoString;
    }
}

function calculateDurationText(startIso, endIso) {
    if (!startIso || !endIso) return null;
    try {
        const sDate = parseUtcDate(startIso);
        const eDate = parseUtcDate(endIso);
        if (!sDate || !eDate) return null;
        const s = sDate.getTime();
        const e = eDate.getTime();
        if (isNaN(s) || isNaN(e) || e < s) return null;
        const diffMs = e - s;
        const diffMinutes = Math.floor(diffMs / 60000);
        if (diffMinutes < 1) {
            return `أقل من دقيقة`;
        }
        if (diffMinutes < 60) {
            return `${diffMinutes} دقيقة`;
        }
        const hours = Math.floor(diffMinutes / 60);
        const mins = diffMinutes % 60;
        if (mins === 0) {
            return `${hours} ساعة`;
        }
        return `${hours} ساعة و ${mins} دقيقة`;
    } catch (e) {
        return null;
    }
}

async function openOrderDetailModal(orderId) {
    try {
        const res = await fetch(`/api/orders/${orderId}`);
        if (!res.ok) {
            alert("تعذر جلب تفاصيل الطلب");
            return;
        }
        const ord = await res.json();
        currentDetailOrderId = ord.id;
        currentDetailOrderNumber = ord.order_number;
        currentDetailOrderData = ord;

        // 1. Header info
        document.getElementById('detail-order-number-badge').textContent = `#${ord.order_number}`;

        // 2. Timeline timestamps
        const receivedFormatted = formatAppDateTime(ord.received_at || ord.created_at);
        document.getElementById('detail-time-received').textContent = receivedFormatted || 'غير محدد';

        const prepStartFormatted = formatAppDateTime(ord.preparing_started_at);
        const prepEl = document.getElementById('detail-time-preparing');
        if (prepStartFormatted) {
            prepEl.textContent = prepStartFormatted;
            prepEl.className = 'mt-1 font-mono text-xs font-bold text-blue-900 bg-blue-100 px-2 py-1 rounded-md border border-blue-300';
        } else {
            prepEl.textContent = '⏳ بانتظار استلام المنسق';
            prepEl.className = 'mt-1 font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded-md border border-slate-200';
        }

        const preparedFormatted = formatAppDateTime(ord.prepared_at);
        const readyEl = document.getElementById('detail-time-prepared');
        if (preparedFormatted) {
            readyEl.textContent = preparedFormatted;
            readyEl.className = 'mt-1 font-mono text-xs font-bold text-purple-900 bg-purple-100 px-2 py-1 rounded-md border border-purple-300';
        } else if (ord.status === 'preparing') {
            readyEl.textContent = '🌿 جاري التنسيق حالياً';
            readyEl.className = 'mt-1 font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-1 rounded-md border border-blue-200 animate-pulse';
        } else {
            readyEl.textContent = 'لم ينته بعد';
            readyEl.className = 'mt-1 font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded-md border border-slate-200';
        }

        const deliveredFormatted = formatAppDateTime(ord.delivered_at);
        const delivEl = document.getElementById('detail-time-delivered');
        if (deliveredFormatted) {
            delivEl.textContent = deliveredFormatted;
            delivEl.className = 'mt-1 font-mono text-xs font-bold text-emerald-900 bg-emerald-100 px-2 py-1 rounded-md border border-emerald-300';
        } else {
            delivEl.textContent = ord.status === 'out_for_delivery' ? '🚗 مع المندوب بالطريق' : 'لم يسلّم بعد';
            delivEl.className = 'mt-1 font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded-md border border-slate-200';
        }

        // Preparation duration calculation
        const durationBox = document.getElementById('detail-duration-box');
        const durationText = document.getElementById('detail-duration-text');
        if (ord.preparing_started_at && ord.prepared_at) {
            const dur = calculateDurationText(ord.preparing_started_at, ord.prepared_at);
            if (dur) {
                durationText.textContent = dur;
                durationBox.classList.remove('hidden');
            } else {
                durationBox.classList.add('hidden');
            }
        } else if (ord.preparing_started_at && !ord.prepared_at) {
            const durLive = calculateDurationText(ord.preparing_started_at, new Date().toISOString());
            if (durLive) {
                durationText.textContent = `${durLive} (مستمر حالياً)`;
                durationBox.classList.remove('hidden');
            } else {
                durationBox.classList.add('hidden');
            }
        } else {
            durationBox.classList.add('hidden');
        }

        // Event banner for Large Orders
        const eventBox = document.getElementById('detail-event-box');
        if (eventBox) {
            if (ord.order_type === 'large_event' || ord.event_name || ord.event_venue) {
                eventBox.classList.remove('hidden');
                const evName = document.getElementById('detail-event-name');
                if (evName) evName.textContent = ord.event_name || 'مناسبة / طلبية خاصة';
                const evVenue = document.getElementById('detail-event-venue');
                if (evVenue) evVenue.textContent = ord.event_venue || 'غير محدد';
                const evCoord = document.getElementById('detail-event-coordinator');
                if (evCoord) evCoord.textContent = ord.event_coordinator_contact || 'غير محدد';
                const evCountdown = document.getElementById('detail-event-days-countdown');
                if (evCountdown) {
                    const cd = getDeliveryCountdownText(ord.delivery_date);
                    evCountdown.textContent = cd ? `⏳ ${cd}` : `موعد التسليم: ${ord.delivery_date}`;
                }
            } else {
                eventBox.classList.add('hidden');
            }
        }

        // 3. Customer & logistics
        document.getElementById('detail-cust-name').textContent = ord.customer_name || '-';
        document.getElementById('detail-cust-phone').textContent = ord.customer_phone || '-';
        document.getElementById('detail-rec-name').textContent = ord.recipient_name || ord.customer_name || '-';
        document.getElementById('detail-rec-phone').textContent = ord.recipient_phone || ord.customer_phone || '-';
        document.getElementById('detail-rec-address').textContent = ord.recipient_address || 'استلام بالمعرض';
        document.getElementById('detail-delivery-slot').textContent = `${ord.delivery_date} (${ord.delivery_time_slot || 'غير محدد'})`;

        document.getElementById('detail-florist-name').textContent = ord.florist_name || 'لم يتم الإسناد بعد';
        document.getElementById('detail-driver-name').textContent = ord.driver_name || 'لم يتم التعيين بعد';
        document.getElementById('detail-status-badge').innerHTML = renderStatusBadge(ord.status);
        document.getElementById('detail-flower-colors').textContent = ord.flower_colors || 'حسب التنسيق العام للورد';

        // 4. Items table
        const itemsTbody = document.getElementById('detail-items-tbody');
        itemsTbody.innerHTML = '';
        if (ord.items && ord.items.length > 0) {
            ord.items.forEach(it => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td class="py-2.5 px-3 font-bold text-slate-800">${it.product_name}</td>
                    <td class="py-2.5 px-3 text-center font-bold text-slate-700">${it.quantity}</td>
                    <td class="py-2.5 px-3 font-mono">${it.unit_price.toFixed(2)} ر.س</td>
                    <td class="py-2.5 px-3 text-left font-black text-slate-900 font-mono">${it.total_price.toFixed(2)} ر.س</td>
                `;
                itemsTbody.appendChild(tr);
            });
        } else {
            itemsTbody.innerHTML = `<tr><td colspan="4" class="text-center py-4 text-slate-400">لا توجد بنود مسجلة</td></tr>`;
        }

        // Consumed flowers / materials by Florist
        const consumedBox = document.getElementById('detail-consumed-materials-box');
        const consumedTbody = document.getElementById('detail-materials-tbody');
        const consumedNotes = document.getElementById('detail-materials-notes');
        const matList = Array.isArray(ord.materials_used) ? ord.materials_used : [];

        if (consumedBox) {
            if (matList.length > 0 || ord.materials_notes) {
                consumedBox.classList.remove('hidden');
                if (consumedTbody) {
                    consumedTbody.innerHTML = '';
                    if (matList.length > 0) {
                        matList.forEach(m => {
                            const tr = document.createElement('tr');
                            tr.innerHTML = `
                                <td class="py-2 px-3 font-bold text-emerald-950">${m.name || '-'}</td>
                                <td class="py-2 px-3 text-center font-black text-emerald-800 font-mono">${m.qty || 1}</td>
                                <td class="py-2 px-3 text-center text-emerald-700 font-bold">${m.unit || 'حبة / غصن'}</td>
                            `;
                            consumedTbody.appendChild(tr);
                        });
                    } else {
                        consumedTbody.innerHTML = `<tr><td colspan="3" class="text-center py-2 text-emerald-600">تم تسجيل ملاحظات استهلاك دون جدول كميات</td></tr>`;
                    }
                }
                if (consumedNotes) {
                    if (ord.materials_notes) {
                        consumedNotes.textContent = `📝 ملاحظة المنسق عن الورد والمواد: ${ord.materials_notes}`;
                        consumedNotes.classList.remove('hidden');
                    } else {
                        consumedNotes.classList.add('hidden');
                    }
                }
            } else {
                consumedBox.classList.add('hidden');
            }
        }

        // 5. Card message & reference
        const cardBox = document.getElementById('detail-card-box');
        const cardMsg = document.getElementById('detail-card-message');
        if (ord.card_message) {
            cardMsg.textContent = `« ${ord.card_message} »`;
            cardBox.classList.remove('hidden');
        } else {
            cardMsg.textContent = '« لا يوجد كرت إهداء »';
        }

        const refBox = document.getElementById('detail-ref-box');
        const refBtn = document.getElementById('detail-ref-btn');
        const refGallery = document.getElementById('detail-ref-gallery');
        const refCountLabel = document.getElementById('detail-ref-count-label');
        const allRefs = (Array.isArray(ord.reference_images) && ord.reference_images.length > 0)
            ? ord.reference_images
            : (ord.reference_image ? [ord.reference_image] : []);

        if (allRefs.length > 0) {
            if (refBox) refBox.classList.remove('hidden');
            if (refCountLabel) refCountLabel.textContent = `(${allRefs.length} صور)`;
            if (refGallery) {
                refGallery.innerHTML = '';
                allRefs.forEach((imgUrl, i) => {
                    const thumb = document.createElement('div');
                    thumb.className = 'w-10 h-10 rounded-lg overflow-hidden border border-sky-300 cursor-pointer hover:opacity-90 relative shrink-0';
                    thumb.innerHTML = `<img src="${imgUrl}" class="w-full h-full object-cover"><span class="absolute bottom-0 right-0 bg-black/60 text-[8px] text-white px-0.5 font-mono">${i + 1}</span>`;
                    thumb.onclick = () => viewReferenceImageModal(imgUrl, `#${ord.order_number} - صورة تصميم ${i + 1}`);
                    refGallery.appendChild(thumb);
                });
            }
            if (refBtn) {
                refBtn.onclick = () => viewReferenceImageModal(allRefs[0], `#${ord.order_number} - صور التصميم (${allRefs.length})`);
            }
        } else {
            if (refBox) refBox.classList.add('hidden');
        }

        const compBox = document.getElementById('detail-completed-photo-box');
        const compBtn = document.getElementById('detail-completed-btn');
        const compUploadBtn = document.getElementById('detail-upload-completed-btn');
        const compStatusBadge = document.getElementById('detail-approval-status-badge');
        if (compBox) {
            compBox.classList.remove('hidden');
            if (ord.completed_image) {
                if (compBtn) {
                    compBtn.classList.remove('hidden');
                    compBtn.onclick = () => viewReferenceImageModal(ord.completed_image, `${ord.order_number} - صورة الورد المنجز`);
                }
                if (compUploadBtn) {
                    compUploadBtn.textContent = 'تغيير الصورة 📸';
                    compUploadBtn.onclick = () => openFloristCompleteWorkModal(ord.id, ord.order_number);
                }
                const compNoteBtn = document.getElementById('detail-approval-note-btn');
                if (compStatusBadge) {
                    if (ord.approval_status === 'approved') {
                        compStatusBadge.textContent = `تم التعميد 👑 (${ord.approved_by || 'الإدارة'})`;
                        compStatusBadge.className = 'text-[10px] text-emerald-700 font-bold';
                        if (compNoteBtn) {
                            compNoteBtn.classList.remove('hidden');
                            compNoteBtn.className = 'text-[10px] bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 px-2 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer';
                            compNoteBtn.innerHTML = `<i data-lucide="file-text" class="w-3 h-3 text-emerald-700"></i><span>الملاحظة 📝</span>`;
                            compNoteBtn.onclick = () => openNoteViewModal(ord.order_number, 'ملاحظات التعميد والموافقة', ord.approved_by || 'الإدارة', ord.approval_notes || 'تم التعميد واعتماد التنسيق بنجاح بدون ملاحظات ✅', 'approved');
                        }
                    } else if (ord.approval_status === 'revision_requested') {
                        compStatusBadge.textContent = 'رجوع الطلب ⚠️';
                        compStatusBadge.className = 'text-[10px] text-rose-700 font-bold';
                        if (compNoteBtn) {
                            compNoteBtn.classList.remove('hidden');
                            compNoteBtn.className = 'text-[10px] bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 px-2 py-0.5 rounded-md font-bold flex items-center gap-1 cursor-pointer animate-pulse';
                            compNoteBtn.innerHTML = `<i data-lucide="alert-triangle" class="w-3 h-3 text-rose-600"></i><span>الملاحظة 📝</span>`;
                            compNoteBtn.onclick = () => openNoteViewModal(ord.order_number, 'ملاحظات إرجاع الطلب والتعديل', ord.approved_by || 'نادر', ord.approval_notes || ord.notes || 'يرجى مراجعة التنسيق وتعديله وإعادة رفع الصورة', 'revision');
                        }
                    } else {
                        compStatusBadge.textContent = 'بانتظار التعميد ⏳';
                        compStatusBadge.className = 'text-[10px] text-amber-700 font-bold';
                        if (compNoteBtn) compNoteBtn.classList.add('hidden');
                    }
                }
            } else {
                if (compBtn) compBtn.classList.add('hidden');
                if (compUploadBtn) {
                    compUploadBtn.textContent = 'رفع صورة الورد الآن 📸';
                    compUploadBtn.onclick = () => openFloristCompleteWorkModal(ord.id, ord.order_number);
                }
                if (compStatusBadge) {
                    compStatusBadge.textContent = 'لم تُرفع بعد';
                    compStatusBadge.className = 'text-[10px] text-slate-400 font-medium';
                }
                const compNoteBtn = document.getElementById('detail-approval-note-btn');
                if (compNoteBtn) compNoteBtn.classList.add('hidden');
            }
        }

        // 6. Financial summary
        document.getElementById('detail-subtotal-val').textContent = `${(ord.subtotal || 0).toFixed(2)} ر.س`;
        document.getElementById('detail-tax-val').textContent = `${(ord.tax || 0).toFixed(2)} ر.س`;
        document.getElementById('detail-total-val').textContent = `${(ord.total_amount || 0).toFixed(2)} ر.س`;

        const payBadge = document.getElementById('detail-payment-badge');
        if (ord.payment_status === 'paid') {
            payBadge.innerHTML = `<span class="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold px-3 py-1 rounded-xl text-xs">مسدد بالكامل ✅</span>`;
        } else if (ord.payment_status === 'partial') {
            const paid = ord.paid_amount || 0;
            const remaining = (ord.remaining_amount !== undefined && ord.remaining_amount !== null) ? ord.remaining_amount : Math.max(0, (ord.total_amount || 0) - paid);
            payBadge.innerHTML = `
                <div class="text-left space-y-1">
                    <span class="bg-blue-500/20 text-blue-300 border border-blue-500/40 font-bold px-3 py-1 rounded-xl text-xs inline-block">مسدد جزئياً ⏳</span>
                    <div class="text-[11px] text-cream-200">
                        <span>المدفوع: <strong class="text-emerald-300 font-mono">${paid.toFixed(2)} ر.س</strong></span>
                        <span class="mx-1">•</span>
                        <span>المتبقي: <strong class="text-amber-300 font-mono">${remaining.toFixed(2)} ر.س</strong></span>
                    </div>
                </div>
            `;
        } else {
            payBadge.innerHTML = `<span class="bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold px-3 py-1 rounded-xl text-xs">غير مسدد (آجل) ⚠️</span>`;
        }

        // 7. Manager Revision Notes Box
        const detailRevBox = document.getElementById('detail-revision-box');
        const detailRevAuthor = document.getElementById('detail-revision-author');
        const detailRevText = document.getElementById('detail-revision-note-text');
        if (detailRevBox) {
            if (ord.approval_status === 'revision_requested') {
                detailRevBox.classList.remove('hidden');
                if (detailRevAuthor) detailRevAuthor.textContent = ord.approved_by || 'نادر';
                if (detailRevText) detailRevText.textContent = ord.approval_notes || ord.notes || 'يرجى مراجعة التنسيق وتعديله';
            } else {
                detailRevBox.classList.add('hidden');
            }
        }

        openModal('modal-order-detail');
        initIcons();
    } catch (err) {
        console.error("Open order detail error:", err);
    }
}

let currentDetailOrderId = null;
let currentDetailOrderNumber = null;
let currentDetailOrderData = null;

function handleEditFromDetailModal() {
    if (!currentDetailOrderId) return;
    const oId = currentDetailOrderId;
    closeModal('modal-order-detail');
    openEditOrderModal(oId);
}
window.handleEditFromDetailModal = handleEditFromDetailModal;

function handleDeleteFromDetailModal() {
    if (!currentDetailOrderId) return;
    const oId = currentDetailOrderId;
    const oNum = currentDetailOrderNumber;
    closeModal('modal-order-detail');
    deleteSingleOrder(oId, oNum);
}
window.handleDeleteFromDetailModal = handleDeleteFromDetailModal;

function handlePrintFromDetailModal() {
    if (!currentDetailOrderId) return;
    openInvoicePrintModalByOrder(currentDetailOrderId);
}
window.handlePrintFromDetailModal = handlePrintFromDetailModal;

function getOrderStatusArabicLabel(status) {
    const map = {
        new: 'طلب جديد',
        preparing: 'قيد التنسيق والتجهيز',
        ready: 'جاهز للتسليم',
        out_for_delivery: 'مع المندوب بالطريق',
        delivered: 'تم التوصيل',
        cancelled: 'ملغي'
    };
    return map[status] || status || '-';
}

function renderOrderDetailsPrintSheet(ord) {
    const sheet = document.getElementById('printable-order-detail-sheet');
    if (!sheet) return;

    const isFlorist = currentUser && currentUser.role === 'florist';
    const isLargeEvent = (ord.order_type === 'large_event') || !!(ord.event_name || ord.event_venue);
    const items = Array.isArray(ord.items) ? ord.items : [];
    const mats = Array.isArray(ord.materials_used) ? ord.materials_used : [];
    const allRefs = (Array.isArray(ord.reference_images) && ord.reference_images.length > 0)
        ? ord.reference_images
        : (ord.reference_image ? [ord.reference_image] : []);

    const printDateStr = formatGregorianDate(new Date(), true);
    const receivedAtStr = formatAppDateTime(ord.received_at || ord.created_at) || '-';
    const prepStartStr = formatAppDateTime(ord.preparing_started_at) || 'قيد الانتظار';
    const preparedStr = formatAppDateTime(ord.prepared_at) || 'قيد التنسيق';
    const deliveredStr = formatAppDateTime(ord.delivered_at) || 'لم يُسلّم بعد';

    let paymentLabel = 'غير مسدد (آجل)';
    let paymentColor = '#b45309';
    if (ord.payment_status === 'paid') {
        paymentLabel = 'مسدد بالكامل ✅';
        paymentColor = '#047857';
    } else if (ord.payment_status === 'partial') {
        const paid = Number(ord.paid_amount || 0);
        const rem = (ord.remaining_amount !== undefined && ord.remaining_amount !== null)
            ? Number(ord.remaining_amount)
            : Math.max(0, Number(ord.total_amount || 0) - paid);
        paymentLabel = `مسدد جزئياً (المدفوع: ${paid.toFixed(2)} ر.س | المتبقي: ${rem.toFixed(2)} ر.س)`;
        paymentColor = '#1d4ed8';
    }

    const itemsRowsHtml = items.length > 0
        ? items.map((it, idx) => `
            <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 8px 10px; font-weight: 700; color: #1e293b;">${idx + 1}. ${escapeHtml(it.product_name || '-')}</td>
                <td style="padding: 8px 10px; text-align: center; font-weight: 800; color: #334155;">${escapeHtml(it.quantity || 1)}</td>
                ${!isFlorist ? `
                    <td style="padding: 8px 10px; text-align: center; font-family: monospace;">${Number(it.unit_price || 0).toFixed(2)} ر.س</td>
                    <td style="padding: 8px 10px; text-align: left; font-weight: 800; font-family: monospace;">${Number(it.total_price || 0).toFixed(2)} ر.س</td>
                ` : ''}
            </tr>
        `).join('')
        : `<tr><td colspan="${isFlorist ? 2 : 4}" style="padding: 12px; text-align: center; color: #94a3b8;">لا توجد بنود مسجلة</td></tr>`;

    const eventHtml = isLargeEvent ? `
        <div style="background: #fffbeb; border: 1.5px solid #f59e0b; border-radius: 12px; padding: 12px 14px; margin-bottom: 14px;">
            <div style="font-weight: 900; color: #92400e; font-size: 13px; margin-bottom: 6px;">✨ طلب خاص / مناسبة: ${escapeHtml(ord.event_name || 'مناسبة خاصة')}</div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px; color: #334155;">
                <div><strong>موقع القاعة / الفعالية:</strong> ${escapeHtml(ord.event_venue || 'غير محدد')}</div>
                <div><strong>مسؤول الموقع / المنسق:</strong> ${escapeHtml(ord.event_coordinator_contact || 'غير محدد')}</div>
            </div>
        </div>
    ` : '';

    const materialsHtml = (mats.length > 0 || ord.materials_notes) ? `
        <div style="background: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 12px; padding: 12px 14px; margin-bottom: 14px;">
            <div style="font-weight: 800; color: #065f46; font-size: 12px; margin-bottom: 6px;">🌸 الورد والمواد المستهلكة فعلياً (سجل المنسق)</div>
            ${mats.length > 0 ? `
                <table style="width: 100%; border-collapse: collapse; font-size: 11px; background: #ffffff; border-radius: 8px; overflow: hidden;">
                    <thead>
                        <tr style="background: #d1fae5; color: #065f46;">
                            <th style="padding: 6px 8px; text-align: right;">الورد / المادة</th>
                            <th style="padding: 6px 8px; text-align: center;">الكمية</th>
                            <th style="padding: 6px 8px; text-align: center;">الوحدة</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${mats.map(m => `
                            <tr style="border-top: 1px solid #d1fae5;">
                                <td style="padding: 6px 8px; font-weight: 700;">${escapeHtml(m.name || '-')}</td>
                                <td style="padding: 6px 8px; text-align: center; font-weight: 800;">${escapeHtml(m.qty || m.quantity || 1)}</td>
                                <td style="padding: 6px 8px; text-align: center;">${escapeHtml(m.unit || 'حبة / غصن')}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            ` : ''}
            ${ord.materials_notes ? `<div style="margin-top: 6px; font-size: 11px; color: #065f46;"><strong>ملاحظة استهلاك:</strong> ${escapeHtml(ord.materials_notes)}</div>` : ''}
        </div>
    ` : '';

    const refsHtml = allRefs.length > 0 ? `
        <div style="border: 1px solid #bae6fd; background: #f0f9ff; border-radius: 12px; padding: 12px 14px; margin-bottom: 14px; page-break-inside: avoid;">
            <div style="font-weight: 800; color: #0369a1; font-size: 12px; margin-bottom: 8px;">🖼️ الصور المرجعية للتصميم (${allRefs.length})</div>
            <div style="display: flex; flex-wrap: wrap; gap: 10px;">
                ${allRefs.map(url => `<img src="${url}" style="width: 110px; height: 110px; object-fit: cover; border-radius: 10px; border: 1px solid #7dd3fc;">`).join('')}
            </div>
        </div>
    ` : '';

    const financialHtml = !isFlorist ? `
        <div style="background: #23261f; color: #faf5ef; border-radius: 14px; padding: 14px 16px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; gap: 12px; page-break-inside: avoid;">
            <div style="font-size: 12px; line-height: 1.7;">
                <div>المبلغ قبل الضريبة: <strong style="font-family: monospace;">${Number(ord.subtotal || 0).toFixed(2)} ر.س</strong> &nbsp;|&nbsp; التوصيل: <strong style="font-family: monospace;">${Number(ord.delivery_fee || 0).toFixed(2)} ر.س</strong> &nbsp;|&nbsp; الخصم: <strong style="font-family: monospace;">${Number(ord.discount || 0).toFixed(2)} ر.س</strong> &nbsp;|&nbsp; الضريبة (15%): <strong style="font-family: monospace;">${Number(ord.tax || 0).toFixed(2)} ر.س</strong></div>
                <div style="font-size: 16px; font-weight: 900; color: #efba9c; margin-top: 2px;">الإجمالي الشامل: <span style="font-family: monospace;">${Number(ord.total_amount || 0).toFixed(2)} ر.س</span></div>
            </div>
            <div style="background: #ffffff; color: ${paymentColor}; padding: 8px 12px; border-radius: 10px; font-size: 11px; font-weight: 800; text-align: center;">
                ${paymentLabel}
            </div>
        </div>
    ` : '';

    sheet.innerHTML = `
        <div style="font-family: 'Tajawal', sans-serif; color: #1e293b; max-width: 100%; margin: 0 auto; direction: rtl;">
            <!-- Header -->
            <div style="display: flex; justify-content: space-between; align-items: center; background: #23261f; color: #faf5ef; padding: 14px 18px; border-radius: 14px; margin-bottom: 14px;">
                <div style="display: flex; align-items: center; gap: 12px;">
                    <img src="/static/images/logo_light.png" alt="نبت" style="height: 44px; width: auto; object-fit: contain;">
                    <div>
                        <div style="font-size: 17px; font-weight: 900; letter-spacing: 0.2px;">تفاصيل الطلب | نبت للورد</div>
                        <div style="font-size: 11px; color: #eedac3;">تاريخ الطباعة: ${escapeHtml(printDateStr)}</div>
                    </div>
                </div>
                <div style="text-align: left;">
                    <div style="font-family: monospace; font-size: 18px; font-weight: 900; color: #efba9c;">#${escapeHtml(ord.order_number || '-')}</div>
                    <div style="font-size: 11px; font-weight: 700; color: #ffffff; margin-top: 2px;">الحالة: ${escapeHtml(getOrderStatusArabicLabel(ord.status))}</div>
                </div>
            </div>

            ${eventHtml}

            <!-- Customer & Team Grid -->
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; font-size: 12px;">
                <div style="border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px 14px; background: #f8fafc; line-height: 1.85;">
                    <div style="font-weight: 900; color: #23261f; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; margin-bottom: 6px; font-size: 13px;">👤 بيانات العميل والتوصيل</div>
                    <div><strong>العميل:</strong> ${escapeHtml(ord.customer_name || '-')} (<span style="font-family: monospace;">${escapeHtml(ord.customer_phone || '-')}</span>)</div>
                    <div><strong>المستلم:</strong> ${escapeHtml(ord.recipient_name || ord.customer_name || '-')} (<span style="font-family: monospace;">${escapeHtml(ord.recipient_phone || ord.customer_phone || '-')}</span>)</div>
                    <div><strong>العنوان:</strong> ${escapeHtml(ord.recipient_address || 'استلام من المحل')}</div>
                    <div><strong>موعد التسليم:</strong> <span style="font-weight: 800; color: #3f4437;">${escapeHtml(ord.delivery_date || '-')} (${escapeHtml(ord.delivery_time_slot || 'غير محدد')})</span></div>
                </div>

                <div style="border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px 14px; background: #f8fafc; line-height: 1.85;">
                    <div style="font-weight: 900; color: #23261f; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; margin-bottom: 6px; font-size: 13px;">🌸 فريق العمل ومواصفات التنسيق</div>
                    <div><strong>منسّق الورد:</strong> <span style="color: #6b21a8; font-weight: 800;">${escapeHtml(ord.florist_name || 'لم يُسند بعد')}</span></div>
                    <div><strong>مندوب التوصيل:</strong> <span style="color: #3730a3; font-weight: 800;">${escapeHtml(ord.driver_name || 'لم يُعيّن بعد')}</span></div>
                    <div><strong>ألوان الورد والتغليف:</strong> <span style="color: #be123c; font-weight: 800;">${escapeHtml(ord.flower_colors || 'حسب التنسيق العام')}</span></div>
                    <div><strong>تصنيف الطلب:</strong> ${isLargeEvent ? 'طلب خاص / مناسبة ✨' : 'طلب يومي 🌸'}</div>
                </div>
            </div>

            <!-- Items Table -->
            <div style="margin-bottom: 14px;">
                <div style="font-weight: 900; color: #23261f; font-size: 13px; margin-bottom: 6px;">💐 مكونات وبنود الطلب</div>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden;">
                    <thead>
                        <tr style="background: #4c5143; color: #ffffff;">
                            <th style="padding: 8px 10px; text-align: right;">الصنف / تفاصيل الورد</th>
                            <th style="padding: 8px 10px; text-align: center; width: 70px;">الكمية</th>
                            ${!isFlorist ? `
                                <th style="padding: 8px 10px; text-align: center; width: 120px;">سعر الوحدة</th>
                                <th style="padding: 8px 10px; text-align: left; width: 120px;">الإجمالي</th>
                            ` : ''}
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsRowsHtml}
                    </tbody>
                </table>
            </div>

            <!-- Card Message & Notes -->
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; font-size: 12px; page-break-inside: avoid;">
                <div style="background: #fff1f2; border: 1.5px solid #fda4af; border-radius: 12px; padding: 12px 14px;">
                    <div style="font-weight: 900; color: #9f1239; margin-bottom: 5px;">💌 نص كرت الإهداء:</div>
                    <div style="font-size: 13px; font-weight: 700; color: #4c0519; white-space: pre-wrap; line-height: 1.6;">${ord.card_message ? `« ${escapeHtml(ord.card_message)} »` : 'لا يوجد كرت إهداء'}</div>
                </div>
                <div style="background: #faf5ef; border: 1.5px solid #e0c4a4; border-radius: 12px; padding: 12px 14px;">
                    <div style="font-weight: 900; color: #542f26; margin-bottom: 5px;">📝 ملاحظات التجهيز والطلب:</div>
                    <div style="font-size: 12px; font-weight: 600; color: #334155; white-space: pre-wrap; line-height: 1.6;">${ord.notes ? escapeHtml(ord.notes) : 'لا توجد ملاحظات إضافية'}</div>
                </div>
            </div>

            ${refsHtml}
            ${materialsHtml}
            ${financialHtml}

            <!-- Timeline -->
            <div style="border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 14px; background: #f8fafc; font-size: 11px; page-break-inside: avoid;">
                <div style="font-weight: 800; color: #334155; margin-bottom: 6px;">⏱️ سجل التوقيتات ومراحل التنفيذ</div>
                <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;">
                    <div><strong>1. الاستلام:</strong><br><span style="font-family: monospace;">${escapeHtml(receivedAtStr)}</span></div>
                    <div><strong>2. بدء التنسيق:</strong><br><span style="font-family: monospace;">${escapeHtml(prepStartStr)}</span></div>
                    <div><strong>3. الانتهاء:</strong><br><span style="font-family: monospace;">${escapeHtml(preparedStr)}</span></div>
                    <div><strong>4. التسليم:</strong><br><span style="font-family: monospace;">${escapeHtml(deliveredStr)}</span></div>
                </div>
            </div>
        </div>
    `;
}

function triggerOrderDetailsPrint(ord) {
    renderOrderDetailsPrintSheet(ord);
    document.body.classList.add('printing-order-details');

    const cleanup = () => {
        document.body.classList.remove('printing-order-details');
        window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    // Wait briefly for images inside the print sheet to load (max 700ms)
    const sheet = document.getElementById('printable-order-detail-sheet');
    const imgs = sheet ? Array.from(sheet.querySelectorAll('img')) : [];
    const imgPromises = imgs.map(img => {
        if (img.complete) return Promise.resolve();
        return new Promise(resolve => {
            img.onload = resolve;
            img.onerror = resolve;
            setTimeout(resolve, 700);
        });
    });

    Promise.all(imgPromises).then(() => {
        setTimeout(() => {
            window.print();
            setTimeout(cleanup, 1500);
        }, 80);
    });
}

async function printOrderDetails(orderId) {
    try {
        if (currentDetailOrderData && currentDetailOrderData.id === orderId) {
            triggerOrderDetailsPrint(currentDetailOrderData);
            return;
        }
        const res = await fetch(`/api/orders/${orderId}`);
        if (!res.ok) {
            alert("تعذر جلب تفاصيل الطلب للطباعة");
            return;
        }
        const ord = await res.json();
        triggerOrderDetailsPrint(ord);
    } catch (err) {
        console.error("Print order details error:", err);
        alert("حدث خطأ أثناء تجهيز ورقة طباعة تفاصيل الطلب");
    }
}
window.printOrderDetails = printOrderDetails;

async function printCurrentOrderDetails() {
    if (currentDetailOrderData) {
        triggerOrderDetailsPrint(currentDetailOrderData);
    } else if (currentDetailOrderId) {
        await printOrderDetails(currentDetailOrderId);
    }
}
window.printCurrentOrderDetails = printCurrentOrderDetails;

function addOrderItemRow(defaultName = '', defaultPrice = '', defaultQty = 1) {
    const container = document.getElementById('order-items-rows');
    const rowId = `item-row-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const div = document.createElement('div');
    div.id = rowId;
    div.className = 'grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-2xl border border-slate-200 transition-all hover:border-brand-300';

    div.innerHTML = `
        <div class="col-span-7">
            <input type="text" value="${defaultName}" oninput="calculateOrderModalTotals()" placeholder="اكتب تفاصيل الورد هنا... مثلاً: ورد جوري أحمر 30 وردة مع تغليف أسود وشريطة بيضاء" class="item-name-input w-full text-xs px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-brand-500 font-medium">
        </div>
        <div class="col-span-2">
            <input type="number" value="${defaultQty}" min="1" oninput="calculateOrderModalTotals()" class="item-qty-input w-full text-xs px-2 py-2.5 bg-white border border-slate-200 rounded-xl text-center font-bold focus:outline-none focus:border-brand-500" placeholder="1">
        </div>
        <div class="col-span-2">
            <input type="number" step="0.01" value="${defaultPrice}" oninput="calculateOrderModalTotals()" class="item-price-input w-full text-xs px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-left font-bold focus:outline-none focus:border-brand-500" placeholder="السعر شامل">
        </div>
        <div class="col-span-1 text-center">
            <button type="button" onclick="removeOrderItemRow('${rowId}')" title="حذف هذا الصنف" class="text-slate-400 hover:text-rose-600 p-2 transition-all cursor-pointer">
                <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
        </div>
    `;
    container.appendChild(div);
    initIcons();
}

function removeOrderItemRow(rowId) {
    const row = document.getElementById(rowId);
    if (row) {
        row.remove();
        const remaining = document.querySelectorAll('#order-items-rows > div');
        if (remaining.length === 0) {
            addOrderItemRow();
        }
        calculateOrderModalTotals();
    }
}

function quickFillBouquet(name, price) {
    const rows = document.querySelectorAll('#order-items-rows > div');
    let targetRow = null;

    // Check if the last row is empty
    if (rows.length > 0) {
        const lastRow = rows[rows.length - 1];
        const lastInput = lastRow.querySelector('.item-name-input');
        if (lastInput && !lastInput.value.trim()) {
            targetRow = lastRow;
        }
    }

    if (targetRow) {
        targetRow.querySelector('.item-name-input').value = name;
        targetRow.querySelector('.item-price-input').value = price;
        calculateOrderModalTotals();
    } else {
        addOrderItemRow(name, price, 1);
        calculateOrderModalTotals();
    }
}

function handleOrderPaymentStatusChange() {
    const payStatusEl = document.getElementById('order-payment-status');
    const container = document.getElementById('order-partial-payment-container');
    const previewLine = document.getElementById('modal-order-partial-preview-line');
    const paidInput = document.getElementById('order-paid-amount');
    
    if (!payStatusEl) return;
    const isPartial = (payStatusEl.value === 'partial');
    
    if (container) {
        if (isPartial) {
            container.classList.remove('hidden');
            if (paidInput && (!paidInput.value || parseFloat(paidInput.value) <= 0)) {
                setTimeout(() => paidInput.focus(), 100);
            }
        } else {
            container.classList.add('hidden');
        }
    }
    
    if (previewLine) {
        if (isPartial) {
            previewLine.classList.remove('hidden');
            previewLine.classList.add('flex');
        } else {
            previewLine.classList.add('hidden');
            previewLine.classList.remove('flex');
        }
    }
    
    calculateOrderModalTotals();
}
window.handleOrderPaymentStatusChange = handleOrderPaymentStatusChange;

function calculateOrderModalTotals() {
    let itemsGross = 0;
    const rows = document.querySelectorAll('#order-items-rows > div');
    rows.forEach(r => {
        const qty = parseFloat(r.querySelector('.item-qty-input')?.value || 1);
        const price = parseFloat(r.querySelector('.item-price-input')?.value || 0);
        itemsGross += (qty * price);
    });

    const deliveryFee = parseFloat(document.getElementById('order-delivery-fee')?.value || 0);
    const discount = parseFloat(document.getElementById('order-discount')?.value || 0);

    // Total is tax inclusive
    const totalInclusive = Math.max(0, itemsGross + deliveryFee - discount);
    // Base amount before VAT: Total / 1.15
    const subtotalBeforeTax = totalInclusive / 1.15;
    const taxAmount = totalInclusive - subtotalBeforeTax;

    const subtotalEl = document.getElementById('modal-order-subtotal-preview');
    if (subtotalEl) subtotalEl.textContent = `${subtotalBeforeTax.toFixed(2)} ر.س`;

    const taxEl = document.getElementById('modal-order-tax-preview');
    if (taxEl) taxEl.textContent = `${taxAmount.toFixed(2)} ر.س`;

    const totalEl = document.getElementById('modal-order-total-preview');
    if (totalEl) totalEl.textContent = `${totalInclusive.toFixed(2)} ر.س`;

    // Partial Payment calculation
    const payStatusEl = document.getElementById('order-payment-status');
    const isPartial = payStatusEl && payStatusEl.value === 'partial';
    const paidInput = document.getElementById('order-paid-amount');
    const remainingEl = document.getElementById('order-remaining-amount-preview');
    const previewLine = document.getElementById('modal-order-partial-preview-line');
    const paidSummaryEl = document.getElementById('modal-order-paid-summary');
    const remSummaryEl = document.getElementById('modal-order-remaining-summary');

    if (isPartial) {
        const paidAmount = parseFloat(paidInput?.value || 0);
        const remaining = Math.max(0, totalInclusive - paidAmount);

        if (remainingEl) remainingEl.textContent = `${remaining.toFixed(2)} ر.س`;
        if (paidSummaryEl) paidSummaryEl.textContent = `${paidAmount.toFixed(2)} ر.س`;
        if (remSummaryEl) remSummaryEl.textContent = `${remaining.toFixed(2)} ر.س`;

        if (previewLine) {
            previewLine.classList.remove('hidden');
            previewLine.classList.add('flex');
        }
    } else {
        if (previewLine) {
            previewLine.classList.add('hidden');
            previewLine.classList.remove('flex');
        }
    }
}

async function handleCreateOrder(event) {
    event.preventDefault();

    const items = [];
    const rows = document.querySelectorAll('#order-items-rows > div');
    rows.forEach(r => {
        const nameInput = r.querySelector('.item-name-input');
        const name = nameInput ? nameInput.value.trim() : '';
        const qty = parseInt(r.querySelector('.item-qty-input')?.value || 1);
        const price = parseFloat(r.querySelector('.item-price-input')?.value || 0);

        if (name && price > 0) {
            items.push({
                product_id: null,
                product_name: name,
                quantity: qty,
                unit_price: price
            });
        }
    });

    if (items.length === 0) {
        alert("يرجى كتابة تفاصيل الورد وتحديد سعرها");
        return;
    }

    const floristVal = document.getElementById('order-florist-select')?.value;
    const orderType = document.getElementById('order-type-input')?.value || currentOrderType || 'regular';
    const eventName = document.getElementById('order-event-name')?.value.trim() || null;
    const eventVenue = document.getElementById('order-event-venue')?.value.trim() || null;
    const eventCoord = document.getElementById('order-event-coordinator')?.value.trim() || null;
    const refImages = currentOrderReferenceImages.length > 0 
        ? currentOrderReferenceImages 
        : (document.getElementById('order-ref-image-url')?.value ? [document.getElementById('order-ref-image-url').value] : []);

    const payload = {
        order_type: orderType,
        event_name: eventName,
        event_venue: eventVenue,
        event_coordinator_contact: eventCoord,
        reference_images: refImages,
        customer_name: document.getElementById('order-cust-name').value,
        customer_phone: document.getElementById('order-cust-phone').value,
        recipient_name: document.getElementById('order-rec-name').value || null,
        recipient_phone: document.getElementById('order-rec-phone').value || null,
        recipient_address: document.getElementById('order-rec-address').value || null,
        location_url: document.getElementById('order-rec-location').value || null,
        card_message: document.getElementById('order-card-message').value || null,
        reference_image: refImages[0] || null,
        flower_colors: document.getElementById('order-flower-colors-input')?.value.trim() || null,
        delivery_date: document.getElementById('order-delivery-date').value,
        delivery_time_slot: document.getElementById('order-time-slot').value,
        driver_id: document.getElementById('order-driver-select').value ? parseInt(document.getElementById('order-driver-select').value) : null,
        florist_id: floristVal ? parseInt(floristVal) : null,
        created_by: "المدير (Admin)",
        delivery_fee: parseFloat(document.getElementById('order-delivery-fee').value || 0),
        discount: parseFloat(document.getElementById('order-discount').value || 0),
        payment_status: document.getElementById('order-payment-status').value,
        paid_amount: parseFloat(document.getElementById('order-paid-amount')?.value || 0),
        payment_method: document.getElementById('order-payment-method').value,
        notes: document.getElementById('order-notes').value || null,
        items: items
    };

    try {
        let res, result;
        if (editingOrderId) {
            res = await fetch(`/api/orders/${editingOrderId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            result = await res.json();
            if (result.success) {
                closeModal('modal-new-order');
                const editedNum = result.order_number || '';
                editingOrderId = null;
                loadDashboardData();
                loadOrders();
                loadInvoices();
                alert(`✓ تم حفظ وتحديث بيانات الطلب #${editedNum} بنجاح 💾`);
            } else {
                alert(result.detail || "حدث خطأ أثناء تعديل الطلب");
            }
        } else {
            res = await fetch('/api/orders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            result = await res.json();
            if (result.success) {
                closeModal('modal-new-order');
                loadDashboardData();
                loadOrders();
                loadInvoices();
                switchTab('orders');

                let alertMsg = `✓ تم إنشاء الطلب بنجاح برقم: ${result.order_number}`;
                if (result.assigned_florist) {
                    if (result.florist_deferred) {
                        alertMsg += `\n🕐 لأن الوقت حالياً خارج أوقات الدوام (1 ظهراً - 11 مساءً)، تم جدولة الطلب للمنسق (${result.assigned_florist.name}) وسيصله تلقائياً مع إشعار الواتساب ${result.florist_notify_label || 'بداية الدوام (1:00 ظهراً)'} 🌸`;
                    } else {
                        alertMsg += `\nتم إرسال مهمة التنسيق للمنسق (${result.assigned_florist.name}) عبر الواتساب بنجاح 🌸`;
                    }
                }
                alert(alertMsg);
            } else {
                alert(result.detail || "حدث خطأ أثناء حفظ الطلب");
            }
        }
    } catch (err) {
        console.error("Order creation/update failed:", err);
    }
}

// 4. WHATSAPP ENGINE & CHAT
async function checkWhatsAppStatus() {
    try {
        const res = await fetch('/api/whatsapp/status');
        const data = await res.json();
        const pill = document.getElementById('wa-connection-pill');
        if (pill) {
            if (data.status === 'connected') {
                let displayPhone = data.phone || "0500475452";
                if (displayPhone.startsWith("+966")) displayPhone = "0" + displayPhone.slice(4);
                else if (displayPhone.startsWith("966")) displayPhone = "0" + displayPhone.slice(3);
                pill.className = 'text-xs bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full flex items-center gap-1 font-mono';
                pill.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> متصل (${displayPhone})`;
            } else {
                pill.className = 'text-xs bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full flex items-center gap-1 font-mono';
                pill.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span> غير متصل`;
            }
        }

        const botBtn = document.getElementById('bot-toggle-btn');
        if (botBtn) {
            if (data.bot_enabled) {
                botBtn.className = 'text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-0.5 rounded-lg shadow-2xs cursor-pointer';
                botBtn.textContent = 'مفعل ويرد آلياً ✅';
            } else {
                botBtn.className = 'text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white px-2 py-0.5 rounded-lg shadow-2xs cursor-pointer';
                botBtn.textContent = 'معطل نهائياً 🛑';
            }
        }
    } catch (err) {
        console.error("WhatsApp status check error:", err);
    }
}

let currentWaPairingCode = "";

function switchWaConnectMethod(method) {
    const codeView = document.getElementById('wa-method-code');
    const qrView = document.getElementById('wa-method-qr');
    const btnCode = document.getElementById('tab-btn-wa-code');
    const btnQr = document.getElementById('tab-btn-wa-qr');

    if (method === 'code') {
        codeView.classList.remove('hidden');
        qrView.classList.add('hidden');
        btnCode.className = 'flex-1 py-2 rounded-xl transition-all bg-white text-brand-700 shadow-sm flex items-center justify-center gap-1.5';
        btnQr.className = 'flex-1 py-2 rounded-xl transition-all text-slate-500 hover:text-slate-700 flex items-center justify-center gap-1.5';
    } else {
        codeView.classList.add('hidden');
        qrView.classList.remove('hidden');
        btnQr.className = 'flex-1 py-2 rounded-xl transition-all bg-white text-brand-700 shadow-sm flex items-center justify-center gap-1.5';
        btnCode.className = 'flex-1 py-2 rounded-xl transition-all text-slate-500 hover:text-slate-700 flex items-center justify-center gap-1.5';
    }
}

async function requestWaPairingCode() {
    const input = document.getElementById('wa-pairing-phone-input');
    const phone = input.value.trim() || "0501234567";
    const display = document.getElementById('wa-generated-code-display');
    
    display.textContent = "جاري التوليد...";
    try {
        const res = await fetch('/api/whatsapp/pairing-code', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: phone })
        });
        const data = await res.json();
        if (data.success) {
            currentWaPairingCode = data.pairing_code;
            display.textContent = data.pairing_code;
        } else {
            display.textContent = "خطأ في التوليد";
        }
    } catch (err) {
        console.error("Pairing code error:", err);
        display.textContent = "خطأ بالاتصال";
    }
}

function copyPairingCode() {
    if (!currentWaPairingCode) return;
    navigator.clipboard.writeText(currentWaPairingCode).then(() => {
        alert("تم نسخ كود الاقتران بنجاح: " + currentWaPairingCode);
    }).catch(() => {
        alert("الكود: " + currentWaPairingCode);
    });
}

async function confirmWaCodeConnection() {
    const phone = document.getElementById('wa-pairing-phone-input').value.trim() || "0501234567";
    try {
        await fetch('/api/whatsapp/connect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: phone })
        });
        closeModal('modal-whatsapp-qr');
        checkWhatsAppStatus();
        alert("🎉 تم ربط واتساب نبت بنجاح! السيستم جاهز الآن للرد التلقائي وإرسال إشعارات الطلبات.");
    } catch (err) {
        console.error("Connect error:", err);
    }
}

let waQrPollInterval = null;

async function openWhatsAppModal() {
    if (!isFaisalUser()) {
        alert("عذراً! خاصية ربط وإعدادات الواتس اب مخصصة لمدير العمليات (فيصل) فقط.");
        return;
    }
    try {
        const res = await fetch('/api/whatsapp/qr');
        const data = await res.json();
        const imgElem = document.getElementById('wa-qr-img');
        if (imgElem) imgElem.src = data.qr_image;
        openModal('modal-whatsapp-qr');
        switchWaConnectMethod('qr'); // Show real QR directly!

        // Auto poll status to detect when user scans with phone
        if (waQrPollInterval) clearInterval(waQrPollInterval);
        waQrPollInterval = setInterval(async () => {
            const modal = document.getElementById('modal-whatsapp-qr');
            if (!modal || modal.classList.contains('hidden')) {
                clearInterval(waQrPollInterval);
                waQrPollInterval = null;
                return;
            }
            try {
                const sRes = await fetch('/api/whatsapp/status');
                const sData = await sRes.json();
                if (sData.ultramsg_connected) {
                    clearInterval(waQrPollInterval);
                    waQrPollInterval = null;
                    closeModal('modal-whatsapp-qr');
                    checkWhatsAppStatus();
                    alert("🎉 تم ربط واتساب نبت بنجاح! جميع رسائل الطلبات تنطلق فوراً.");
                }
            } catch (e) {}
        }, 3000);
    } catch (err) {
        console.error("Error fetching QR:", err);
    }
}

async function simulateWhatsAppScan() {
    try {
        await fetch('/api/whatsapp/connect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: "+966501234567" })
        });
        closeModal('modal-whatsapp-qr');
        checkWhatsAppStatus();
        alert("تم ربط واتساب نبت بنجاح عبر QR! السيستم جاهز الآن للإرسال التلقائي والردود.");
    } catch (err) {
        console.error("Connect error:", err);
    }
}

function renderWhatsAppConversationsList(conversations) {
    const list = document.getElementById('wa-conversations-list');
    if (!list) return;
    list.innerHTML = '';

    if (!conversations || conversations.length === 0) {
        list.innerHTML = `<p class="p-6 text-xs text-slate-400 text-center">لا توجد محادثات مطابقة</p>`;
        return;
    }

    conversations.forEach((c, idx) => {
        const isActive = currentActiveChatPhone && (c.phone === currentActiveChatPhone || c.phone.endsWith(currentActiveChatPhone.slice(-9)));
        const div = document.createElement('div');
        div.onclick = () => selectWhatsAppConversation(c.phone, c.name);
        div.className = `p-3.5 hover:bg-emerald-50/70 cursor-pointer transition-colors flex items-center gap-3 ${isActive ? 'bg-emerald-50 border-r-4 border-r-emerald-600' : ''}`;
        
        const initial = (c.name || 'ع').charAt(0).toUpperCase();
        const timeStr = c.timestamp ? (c.timestamp.includes(' ') ? c.timestamp.split(' ')[1].slice(0, 5) : c.timestamp) : '';
        
        div.innerHTML = `
            <div class="w-10 h-10 rounded-full ${isActive ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'} font-bold flex items-center justify-center text-xs flex-shrink-0 shadow-sm">
                ${initial}
            </div>
            <div class="flex-1 min-w-0">
                <div class="flex justify-between items-center mb-0.5">
                    <strong class="text-xs text-slate-800 truncate block">${c.name}</strong>
                    <span class="text-[10px] text-slate-400 font-mono">${timeStr}</span>
                </div>
                <p class="text-[11px] text-slate-500 truncate">${c.last_message || 'لا توجد رسائل'}</p>
            </div>
        `;
        list.appendChild(div);
    });
}

function filterWhatsAppConversations(term) {
    term = (term || '').trim().toLowerCase();
    if (!term) {
        renderWhatsAppConversationsList(allWhatsAppConversations);
        return;
    }
    const filtered = allWhatsAppConversations.filter(c => 
        (c.name && c.name.toLowerCase().includes(term)) ||
        (c.phone && c.phone.includes(term)) ||
        (c.last_message && c.last_message.toLowerCase().includes(term))
    );
    renderWhatsAppConversationsList(filtered);
}

function promptNewWhatsAppChat() {
    const phone = prompt("أدخل رقم الواتساب (مثال: 0544338827):");
    if (!phone) return;
    const clean = phone.replace(/[^0-9]/g, '');
    if (clean.length < 9) {
        alert("يرجى إدخال رقم هاتف صحيح");
        return;
    }
    const name = prompt("اسم العميل أو جهة الاتصال (اختياري):") || `محادثة (${phone})`;
    selectWhatsAppConversation(phone, name);
    setTimeout(() => {
        document.getElementById('chat-input-text')?.focus();
    }, 100);
}

async function loadWhatsAppConversations() {
    try {
        const res = await fetch('/api/whatsapp/conversations');
        const conversations = await res.json();
        allWhatsAppConversations = conversations;
        
        const searchVal = document.getElementById('wa-search-input')?.value;
        if (searchVal) {
            filterWhatsAppConversations(searchVal);
        } else {
            renderWhatsAppConversationsList(conversations);
        }

        // Auto select first conversation if none selected (desktop only)
        if (!currentActiveChatPhone && conversations.length > 0 && window.innerWidth >= 768) {
            selectWhatsAppConversation(conversations[0].phone, conversations[0].name);
        }
    } catch (err) {
        console.error("Load conversations error:", err);
    }
}

function renderChatMessages(messages) {
    const container = document.getElementById('chat-messages-container');
    if (!container) return;
    container.innerHTML = '';

    if (!messages || messages.length === 0) {
        container.innerHTML = `
            <div class="text-center text-slate-400 text-xs my-8">
                لا توجد رسائل سابقة في هذه المحادثة. اكتب أول رسالة بالأسفل للبدء!
            </div>
        `;
        return;
    }

    messages.forEach(m => {
        const isOutbound = m.direction === 'outbound';
        const msgDiv = document.createElement('div');
        msgDiv.className = `flex ${isOutbound ? 'justify-end' : 'justify-start'}`;
        const timeStr = m.created_at ? (m.created_at.includes(' ') ? m.created_at.split(' ')[1].slice(0, 5) : m.created_at) : '';
        msgDiv.innerHTML = `
            <div class="max-w-[85%] sm:max-w-[75%] md:max-w-[500px] p-3.5 rounded-2xl text-xs leading-relaxed ${isOutbound ? 'bg-[#d9fdd3] text-slate-800 border border-[#bbf0a3] rounded-tl-xs shadow-xs' : 'bg-white border border-slate-200 text-slate-800 rounded-tr-xs shadow-xs'}">
                <p class="whitespace-pre-line leading-relaxed font-sans text-slate-800">${m.content}</p>
                <div class="flex justify-end items-center gap-1 mt-1.5 text-[10px] ${isOutbound ? 'text-emerald-800/80' : 'text-slate-400'} font-mono">
                    <span>${timeStr}</span>
                    ${isOutbound ? `<i data-lucide="check-check" class="w-3.5 h-3.5 text-emerald-600"></i>` : ''}
                </div>
            </div>
        `;
        container.appendChild(msgDiv);
    });

    container.scrollTop = container.scrollHeight;
    initIcons();
}

async function selectWhatsAppConversation(phone, name) {
    currentActiveChatPhone = phone;
    document.getElementById('chat-active-name').textContent = name || phone;
    document.getElementById('chat-active-phone').textContent = phone;
    document.getElementById('chat-active-avatar').textContent = (name || phone).charAt(0).toUpperCase();

    // Direct wa link
    let cleanPhone = phone.replace(/[^0-9]/g, '');
    if (cleanPhone.startsWith('05')) cleanPhone = '966' + cleanPhone.slice(1);
    document.getElementById('chat-direct-wa-link').href = `https://wa.me/${cleanPhone}`;

    // Mobile single-pane switch: hide sidebar, show chat
    if (window.innerWidth < 768) {
        const sidebar = document.getElementById('wa-sidebar-panel');
        const chatPane = document.getElementById('wa-chat-panel');
        if (sidebar && chatPane) {
            sidebar.classList.add('hidden');
            chatPane.classList.remove('hidden');
            chatPane.classList.add('flex');
        }
    }

    // Update active highlight in conversation list
    renderWhatsAppConversationsList(allWhatsAppConversations);

    try {
        const res = await fetch(`/api/whatsapp/conversations/${phone}`);
        const messages = await res.json();
        lastChatMessagesCount = messages.length;
        renderChatMessages(messages);
    } catch (err) {
        console.error("Load chat messages error:", err);
    }
}

function backToWhatsAppConversationsList() {
    currentActiveChatPhone = null;
    const sidebar = document.getElementById('wa-sidebar-panel');
    const chatPane = document.getElementById('wa-chat-panel');
    if (sidebar && chatPane) {
        sidebar.classList.remove('hidden');
        sidebar.classList.add('flex');
        chatPane.classList.add('hidden');
        chatPane.classList.remove('flex');
    }
    renderWhatsAppConversationsList(allWhatsAppConversations);
}

async function pollWhatsAppLive() {
    const waView = document.getElementById('view-whatsapp');
    if (!waView || waView.classList.contains('hidden')) {
        if (waPollingInterval) { clearInterval(waPollingInterval); waPollingInterval = null; }
        return;
    }

    try {
        const res = await fetch('/api/whatsapp/conversations');
        const conversations = await res.json();
        allWhatsAppConversations = conversations;

        // If search input is active, don't overwrite user's filter
        const searchInput = document.getElementById('wa-search-input');
        if (searchInput && searchInput.value.trim()) {
            filterWhatsAppConversations(searchInput.value);
        } else {
            renderWhatsAppConversationsList(conversations);
        }

        // Live refresh active chat messages if phone is selected
        if (currentActiveChatPhone) {
            const mRes = await fetch(`/api/whatsapp/conversations/${currentActiveChatPhone}`);
            const messages = await mRes.json();
            if (messages.length !== lastChatMessagesCount) {
                lastChatMessagesCount = messages.length;
                renderChatMessages(messages);
            }
        }
    } catch (e) {
        // silent background polling catch
    }
}

function insertQuickReply(text) {
    const input = document.getElementById('chat-input-text');
    input.value = text;
    input.focus();
}

async function handleSendChatMessage(event) {
    event.preventDefault();
    const input = document.getElementById('chat-input-text');
    const msg = input.value.trim();
    if (!msg || !currentActiveChatPhone) return;

    try {
        const res = await fetch('/api/whatsapp/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                phone: currentActiveChatPhone,
                message: msg,
                customer_name: document.getElementById('chat-active-name').textContent
            })
        });
        const data = await res.json();
        if (data.success) {
            input.value = '';
            selectWhatsAppConversation(currentActiveChatPhone, document.getElementById('chat-active-name').textContent);
            loadWhatsAppConversations();
        }
    } catch (err) {
        console.error("Send message error:", err);
    }
}

function openWhatsAppChatDirect(phone, name, initialMsg = '') {
    switchTab('whatsapp');
    selectWhatsAppConversation(phone, name);
    if (initialMsg) {
        insertQuickReply(initialMsg);
    }
}

// 5. INVOICES & ACCOUNTING
async function loadInvoices() {
    try {
        let url = `/api/invoices?status=${activeInvoiceFilter}`;
        const res = await fetch(url);
        const invoices = await res.json();

        // Calculate sums
        let totalSum = 0;
        let paidSum = 0;
        let unpaidSum = 0;
        invoices.forEach(inv => {
            totalSum += inv.total_amount;
            paidSum += inv.paid_amount;
            unpaidSum += inv.remaining_amount;
        });

        document.getElementById('inv-total-sum').textContent = `${totalSum.toFixed(2)} ر.س`;
        document.getElementById('inv-paid-sum').textContent = `${paidSum.toFixed(2)} ر.س`;
        document.getElementById('inv-unpaid-sum').textContent = `${unpaidSum.toFixed(2)} ر.س`;

        const tbody = document.getElementById('invoices-table-tbody');
        tbody.innerHTML = '';

        if (invoices.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" class="text-center py-8 text-slate-400 text-xs">لا توجد فواتير مطابقة</td></tr>`;
            return;
        }

        invoices.forEach(inv => {
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-50 transition-colors text-xs border-b border-slate-100';

            const statusBadge = inv.status === 'paid'
                ? `<span class="badge-status bg-emerald-100 text-emerald-800">مسددة بالكامل ✅</span>`
                : inv.status === 'partial'
                ? `<span class="badge-status bg-blue-100 text-blue-800">مسددة جزئياً ⏳</span>`
                : `<span class="badge-status bg-amber-100 text-amber-800">غير مسددة ⚠️</span>`;

            const isDaftraInv = (inv.notes && inv.notes.includes('دفترة')) || inv.invoice_number.startsWith('DFT-');

            tr.innerHTML = `
                <td class="py-3 px-4 font-bold font-mono text-slate-900">
                    <button onclick="openInvoicePrintModal(${inv.id})" class="font-bold text-olive-900 hover:text-terracotta-600 hover:underline flex items-center gap-1 cursor-pointer text-start" title="عرض وتفاصيل الفاتورة كاملة">
                        <span>${inv.invoice_number}</span>
                        <i data-lucide="file-text" class="w-3 h-3 text-olive-500"></i>
                    </button>
                    ${isDaftraInv ? `<span class="inline-block px-1.5 py-0.2 text-[9px] bg-sky-100 text-sky-800 rounded font-bold border border-sky-200 mt-0.5">دفترة 📁</span>` : ''}
                </td>
                <td class="py-3 px-4 text-slate-700 font-semibold">${inv.order_number || '-'}</td>
                <td class="py-3 px-4">
                    <button onclick="openInvoicePrintModal(${inv.id})" class="text-start hover:underline block cursor-pointer">
                        <strong class="text-slate-800 block">${inv.customer_name}</strong>
                    </button>
                    <span class="text-slate-500 font-mono text-[11px]">${inv.customer_phone || ''}</span>
                </td>
                <td class="py-3 px-4 text-slate-600">${inv.issue_date}</td>
                <td class="py-3 px-4 font-black text-slate-900">${inv.total_amount.toFixed(2)} ر.س</td>
                <td class="py-3 px-4 font-bold text-emerald-700">${inv.paid_amount.toFixed(2)} ر.س</td>
                <td class="py-3 px-4 font-black text-amber-700">${inv.remaining_amount.toFixed(2)} ر.س</td>
                <td class="py-3 px-4">${statusBadge}</td>
                <td class="py-3 px-4 text-center">
                    <div class="flex items-center justify-center gap-1.5">
                        ${inv.remaining_amount > 0 ? `
                            <button onclick="openRecordPaymentModal(${inv.id}, '${inv.invoice_number}', '${inv.customer_name}', ${inv.remaining_amount})" class="text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded-lg shadow-sm">
                                قبض دفعة +
                            </button>
                        ` : ''}
                        <button onclick="openInvoicePrintModal(${inv.id})" class="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer" title="طباعة الفاتورة">
                            <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                        </button>
                        <button onclick="handleDeleteInvoice(${inv.id}, '${inv.invoice_number}')" class="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 transition-colors cursor-pointer" title="حذف الفاتورة">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        initIcons();
    } catch (err) {
        console.error("Load invoices error:", err);
    }
}

function setInvoiceFilter(status) {
    activeInvoiceFilter = status;
    document.querySelectorAll('.inv-filter-btn').forEach(btn => {
        if (btn.getAttribute('data-status') === status) {
            btn.className = 'inv-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 text-white';
        } else {
            btn.className = 'inv-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200';
        }
    });
    loadInvoices();
}

function openRecordPaymentModal(invoiceId, invNum, custName, remaining) {
    document.getElementById('pay-invoice-id').value = invoiceId;
    document.getElementById('pay-inv-number').textContent = invNum;
    document.getElementById('pay-cust-name').textContent = custName;
    document.getElementById('pay-remaining-amount').textContent = `${remaining.toFixed(2)} ر.س`;
    document.getElementById('pay-amount-input').value = remaining.toFixed(2);
    document.getElementById('pay-amount-input').max = remaining;

    openModal('modal-record-payment');
}

async function handleRecordPaymentSubmit(event) {
    event.preventDefault();
    const invoiceId = parseInt(document.getElementById('pay-invoice-id').value);
    const amount = parseFloat(document.getElementById('pay-amount-input').value);
    const method = document.getElementById('pay-method-select').value;
    const ref = document.getElementById('pay-ref-input').value;

    try {
        const res = await fetch('/api/invoices/pay', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                invoice_id: invoiceId,
                amount: amount,
                payment_method: method,
                reference_number: ref
            })
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-record-payment');
            loadInvoices();
            loadDashboardData();
            alert(`تم تسجيل سند القبض رقم: ${data.payment_number}\nالمبلغ المتبقي: ${data.new_remaining} ر.س\nتم إرسال إشعار السند للعميل على الواتس اب 🌸`);
        }
    } catch (err) {
        console.error("Payment error:", err);
    }
}

let currentModalInvoiceId = null;
let currentModalInvoiceNumber = '';

async function handleDeleteInvoice(invoiceId, invoiceNumber) {
    if (!invoiceId) return;
    const invLabel = invoiceNumber || `#${invoiceId}`;
    const confirmed = confirm(`هل أنت متأكد من حذف الفاتورة (${invLabel}) نهائياً؟\nسيتم حذف الفاتورة وسندات السداد المرتبطة بها.`);
    if (!confirmed) return;

    try {
        const res = await fetch(`/api/invoices/${invoiceId}`, { method: 'DELETE' });
        const data = await res.json();
        if (res.ok && data.success) {
            showToast(data.message || 'تم حذف الفاتورة بنجاح', 'success');
            closeModal('modal-invoice-detail');
            loadInvoices();
            if (typeof loadDashboardData === 'function') loadDashboardData();
        } else {
            showToast(data.detail || data.message || 'تعذر حذف الفاتورة', 'error');
        }
    } catch (e) {
        console.error('Delete invoice error:', e);
        showToast('حدث خطأ أثناء حذف الفاتورة', 'error');
    }
}

function handleDeleteCurrentInvoice() {
    if (currentModalInvoiceId) {
        handleDeleteInvoice(currentModalInvoiceId, currentModalInvoiceNumber);
    }
}

async function openInvoicePrintModal(invoiceId) {
    try {
        currentModalInvoiceId = invoiceId;
        const res = await fetch(`/api/invoices/${invoiceId}`);
        const inv = await res.json();
        currentModalInvoiceNumber = inv.invoice_number || '';

        // 1. Header Information
        let invNum = inv.invoice_number || '01517';
        if (invNum.startsWith('INV-')) {
            invNum = invNum.replace('INV-', '');
        }
        const numEl = document.getElementById('print-inv-num');
        if (numEl) numEl.textContent = invNum;

        const dateEl = document.getElementById('print-inv-date');
        if (dateEl) {
            let d = inv.issue_date || (inv.created_at ? inv.created_at.split('T')[0] : '2026-10-11');
            if (d && d.includes('-')) {
                const parts = d.split('-');
                if (parts.length === 3) d = `${parts[2]}/${parts[1]}/${parts[0]}`;
            }
            dateEl.textContent = d;
        }

        const headTotalEl = document.getElementById('print-header-total');
        if (headTotalEl) headTotalEl.textContent = (inv.total_amount || 0).toFixed(2);

        // 2. Customer & Recipient Details (للمدير والمنسق)
        const custNameEl = document.getElementById('print-cust-name');
        if (custNameEl) custNameEl.textContent = inv.customer_name || '-';

        const custPhoneEl = document.getElementById('print-cust-phone');
        if (custPhoneEl) custPhoneEl.textContent = inv.customer_phone || '-';

        const recNameEl = document.getElementById('print-rec-name');
        if (recNameEl) recNameEl.textContent = inv.recipient_name || inv.customer_name || '-';

        const recPhoneEl = document.getElementById('print-rec-phone');
        if (recPhoneEl) recPhoneEl.textContent = inv.recipient_phone || inv.customer_phone || '-';

        const recAddrEl = document.getElementById('print-rec-address');
        if (recAddrEl) recAddrEl.textContent = inv.recipient_address || 'استلام بالمعرض';

        // 3. Card Message Box
        const cardBox = document.getElementById('print-card-box');
        const cardText = document.getElementById('print-card-text');
        if (inv.card_message && cardBox && cardText) {
            cardBox.classList.remove('hidden');
            cardText.textContent = `« ${inv.card_message} »`;
        } else if (cardBox) {
            cardBox.classList.add('hidden');
        }

        // 4. Items Table (Net Unit Price & Subtotals matching the official PDF)
        const tbody = document.getElementById('print-items-tbody');
        tbody.innerHTML = '';
        let calculatedNetSubtotal = 0;

        if (inv.items && inv.items.length > 0) {
            inv.items.forEach((it, idx) => {
                const netUnit = it.unit_price / 1.15;
                const netItemTotal = netUnit * it.quantity;
                calculatedNetSubtotal += netItemTotal;

                const tr = document.createElement('tr');
                tr.className = 'border-b border-slate-200';
                tr.innerHTML = `
                    <td class="py-3.5 px-4 font-bold text-slate-900 text-left text-xs sm:text-sm">${it.product_name}</td>
                    <td class="py-3.5 px-4 text-center font-mono font-medium text-slate-800 text-xs sm:text-sm">${netUnit.toFixed(2)}</td>
                    <td class="py-3.5 px-4 text-center font-bold text-slate-800 text-xs sm:text-sm">${it.quantity}</td>
                    <td class="py-3.5 px-4 text-right font-black font-mono text-slate-900 text-xs sm:text-sm">${netItemTotal.toFixed(2)}</td>
                `;
                tbody.appendChild(tr);
            });
        }

        // If order has delivery fee, render delivery fee as an item line
        if (inv.delivery_fee && inv.delivery_fee > 0) {
            const netDelivery = inv.delivery_fee / 1.15;
            calculatedNetSubtotal += netDelivery;
            const tr = document.createElement('tr');
            tr.className = 'border-b border-slate-200';
            tr.innerHTML = `
                <td class="py-3.5 px-4 font-bold text-slate-900 text-left text-xs sm:text-sm">
                    <div>- خدمة توصيل ونقل مبرد للورد</div>
                    <div class="text-[11px] text-slate-500 font-normal">Delivery Service</div>
                </td>
                <td class="py-3.5 px-4 text-center font-mono font-medium text-slate-800 text-xs sm:text-sm">${netDelivery.toFixed(2)}</td>
                <td class="py-3.5 px-4 text-center font-bold text-slate-800 text-xs sm:text-sm">1</td>
                <td class="py-3.5 px-4 text-right font-black font-mono text-slate-900 text-xs sm:text-sm">${netDelivery.toFixed(2)}</td>
            `;
            tbody.appendChild(tr);
        }

        // 5. Calculations for Summary Box
        const discountAmount = inv.discount || 0.0;
        const netBaseTotal = inv.subtotal ? inv.subtotal : calculatedNetSubtotal;
        const vatAmount = inv.tax_amount ? inv.tax_amount : (netBaseTotal * 0.15);
        const grandTotal = inv.total_amount || (netBaseTotal + vatAmount - discountAmount);
        const paidAmount = inv.paid_amount || (inv.status === 'paid' ? grandTotal : 0.0);
        const remainingAmount = Math.max(0, grandTotal - paidAmount);

        document.getElementById('print-subtotal').textContent = netBaseTotal.toFixed(2);
        document.getElementById('print-discount').textContent = discountAmount > 0 ? `${discountAmount.toFixed(2)}-` : `0.00-`;
        document.getElementById('print-tax').textContent = vatAmount.toFixed(2);
        document.getElementById('print-grand-total').textContent = grandTotal.toFixed(2);
        document.getElementById('print-paid-amt').textContent = `${paidAmount.toFixed(2)}-`;

        const remRow = document.getElementById('print-remaining-row');
        if (remRow) {
            if (remainingAmount <= 0) {
                remRow.classList.add('hidden');
            } else {
                remRow.classList.remove('hidden');
                document.getElementById('print-remaining-amt').textContent = remainingAmount.toFixed(2);
            }
        }

        // 6. QR Code
        const qrEl = document.getElementById('print-zatca-qr');
        if (qrEl) qrEl.src = inv.qr_image || '';

        openModal('modal-invoice-detail');
    } catch (err) {
        console.error("Print invoice error:", err);
    }
}

async function openInvoicePrintModalByOrder(orderId) {
    try {
        const res = await fetch(`/api/orders/${orderId}`);
        const ord = await res.json();
        if (ord.invoice_id) {
            openInvoicePrintModal(ord.invoice_id);
        } else {
            alert("لا توجد فاتورة مرتبطة بهذا الطلب");
        }
    } catch (err) {
        console.error(err);
    }
}

// 6. DRIVERS LOGISTICS
function updateDriversNavBadge() {
    const badge = document.getElementById('badge-nav-drivers');
    if (badge) {
        const count = Array.isArray(allDrivers) ? allDrivers.length : 0;
        badge.textContent = count;
    }
}

let lastDriversFetchTime = 0;
async function loadDrivers(force = false) {
    const now = Date.now();
    if (!force && allDrivers && allDrivers.length > 0 && (now - lastDriversFetchTime < 30000)) {
        updateDriversNavBadge();
        return;
    }
    try {
        const res = await fetch('/api/drivers');
        allDrivers = await res.json();
        lastDriversFetchTime = now;
        updateDriversNavBadge();
    } catch (err) {
        console.error("Load drivers list error:", err);
    }
}

async function loadDriversView() {
    await loadDrivers();
    const grid = document.getElementById('drivers-cards-grid');
    grid.innerHTML = '';

    const canManageDrivers = isManagerRole();
    const addDriverBtn = document.getElementById('btn-add-driver');
    if (addDriverBtn) {
        if (canManageDrivers) {
            addDriverBtn.classList.remove('hidden');
        } else {
            addDriverBtn.classList.add('hidden');
        }
    }

    if (!allDrivers || allDrivers.length === 0) {
        grid.innerHTML = `
            <div class="col-span-full py-16 text-center bg-white rounded-2xl border border-slate-200/80 shadow-sm">
                <div class="w-16 h-16 mx-auto mb-3 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                    <i data-lucide="truck" class="w-8 h-8"></i>
                </div>
                <h4 class="font-bold text-slate-700 text-base">لا يوجد مناديب مسجلين حالياً</h4>
                <p class="text-xs text-slate-400 mt-1 max-w-sm mx-auto">تم إزالة كافة المناديب، أو لم يتم تسجيل أي مندوب بعد. يمكنك الضغط على "إضافة مندوب جديد" لإضافة مناديب وتعيين عمولاتهم.</p>
            </div>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }

    allDrivers.forEach(d => {
        const card = document.createElement('div');
        card.className = 'bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-4';

        const statusLabel = d.status === 'available'
            ? `<span class="badge-status bg-emerald-100 text-emerald-800">متاح للتوصيل ✅</span>`
            : d.status === 'on_delivery'
            ? `<span class="badge-status bg-indigo-100 text-indigo-800">في مشوار توصيل 🚗</span>`
            : `<span class="badge-status bg-slate-100 text-slate-700">خارج الدوام</span>`;

        card.innerHTML = `
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                        <i data-lucide="truck" class="w-5 h-5"></i>
                    </div>
                    <div>
                        <h4 class="font-bold text-slate-800 text-sm">${d.name}</h4>
                        <span class="text-xs text-slate-400 font-mono">${d.phone}</span>
                    </div>
                </div>
                ${statusLabel}
            </div>

            <p class="text-xs text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <i data-lucide="shield-check" class="w-3.5 h-3.5 inline text-brand-600 ml-1"></i>
                ${d.vehicle}
            </p>

            <div class="grid grid-cols-2 gap-2 text-center text-xs">
                <div class="p-2.5 bg-slate-50 rounded-xl">
                    <span class="text-slate-400 block text-[11px]">طلبات حالية</span>
                    <strong class="text-base text-slate-800 font-black">${d.current_active_orders || 0}</strong>
                </div>
                <div class="p-2.5 bg-emerald-50 rounded-xl">
                    <span class="text-emerald-700 block text-[11px]">تم توصيلها</span>
                    <strong class="text-base text-emerald-800 font-black">${d.total_delivered}</strong>
                </div>
            </div>

            <div class="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span class="text-xs text-slate-500 font-medium">العمولة: <strong>${d.commission_per_order} ر.س / طلب</strong></span>
                <div class="flex items-center gap-1.5">
                    <button onclick="openWhatsAppChatDirect('${d.phone}', '${d.name}', 'مرحباً ${d.name} 🌸 جاهز لتوصيل طلبات نبت اليوم؟')" class="text-xs bg-emerald-50 text-emerald-700 hover:bg-emerald-100 px-3 py-1.5 rounded-xl font-bold flex items-center gap-1 border border-emerald-200 cursor-pointer">
                        <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                        محادثة
                    </button>
                    ${canManageDrivers ? `
                    <button onclick="confirmDeleteDriver(${d.id}, '${d.name.replace(/'/g, "\\'")}', ${d.current_active_orders || 0})" title="حذف المندوب من النظام" class="text-xs bg-rose-50 text-rose-700 hover:bg-rose-100 px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 border border-rose-200 cursor-pointer transition-all">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        حذف
                    </button>
                    ` : ''}
                </div>
            </div>
        `;
        grid.appendChild(card);
    });

    initIcons();
}

function openNewDriverModal() {
    if (!isManagerRole()) {
        alert("عذراً! صلاحية إضافة المناديب محصورة على المديرين فقط (نادر، فيصل، ياسر).");
        return;
    }
    openModal('modal-new-driver');
}

async function handleCreateDriver(event) {
    event.preventDefault();
    if (!isManagerRole()) {
        alert("عذراً! صلاحية إضافة المناديب محصورة على المديرين فقط (نادر، فيصل، ياسر).");
        return;
    }
    const payload = {
        name: document.getElementById('driver-name-input').value.trim(),
        phone: document.getElementById('driver-phone-input').value.trim(),
        vehicle: document.getElementById('driver-vehicle-input').value.trim(),
        commission_per_order: parseFloat(document.getElementById('driver-commission-input').value || 25)
    };

    try {
        const res = await fetch('/api/drivers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-new-driver');
            document.getElementById('driver-name-input').value = '';
            document.getElementById('driver-phone-input').value = '';
            document.getElementById('driver-vehicle-input').value = 'سيارة مكيفة ومجهزة لنقل الورد';
            document.getElementById('driver-commission-input').value = '25';
            await loadDriversView();
            await loadDrivers();
            alert(data.message || "تمت إضافة المندوب بنجاح ✅");
        } else {
            alert(data.detail || "حدث خطأ أثناء حفظ بيانات المندوب");
        }
    } catch (err) {
        console.error(err);
        alert("تعذر الاتصال بالخادم لحفظ بيانات المندوب");
    }
}

async function confirmDeleteDriver(driverId, driverName, activeOrders) {
    if (!isManagerRole()) {
        alert("عذراً! صلاحية حذف المناديب محصورة على المديرين فقط (نادر، فيصل، ياسر).");
        return;
    }

    if (activeOrders > 0) {
        alert(`تنبيه: لا يمكن حذف المندوب (${driverName}) حالياً لأن لديه (${activeOrders}) طلبات جارية قيد التوصيل!\nيرجى إعادة إسناد الطلبات لمندوب آخر أو إنهاؤها أولاً.`);
        return;
    }

    if (!confirm(`هل أنت متأكد من حذف المندوب "${driverName}" نهائياً من السيستم؟`)) {
        return;
    }

    try {
        const res = await fetch(`/api/drivers/${driverId}`, {
            method: 'DELETE'
        });
        const data = await res.json();
        if (res.ok && data.success) {
            alert(data.message || `تم حذف المندوب ${driverName} بنجاح`);
            await loadDriversView();
            await loadDrivers();
        } else {
            alert(data.detail || "تعذر حذف المندوب");
        }
    } catch (err) {
        console.error("Delete driver error:", err);
        alert("حدث خطأ أثناء محاولة حذف المندوب");
    }
}

async function openAssignDriverModal(orderId) {
    try {
        const orderRes = await fetch(`/api/orders/${orderId}`);
        const order = await orderRes.json();
        
        await loadDrivers();

        const titleEl = document.getElementById('assign-driver-order-title');
        const briefEl = document.getElementById('assign-driver-order-brief');
        const listEl = document.getElementById('assign-driver-list');

        if (titleEl) {
            titleEl.textContent = `إسناد الطلب #${order.order_number || orderId} لمندوب التوصيل`;
        }

        if (briefEl) {
            briefEl.innerHTML = `
                <div class="flex items-center justify-between pb-1 border-b border-slate-200/60">
                    <span class="font-bold text-slate-800">طلب: #${order.order_number}</span>
                    <span class="text-emerald-700 font-bold">${order.total_amount} ر.س</span>
                </div>
                <div class="text-slate-600 space-y-0.5 pt-1">
                    <div>👤 <strong>العميل:</strong> ${order.customer_name} (${order.customer_phone})</div>
                    <div>📍 <strong>المستلم:</strong> ${order.recipient_name || 'العميل نفسه'} - ${order.recipient_address || 'عنوان غير محدد'}</div>
                    <div>🕒 <strong>الموعد:</strong> ${order.delivery_date} ${order.delivery_time_slot || ''}</div>
                </div>
            `;
        }

        if (listEl) {
            listEl.innerHTML = '';
            if (!allDrivers || allDrivers.length === 0) {
                listEl.innerHTML = `
                    <div class="text-center py-6 bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
                        <p class="text-xs text-slate-400">لا يوجد مناديب توصيل مسجلين في النظام حالياً 🚗</p>
                        <button onclick="closeModal('modal-assign-driver'); openNewDriverModal();" class="text-xs bg-brand-600 hover:bg-brand-700 text-white font-bold px-4 py-2 rounded-xl shadow-sm transition-all cursor-pointer">
                            + إضافة مندوب جديد الآن
                        </button>
                    </div>
                `;
            } else {
                allDrivers.forEach(d => {
                    const statusBadge = d.status === 'available'
                        ? `<span class="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">متاح للتوصيل ✅</span>`
                        : `<span class="text-[10px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full font-bold">في مشوار توصيل 🚗</span>`;

                    const item = document.createElement('div');
                    item.className = 'flex items-center justify-between p-3 bg-white hover:bg-indigo-50/40 rounded-2xl border border-slate-200 transition-all shadow-sm';
                    item.innerHTML = `
                        <div class="flex items-center gap-3">
                            <div class="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                                <i data-lucide="truck" class="w-4 h-4"></i>
                            </div>
                            <div>
                                <div class="flex items-center gap-2">
                                    <h5 class="font-bold text-slate-800 text-xs">${d.name}</h5>
                                    ${statusBadge}
                                </div>
                                <span class="text-[11px] text-slate-400 font-mono block">${d.phone}</span>
                                <span class="text-[10px] text-slate-500 block">${d.vehicle || 'سيارة مجهزة لنقل الورد'}</span>
                            </div>
                        </div>
                        <button onclick="executeAssignDriver(${orderId}, ${d.id}, '${d.name.replace(/'/g, "\\'")}')" class="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3 py-1.5 rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1">
                            <span>إسناد الطلب</span>
                            <i data-lucide="check" class="w-3.5 h-3.5"></i>
                        </button>
                    `;
                    listEl.appendChild(item);
                });
            }
        }

        initIcons();
        openModal('modal-assign-driver');
    } catch (err) {
        console.error("openAssignDriverModal error:", err);
        alert("تعذر تحميل بيانات الطلب أو المناديب");
    }
}

async function executeAssignDriver(orderId, driverId, driverName) {
    try {
        const res = await fetch(`/api/orders/${orderId}/assign-driver`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ driver_id: driverId })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            closeModal('modal-assign-driver');
            await loadOrders();
            await loadDashboardData();
            alert(`✓ تم إسناد الطلب للمندوب (${driverName}) بنجاح!\nوتم إرسال تفاصيل الطلب ولوكيشن التوصيل له عبر الواتساب 🚗🌸`);
        } else {
            alert(data.detail || "تعذر إسناد الطلب للمندوب");
        }
    } catch (err) {
        console.error("executeAssignDriver error:", err);
        alert("حدث خطأ في الاتصال بالخادم أثناء إسناد المندوب");
    }
}

function promptAssignDriver(orderId) {
    openAssignDriverModal(orderId);
}

async function promptAssignFlorist(orderId) {
    try {
        const ordRes = await fetch(`/api/orders/${orderId}`);
        const ord = await ordRes.json();
        const delivDate = ord.delivery_date || '';

        const res = await fetch(`/api/employees/available-florists${delivDate ? '?delivery_date=' + encodeURIComponent(delivDate) : ''}`);
        const availableFlorists = await res.json();
        
        if (availableFlorists.length === 0) {
            alert("⚠️ تنبيه: لا يوجد منسقين مسجلين في النظام!");
            return;
        }

        const eligibleFlorists = availableFlorists.filter(f => f.is_available_on_date);
        if (eligibleFlorists.length === 0) {
            alert(`⚠️ تنبيه: لا يوجد منسقين متاحين للعمل بتاريخ التسليم (${delivDate})! جميع المنسقين في إجازة أو راحة أسبوعية.`);
            return;
        }

        let promptMsg = `🌸 اختر المنسق المتاح لتجهيز هذا الطلب (تاريخ التسليم: ${delivDate}):\n`;
        eligibleFlorists.forEach((f, idx) => {
            promptMsg += `${idx + 1}. ${f.name} (طلباته الحالية: ${f.current_workload} - راحته الأسبوعية: يوم ${f.weekly_off_day || 'الثلاثاء'})\n`;
        });
        const choice = prompt(promptMsg);
        if (!choice) return;

        const selectedIndex = parseInt(choice) - 1;
        if (selectedIndex >= 0 && selectedIndex < eligibleFlorists.length) {
            const florist = eligibleFlorists[selectedIndex];
            const assignRes = await fetch(`/api/orders/${orderId}/assign-florist`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ florist_id: florist.id })
            });
            const data = await assignRes.json();
            if (data.success) {
                loadOrders();
                if (data.florist_deferred) {
                    alert(`✓ تم إسناد الطلب للمنسق (${florist.name})\n🕐 لأن الوقت حالياً خارج أوقات الدوام (1 ظهراً - 11 مساءً)، سيصل الطلب وإشعار الواتساب للمنسق تلقائياً ${data.florist_notify_label || 'بداية الدوام (1:00 ظهراً)'} 🌸`);
                } else {
                    alert(`✓ تم إسناد تجهيز الطلب للمنسق: ${florist.name}`);
                }
            } else {
                alert(data.detail || "حدث خطأ");
            }
        }
    } catch (err) {
        console.error(err);
    }
}

// 7. CUSTOMERS CRM
async function loadCustomers() {
    try {
        const res = await fetch('/api/customers');
        const customers = await res.json();
        const tbody = document.getElementById('customers-table-tbody');
        tbody.innerHTML = '';

        customers.forEach(c => {
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-50 transition-colors text-xs border-b border-slate-100';

            let occasionsBadges = '-';
            if (c.special_occasions && c.special_occasions.length > 0) {
                occasionsBadges = c.special_occasions.map(occ => `<span class="inline-block bg-purple-100 text-purple-800 text-[10px] font-bold px-2 py-0.5 rounded-full ml-1 mb-1">${occ.type} (${occ.date})</span>`).join(' ');
            }

            tr.innerHTML = `
                <td class="py-3 px-4">
                    <strong class="text-slate-800 text-sm block">${c.name}</strong>
                    ${c.notes ? `<p class="text-[11px] text-brand-700">${c.notes}</p>` : ''}
                </td>
                <td class="py-3 px-4 font-mono font-medium text-slate-600">${c.phone}</td>
                <td class="py-3 px-4 text-slate-500 max-w-[200px] truncate">${c.address || '-'}</td>
                <td class="py-3 px-4 font-bold text-slate-800">${c.orders_count || 0} طلبات</td>
                <td class="py-3 px-4 font-black text-brand-700">${c.total_spent.toFixed(2)} ر.س</td>
                <td class="py-3 px-4">${occasionsBadges}</td>
                <td class="py-3 px-4 text-center">
                    <div class="flex items-center justify-center gap-1.5">
                        <button onclick="openWhatsAppChatDirect('${c.phone}', '${c.name}', 'أهلاً بك عميلنا العزيز ${c.name} في نبت للورد 🌸')" class="text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1" title="مراسلة واتساب">
                            <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                            واتساب
                        </button>
                        <button onclick="deleteCustomer(${c.id}, '${(c.name || '').replace(/'/g, "\\'")}')" class="text-xs bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 transition-colors" title="حذف العميل">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                            حذف
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        initIcons();
    } catch (err) {
        console.error("Load customers error:", err);
    }
}

async function deleteCustomer(id, name) {
    if (!confirm(`هل أنت متأكد من حذف العميل (${name})؟`)) {
        return;
    }
    try {
        const res = await fetch(`/api/customers/${id}`, { method: 'DELETE' });
        const data = await res.json();
        if (res.ok && data.success) {
            alert(`تم حذف العميل (${name}) بنجاح`);
            loadCustomers();
        } else {
            alert(data.detail || 'حدث خطأ أثناء حذف العميل');
        }
    } catch (err) {
        console.error(err);
        alert('فشل الاتصال بالسيرفر لحذف العميل');
    }
}

function openNewCustomerModal() {
    const nameInput = document.getElementById('cust-name-input');
    if (nameInput) nameInput.value = '';
    const phoneInput = document.getElementById('cust-phone-input');
    if (phoneInput) phoneInput.value = '';
    const addrInput = document.getElementById('cust-address-input');
    if (addrInput) addrInput.value = '';
    const emailInput = document.getElementById('cust-email-input');
    if (emailInput) emailInput.value = '';
    const notesInput = document.getElementById('cust-notes-input');
    if (notesInput) notesInput.value = '';
    openModal('modal-new-customer');
}

async function handleCreateCustomer(event) {
    if (event) event.preventDefault();
    const name = document.getElementById('cust-name-input')?.value.trim();
    const phone = document.getElementById('cust-phone-input')?.value.trim();
    const address = document.getElementById('cust-address-input')?.value.trim();
    const email = document.getElementById('cust-email-input')?.value.trim();
    const notes = document.getElementById('cust-notes-input')?.value.trim();

    if (!name || !phone) {
        alert("يرجى إدخال اسم العميل ورقم الجوال");
        return;
    }

    const btn = document.getElementById('cust-submit-btn');
    if (btn) btn.disabled = true;

    try {
        const res = await fetch('/api/customers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, phone, address, email, notes })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            closeModal('modal-new-customer');
            alert(`تمت إضافة العميل (${name}) بنجاح`);
            loadCustomers();
        } else {
            alert(data.detail || 'حدث خطأ أثناء إضافة العميل');
        }
    } catch (err) {
        console.error(err);
        alert('فشل الاتصال بالسيرفر لإضافة العميل');
    } finally {
        if (btn) btn.disabled = false;
    }
}

// 8. EXPENSES & P&L
async function loadExpenses() {
    try {
        const res = await fetch('/api/expenses');
        const data = await res.json();
        const tbody = document.getElementById('expenses-table-tbody');
        tbody.innerHTML = '';

        data.expenses.forEach(ex => {
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-50 transition-colors text-xs border-b border-slate-100';
            tr.innerHTML = `
                <td class="py-3 px-4 font-bold text-slate-800">${ex.title}</td>
                <td class="py-3 px-4">
                    <span class="bg-rose-50 text-rose-700 font-semibold px-2 py-0.5 rounded-md border border-rose-100">${ex.category}</span>
                </td>
                <td class="py-3 px-4 font-black text-rose-700 text-sm">${ex.amount.toFixed(2)} ر.س</td>
                <td class="py-3 px-4 text-slate-500">${ex.expense_date}</td>
                <td class="py-3 px-4 text-slate-700">${ex.vendor_name || '-'}</td>
                <td class="py-3 px-4 text-slate-600">${ex.payment_method}</td>
            `;
            tbody.appendChild(tr);
        });

        // Category breakdown
        const list = document.getElementById('expenses-breakdown-list');
        list.innerHTML = '';
        data.category_summary.forEach(cat => {
            const div = document.createElement('div');
            div.className = 'flex items-center justify-between text-xs py-1.5 border-b border-slate-100';
            div.innerHTML = `
                <span class="text-slate-700 font-medium">${cat.category}</span>
                <strong class="text-rose-700 font-bold">${cat.total.toFixed(2)} ر.س</strong>
            `;
            list.appendChild(div);
        });

        initIcons();
    } catch (err) {
        console.error("Load expenses error:", err);
    }
}

function openNewExpenseModal() {
    openModal('modal-new-expense');
}

async function handleCreateExpense(event) {
    event.preventDefault();
    const payload = {
        title: document.getElementById('exp-title-input').value,
        category: document.getElementById('exp-category-select').value,
        amount: parseFloat(document.getElementById('exp-amount-input').value),
        vendor_name: document.getElementById('exp-vendor-input').value || null
    };

    try {
        const res = await fetch('/api/expenses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-new-expense');
            loadExpenses();
            loadDashboardData();
            alert("تم تسجيل المصروف بنجاح وتحديث حسابات الأرباح");
        }
    } catch (err) {
        console.error(err);
    }
}

// 9. PRODUCTS CATALOG
let lastProductsFetchTime = 0;
async function loadProducts(force = false) {
    const now = Date.now();
    const grid = document.getElementById('products-grid');
    if (!force && allProducts && allProducts.length > 0 && (now - lastProductsFetchTime < 60000) && grid && grid.children.length > 0) {
        return;
    }
    try {
        const res = await fetch('/api/products');
        allProducts = await res.json();
        lastProductsFetchTime = now;

        if (!grid) return;
        grid.innerHTML = '';

        allProducts.forEach(p => {
            const card = document.createElement('div');
            card.className = 'bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col group';
            card.innerHTML = `
                <div class="h-44 bg-slate-100 overflow-hidden relative">
                    <img src="${p.image_url}" alt="${p.name}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
                    <span class="absolute top-2.5 right-2.5 bg-slate-900/80 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                        ${p.category}
                    </span>
                </div>
                <div class="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                        <h4 class="font-bold text-slate-800 text-sm line-clamp-1">${p.name}</h4>
                        <p class="text-xs text-slate-500 mt-1 line-clamp-2">${p.description || ''}</p>
                    </div>

                    <div class="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                        <div>
                            <span class="text-[10px] text-slate-400 block">سعر البيع</span>
                            <span class="font-black text-brand-700 text-base">${p.price} ر.س</span>
                        </div>
                        <div class="text-left">
                            <span class="text-[10px] text-slate-400 block">المخزون المتوفر</span>
                            <span class="font-bold text-slate-700">${p.stock} قطعة</span>
                        </div>
                    </div>
                </div>
            `;
            grid.appendChild(card);
        });

        initIcons();
    } catch (err) {
        console.error("Load products error:", err);
    }
}

// GENERAL MODAL HELPERS
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        initIcons();
    }
}
window.openModal = openModal;

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('hidden');
        modal.style.removeProperty('display');
    }
}
window.closeModal = closeModal;

// 10. DAFTRA (دفترة) & ACCOUNTING READ-ONLY SYNC LOGIC
async function openAccountingSyncModal() {
    openModal('modal-accounting-sync');
    
    // Set absolute webhook url
    const whInput = document.getElementById('daftra-webhook-url-input');
    if (whInput) {
        whInput.value = `${window.location.origin}/api/sync/daftra/webhook`;
    }

    try {
        const res = await fetch('/api/sync/daftra/status');
        const data = await res.json();
        if (data) {
            const subInput = document.getElementById('daftra-subdomain-input');
            const keyInput = document.getElementById('daftra-apikey-input');
            const lastSync = document.getElementById('daftra-last-sync-time');
            const totalInv = document.getElementById('daftra-total-invoices');
            const badge = document.getElementById('daftra-sync-status-badge');

            if (subInput && data.subdomain) subInput.value = data.subdomain;
            if (keyInput) {
                if (data.has_api_key) {
                    keyInput.placeholder = `محفوظ: ${data.api_key_masked} (اتركه فارغاً للإبقاء عليه)`;
                } else {
                    keyInput.placeholder = 'ألصق مفتاح الـ API هنا';
                }
            }
            if (lastSync) lastSync.textContent = data.last_sync || 'لم يتم السحب بعد';
            if (totalInv) totalInv.textContent = data.total_imported || 0;
            if (badge) {
                if (data.has_api_key && data.subdomain) {
                    badge.className = 'text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full';
                    badge.textContent = 'متصل بالقراءة فقط 🛡️';
                } else {
                    badge.className = 'text-[10px] bg-slate-200 text-slate-700 font-bold px-2 py-0.5 rounded-full';
                    badge.textContent = 'جاهز للربط';
                }
            }
        }
    } catch (e) {
        console.error("Failed to load Daftra status:", e);
    }
}

async function handleSaveDaftraSettings(event) {
    if (event) event.preventDefault();
    const subdomain = document.getElementById('daftra-subdomain-input')?.value.trim();
    const apiKey = document.getElementById('daftra-apikey-input')?.value.trim();
    const saveMsg = document.getElementById('daftra-save-msg');

    if (!subdomain) {
        alert("يرجى إدخال اسم نطاق حسابك في دفترة أولاً (Subdomain)");
        return;
    }

    try {
        const res = await fetch('/api/sync/daftra/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                subdomain: subdomain,
                api_key: apiKey || null
            })
        });
        const data = await res.json();
        if (data.success) {
            if (saveMsg) {
                saveMsg.classList.remove('hidden');
                setTimeout(() => saveMsg.classList.add('hidden'), 3000);
            }
            alert("✓ " + data.message);
            openAccountingSyncModal();
        } else {
            alert(data.detail || "تعذر حفظ إعدادات دفترة");
        }
    } catch (err) {
        console.error("Save Daftra settings error:", err);
        alert("حدث خطأ أثناء حفظ الإعدادات");
    }
}

async function triggerDaftraPullNow() {
    const btn = document.getElementById('btn-pull-daftra-now');
    const label = document.getElementById('daftra-pull-label');
    const icon = document.getElementById('daftra-pull-icon');

    if (btn) btn.disabled = true;
    if (label) label.textContent = 'جاري سحب الفواتير من دفترة...';
    if (icon) icon.classList.add('animate-spin');

    try {
        const res = await fetch('/api/sync/daftra/pull', { method: 'POST' });
        const data = await res.json();
        if (res.ok && data.success) {
            alert(`🛡️ ${data.message}\n\n• تم تحديث الداشبورد وحسابات المبيعات وسجل الفواتير بنجاح بدون إرسال أي أوامر لدفترة.`);
            await loadDashboardData();
            await loadInvoices();
            await loadOrders();
            await openAccountingSyncModal();
        } else {
            alert(data.detail || "تعذر سحب الفواتير من دفترة. يرجى التأكد من اسم النطاق ومفتاح الـ API.");
        }
    } catch (err) {
        console.error("Daftra pull error:", err);
        alert("حدث خطأ أثناء محاولة الاتصال بـ دفترة.");
    } finally {
        if (btn) btn.disabled = false;
        if (label) label.textContent = 'سحب الفواتير من دفترة الآن 📥';
        if (icon) icon.classList.remove('animate-spin');
    }
}

function copyToClipboard(inputId) {
    const input = document.getElementById(inputId);
    input.select();
    navigator.clipboard.writeText(input.value);
    alert("تم نسخ رابط الاستقبال بنجاح! يمكنك الآن لصقه في برنامج الحسابات.");
}

async function triggerSimulateAccountingInvoice() {
    try {
        const res = await fetch('/api/sync/simulate', { method: 'POST' });
        const data = await res.json();
        
        if (data.success) {
            // Refresh data immediately across all tabs
            loadDashboardData();
            loadOrders();
            loadInvoices();
            loadWhatsAppConversations();
            
            // Show toast notification
            showInvoiceArrivalToast(data.invoice_number, data.payment_status);
        }
    } catch (err) {
        console.error("Simulation error:", err);
    }
}

function showInvoiceArrivalToast(invoiceNumber, paymentStatus) {
    const isPaid = paymentStatus === 'paid';
    const toast = document.createElement('div');
    toast.className = 'fixed bottom-6 left-6 z-50 bg-slate-900 text-white p-4 rounded-2xl shadow-2xl border border-emerald-500/40 flex items-center gap-3 animate-bounce';
    toast.innerHTML = `
        <div class="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0 text-xl">
            ⚡
        </div>
        <div class="text-right">
            <h5 class="text-xs font-black text-emerald-400 flex items-center gap-1">
                استقبال فاتورة جديدة من نظام الحسابات!
            </h5>
            <p class="text-[11px] text-slate-300 mt-0.5">
                فاتورة رقم <strong class="text-white">${invoiceNumber}</strong> (${isPaid ? 'مسددة ✅' : 'غير مسددة ⚠️'}).
            </p>
            <span class="text-[10px] text-emerald-300 block">✓ تم تحديث المبيعات وحفظ الفاتورة</span>
        </div>
    `;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.remove();
    }, 5000);
}

// 11. SMART BOT & GATEWAY HANDLERS
function openSimulateBotModal() {
    openModal('modal-simulate-bot');
}

async function sendSimulatedCustomerQuery(queryText) {
    closeModal('modal-simulate-bot');
    
    // Pick the phone of the currently active customer or default
    const testPhone = currentActiveChatPhone || "0505112233";
    const testName = document.getElementById('chat-active-name')?.textContent || "سارة عبد العزيز";

    try {
        const res = await fetch('/api/whatsapp/simulate-customer-message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                phone: testPhone,
                message: queryText,
                customer_name: testName
            })
        });
        const data = await res.json();
        if (data.success) {
            // Reload conversations and select this chat
            await loadWhatsAppConversations();
            selectWhatsAppConversation(testPhone, testName);
        }
    } catch (err) {
        console.error("Bot simulation error:", err);
    }
}

function handleCustomSimulatedQuery(event) {
    event.preventDefault();
    const input = document.getElementById('sim-custom-query-input');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    sendSimulatedCustomerQuery(text);
}

async function toggleBotStatus() {
    const btn = document.getElementById('bot-toggle-btn');
    const isCurrentlyActive = btn.textContent.includes('مفعل') || btn.textContent.includes('نشط');
    const newStatus = !isCurrentlyActive;

    try {
        await fetch('/api/whatsapp/toggle-bot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled: newStatus })
        });

        if (newStatus) {
            btn.className = 'text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-0.5 rounded-lg shadow-2xs cursor-pointer';
            btn.textContent = 'مفعل ويرد آلياً ✅';
        } else {
            btn.className = 'text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white px-2 py-0.5 rounded-lg shadow-2xs cursor-pointer';
            btn.textContent = 'معطل نهائياً 🛑';
        }
    } catch (err) {
        console.error(err);
    }
}

async function openGatewaySettingsModal() {
    if (!isFaisalUser()) {
        alert("عذراً! خاصية إعدادات وربط الواتس اب مخصصة لمدير العمليات (فيصل) فقط.");
        return;
    }
    try {
        const res = await fetch('/api/whatsapp/bot-settings');
        const settings = await res.json();
        document.getElementById('gateway-instance-input').value = settings.ultramsg_instance_id || '';
        document.getElementById('gateway-token-input').value = settings.ultramsg_token || '';
        openModal('modal-gateway-settings');
    } catch (err) {
        console.error(err);
    }
}

async function handleSaveGatewaySettings(event) {
    event.preventDefault();
    const instanceId = document.getElementById('gateway-instance-input').value.trim();
    const token = document.getElementById('gateway-token-input').value.trim();

    try {
        const res = await fetch('/api/whatsapp/bot-settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                bot_enabled: false,
                ultramsg_instance_id: instanceId,
                ultramsg_token: token
            })
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-gateway-settings');
            alert("تم حفظ بيانات ربط الواتساب بنجاح! السيستم جاهز الآن للإرسال والتحدث عبر رقمك المباشر.");
        }
    } catch (err) {
        console.error(err);
    }
}

// 12. EMPLOYEES & LEAVES MANAGEMENT LOGIC
let activeEmployeeRoleFilter = 'all';

async function loadEmployees(role = null) {
    if (role !== null) activeEmployeeRoleFilter = role;
    try {
        const res = await fetch(`/api/employees?role=${activeEmployeeRoleFilter}`);
        const employees = await res.json();

        // Calculate stats
        let total = employees.length;
        let onduty = 0;
        let onleave = 0;
        employees.forEach(e => {
            if (e.status === 'on_duty') onduty++;
            if (e.status === 'on_leave') onleave++;
        });

        const statTotal = document.getElementById('emp-stat-total');
        if (statTotal) statTotal.textContent = total;
        const statOnduty = document.getElementById('emp-stat-onduty');
        if (statOnduty) statOnduty.textContent = onduty;
        const statOnleave = document.getElementById('emp-stat-onleave');
        if (statOnleave) statOnleave.textContent = onleave;

        const badgeLeaves = document.getElementById('badge-nav-leaves');
        if (badgeLeaves) badgeLeaves.textContent = `${onduty} في المحل`;

        const grid = document.getElementById('employees-cards-grid');
        if (!grid) return;
        grid.innerHTML = '';

        if (employees.length === 0) {
            grid.innerHTML = `<div class="col-span-full py-8 text-center text-slate-400 text-xs">لا يوجد موظفين مسجلين في هذا القسم</div>`;
            return;
        }

        employees.forEach(e => {
            const card = document.createElement('div');
            card.className = `p-5 rounded-2xl border transition-all space-y-4 ${e.status === 'on_leave' ? 'bg-purple-50/30 border-purple-200' : 'bg-white border-slate-200/80 shadow-sm'}`;

            const roleBadges = {
                'florist': '<span class="text-[10px] bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded-full">منسق ورد 🌸</span>',
                'driver': '<span class="text-[10px] bg-indigo-100 text-indigo-800 font-bold px-2 py-0.5 rounded-full">مندوب توصيل 🚗</span>',
                'cashier': '<span class="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full">كاشير ومحاسب 🧾</span>',
                'manager': '<span class="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full">إدارة وإشراف 👑</span>'
            };

            const statusBadges = {
                'on_duty': '<span class="badge-status bg-emerald-100 text-emerald-800">في المحل 🟢</span>',
                'on_leave': '<span class="badge-status bg-purple-100 text-purple-800 font-bold">في إجازة 🏖️</span>',
                'off_duty': '<span class="badge-status bg-slate-100 text-slate-700">خارج الدوام ⏸️</span>'
            };

            card.innerHTML = `
                <div class="flex items-start justify-between">
                    <div class="flex items-center gap-3">
                        <div class="w-11 h-11 rounded-2xl ${e.status === 'on_leave' ? 'bg-purple-100 text-purple-700' : 'bg-brand-50 text-brand-700'} flex items-center justify-center font-bold text-base">
                            ${e.name.charAt(0)}
                        </div>
                        <div>
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <h4 class="font-bold text-slate-800 text-sm">${e.name}</h4>
                                ${e.username ? `<span class="text-[10px] bg-slate-100 text-slate-700 font-mono font-bold px-1.5 py-0.5 rounded-md border border-slate-200">@${e.username}</span>` : ''}
                            </div>
                            <div class="flex items-center gap-1.5 mt-0.5">
                                <span class="text-xs text-slate-500 font-mono font-bold">${e.phone}</span>
                                ${isLeaveManager() ? `
                                <button onclick="promptEditEmployeePhone(${e.id}, '${e.name.replace(/'/g, "\\'")}', '${e.phone}')" title="تعديل رقم الجوال" class="text-slate-400 hover:text-brand-600 p-0.5 rounded cursor-pointer transition-all">
                                    <i data-lucide="edit-2" class="w-3 h-3"></i>
                                </button>
                                ` : ''}
                            </div>
                        </div>
                    </div>
                    <div class="text-left space-y-1">
                        <div>${roleBadges[e.role] || e.role}</div>
                        <div>${statusBadges[e.status] || e.status}</div>
                    </div>
                </div>

                <div class="p-2.5 bg-slate-50 rounded-xl text-xs space-y-1.5 text-slate-600 border border-slate-100">
                    <div class="flex justify-between">
                        <span class="text-slate-400 text-[11px]">التخصص والمهام:</span>
                        <strong class="text-slate-700">${e.specialty || 'تنسيق عام'}</strong>
                    </div>
                    <div class="flex justify-between border-t border-slate-200/60 pt-1">
                        <span class="text-slate-400 text-[11px]">الراحة الأسبوعية:</span>
                        <span class="inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md font-bold text-[11px]">
                            <i data-lucide="coffee" class="w-3 h-3 text-amber-600"></i>
                            <span>يوم ${e.weekly_off_day || 'الثلاثاء'}</span>
                        </span>
                    </div>
                    ${e.role === 'florist' ? `
                    <div class="flex justify-between border-t border-slate-200/60 pt-1">
                        <span class="text-slate-400 text-[11px]">الطلبات قيد التجهيز:</span>
                        <strong class="${e.current_preparing_orders > 0 ? 'text-brand-700 font-black' : 'text-slate-600'}">${e.current_preparing_orders || 0} طلب</strong>
                    </div>
                    ` : ''}
                </div>

                ${e.is_today_weekly_off ? `
                    <div class="p-2 bg-amber-100/70 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-center gap-1.5 font-bold">
                        <i data-lucide="coffee" class="w-3.5 h-3.5 text-amber-700 flex-shrink-0"></i>
                        <span>اليوم راحة أسبوعية (يوم ${e.weekly_off_day}) - مستبعد من استلام الطلبات ☕</span>
                    </div>
                ` : ''}

                ${e.current_leave_info ? `
                    <div class="p-2 bg-purple-100/60 border border-purple-200 rounded-xl text-[11px] text-purple-900 flex items-center gap-1.5 font-semibold">
                        <i data-lucide="sun" class="w-3.5 h-3.5 text-purple-600 flex-shrink-0"></i>
                        <span>${e.current_leave_info} (مستبعد من استلام الطلبات)</span>
                    </div>
                ` : ''}

                <!-- Quick Action Buttons -->
                <div class="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5 text-xs">
                    ${isLeaveManager() ? `
                        ${e.status === 'on_leave' ? `
                            <button onclick="updateEmployeeStatus(${e.id}, 'on_duty')" class="flex-1 text-[11px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 py-1.5 rounded-xl font-bold transition-all">
                                إعادة للعمل 🟢
                            </button>
                        ` : `
                            <button onclick="updateEmployeeStatus(${e.id}, 'on_leave')" class="flex-1 text-[11px] bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 py-1.5 rounded-xl font-bold transition-all">
                                تحويل لإجازة 🏖️
                            </button>
                        `}
                        <button onclick="openEditWeeklyOffModal(${e.id}, '${e.name.replace(/'/g, "\\'")}', '${e.weekly_off_day || 'الثلاثاء'}')" title="تعديل يوم الراحة الأسبوعية (نادر/فيصل/ياسر)" class="p-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-xl flex items-center gap-1 font-bold text-[11px]">
                            <i data-lucide="coffee" class="w-3.5 h-3.5"></i>
                            <span class="hidden sm:inline">الراحة</span>
                        </button>
                        <button onclick="openRecordLeaveModalFor(${e.id})" title="تسجيل إجازة" class="p-1.5 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-700 rounded-xl">
                            <i data-lucide="calendar" class="w-3.5 h-3.5"></i>
                        </button>
                        ${!['yasser', 'faisal', 'nader'].includes((e.username || '').toLowerCase()) && ![1, 2, 3].includes(e.id) ? `
                        <button onclick="handleDeleteEmployee(${e.id}, '${e.name.replace(/'/g, "\\'")}')" title="حذف الموظف من النظام (نادر/فيصل/ياسر)" class="p-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl transition-all cursor-pointer">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                        ` : ''}
                    ` : `
                        <div class="flex-1 text-[11px] text-slate-400 py-1 text-center font-semibold">
                            صلاحيات الإدارة لنادر وفيصل وياسر
                        </div>
                    `}
                    <button onclick="openWhatsAppChatDirect('${e.phone}', '${e.name}', 'مرحباً ${e.name} 🌸')" title="محادثة واتساب" class="p-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 rounded-xl">
                        <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                    </button>
                </div>
            `;
            grid.appendChild(card);
        });

        initIcons();
    } catch (err) {
        console.error("Load employees error:", err);
    }
}

function filterEmployees(role) {
    activeEmployeeRoleFilter = role;
    document.querySelectorAll('.emp-filter-btn').forEach(btn => {
        if (btn.getAttribute('data-role') === role) {
            btn.className = 'emp-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 text-white';
        } else {
            btn.className = 'emp-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200';
        }
    });
    loadEmployees(role);
}

function isLeaveManager() {
    if (!currentUser) return false;
    const uname = (currentUser.username || currentUser.name || '').toLowerCase();
    const role = (currentUser.role || '').toLowerCase();
    const isNamedManager = uname.includes('nader') || uname.includes('نادر') || 
                           uname.includes('faisal') || uname.includes('فيصل') || 
                           uname.includes('yasser') || uname.includes('ياسر');
    const isRoleManager = ['general_manager', 'operations_manager', 'branch_manager', 'admin', 'manager'].includes(role);
    return isNamedManager || isRoleManager;
}

async function updateEmployeeStatus(empId, newStatus) {
    if (!isLeaveManager()) {
        alert("عذراً! صلاحية تعديل حالة دوام الموظفين محصورة على المسؤولين (مدير الفرع نادر أو الإدارة العامة).");
        return;
    }
    try {
        const res = await fetch(`/api/employees/${empId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });
        const data = await res.json();
        if (data.success) {
            loadEmployees();
            loadLeaves();
        }
    } catch (err) {
        console.error(err);
    }
}

async function loadLeaves() {
    try {
        const res = await fetch('/api/employees/leaves');
        const leaves = await res.json();
        const tbody = document.getElementById('leaves-table-tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (leaves.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-slate-400 text-xs">لا توجد إجازات مسجلة حالياً</td></tr>`;
            return;
        }

        leaves.forEach(l => {
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-50 transition-colors text-xs border-b border-slate-100';

            const today = new Date().toISOString().split('T')[0];
            const isActiveToday = l.start_date <= today && l.end_date >= today;

            tr.innerHTML = `
                <td class="py-3 px-3">
                    <strong class="text-slate-800 block">${l.employee_name}</strong>
                    <span class="text-slate-400 font-mono text-[11px]">${l.employee_phone}</span>
                </td>
                <td class="py-3 px-3 text-slate-600">${l.employee_role === 'florist' ? 'منسق ورد 🌸' : l.employee_role}</td>
                <td class="py-3 px-3">
                    <span class="inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md font-bold text-[11px]">
                        <i data-lucide="coffee" class="w-3 h-3 text-amber-600"></i>
                        <span>يوم ${l.weekly_off_day || 'الثلاثاء'}</span>
                    </span>
                </td>
                <td class="py-3 px-3">
                    <span class="inline-block bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded-md text-[11px]">${l.leave_type}</span>
                    ${isActiveToday ? '<span class="inline-block bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded text-[10px] mr-1">سارية الآن</span>' : ''}
                </td>
                <td class="py-3 px-3 font-semibold text-slate-800">${l.start_date}</td>
                <td class="py-3 px-3 font-semibold text-slate-800">${l.end_date}</td>
                <td class="py-3 px-3 text-slate-500 max-w-[200px] truncate">${l.reason || '-'}</td>
                <td class="py-3 px-3 text-center">
                    ${isLeaveManager() ? `
                        <div class="flex items-center justify-center gap-1.5">
                            <button onclick="openEditLeaveModal(${l.id}, '${l.employee_name}', '${l.leave_type}', '${l.start_date}', '${l.end_date}', '${(l.reason || '').replace(/'/g, "\\'")}')" class="text-[11px] text-amber-700 hover:text-amber-900 font-bold bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-lg transition-all flex items-center gap-1">
                                <i data-lucide="edit-3" class="w-3 h-3"></i> تعديل
                            </button>
                            <button onclick="cancelLeave(${l.id})" class="text-[11px] text-rose-600 hover:text-rose-800 font-bold bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-lg transition-all flex items-center gap-1">
                                <i data-lucide="trash-2" class="w-3 h-3"></i> إلغاء
                            </button>
                        </div>
                    ` : `
                        <span class="text-slate-400 text-[10px] italic">خاص بالمدير نادر</span>
                    `}
                </td>
            `;
            tbody.appendChild(tr);
        });

        initIcons();
    } catch (err) {
        console.error("Load leaves error:", err);
    }
}

function openEditLeaveModal(leaveId, empName, leaveType, startDate, endDate, reason) {
    if (!isLeaveManager()) {
        alert("عذراً! تعديل الإجازات محصور على المسؤولين (المدير نادر أو الإدارة العامة).");
        return;
    }
    document.getElementById('edit-leave-id').value = leaveId;
    document.getElementById('edit-leave-emp-name').value = empName;
    document.getElementById('edit-leave-type-select').value = leaveType;
    document.getElementById('edit-leave-start-date').value = startDate;
    document.getElementById('edit-leave-end-date').value = endDate;
    document.getElementById('edit-leave-reason-input').value = reason || '';
    openModal('modal-edit-leave');
}

async function handleUpdateLeave(event) {
    event.preventDefault();
    if (!isLeaveManager()) {
        alert("عذراً! صلاحية تعديل الإجازات محصورة على المسؤولين (المدير نادر أو الإدارة).");
        return;
    }

    const leaveId = document.getElementById('edit-leave-id').value;
    const payload = {
        leave_type: document.getElementById('edit-leave-type-select').value,
        start_date: document.getElementById('edit-leave-start-date').value,
        end_date: document.getElementById('edit-leave-end-date').value,
        reason: document.getElementById('edit-leave-reason-input').value.trim(),
        modified_by_username: currentUser ? currentUser.username : "nader",
        modified_by_role: currentUser ? currentUser.role : "branch_manager"
    };

    try {
        const res = await fetch(`/api/employees/leaves/${leaveId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-edit-leave');
            loadEmployees();
            loadLeaves();
            alert(`✓ ${data.message}`);
        } else {
            alert(data.detail || "حدث خطأ أثناء تعديل الإجازة");
        }
    } catch (err) {
        console.error(err);
    }
}

function openEditWeeklyOffModal(empId, empName, currentOffDay) {
    if (!isLeaveManager()) {
        alert("عذراً! تعديل يوم الراحة الأسبوعية محصور على المسؤولين (المدير نادر أو الإدارة العامة).");
        return;
    }
    const idEl = document.getElementById('weekly-off-emp-id');
    const nameEl = document.getElementById('weekly-off-emp-name');
    const dayEl = document.getElementById('weekly-off-day-select');
    if (idEl) idEl.value = empId;
    if (nameEl) nameEl.value = empName;
    if (dayEl) dayEl.value = currentOffDay || 'الثلاثاء';
    openModal('modal-edit-weekly-off');
}

async function handleUpdateWeeklyOff(event) {
    event.preventDefault();
    if (!isLeaveManager()) {
        alert("عذراً! تعديل يوم الراحة الأسبوعية محصور على المسؤولين (المدير نادر أو الإدارة العامة).");
        return;
    }

    const empId = document.getElementById('weekly-off-emp-id')?.value;
    const offDay = document.getElementById('weekly-off-day-select')?.value;
    if (!empId || !offDay) return;

    const payload = {
        weekly_off_day: offDay,
        modified_by_username: currentUser ? (currentUser.username || currentUser.name || "nader") : "nader",
        modified_by_role: currentUser ? (currentUser.role || "branch_manager") : "branch_manager"
    };

    try {
        const res = await fetch(`/api/employees/${empId}/weekly-off`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-edit-weekly-off');
            await loadEmployees();
            await loadLeaves();
            alert(`✓ ${data.message}`);
        } else {
            alert(data.detail || "حدث خطأ أثناء حفظ يوم الراحة الأسبوعية");
        }
    } catch (err) {
        console.error(err);
        alert("حدث خطأ في الاتصال بالخادم أثناء حفظ يوم الراحة الأسبوعية");
    }
}

async function promptEditEmployeePhone(empId, empName, currentPhone) {
    if (!isLeaveManager()) {
        alert("عذراً! تعديل أرقام الجوالات محصور على المسؤولين (نادر، فيصل، ياسر).");
        return;
    }
    const newPhone = prompt(`تعديل رقم جوال الموظف (${empName}):`, currentPhone || '05xxxxxxxx');
    if (!newPhone || newPhone.trim() === currentPhone) return;

    try {
        const res = await fetch(`/api/employees/${empId}/phone`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                phone: newPhone.trim(),
                modified_by_username: currentUser ? (currentUser.username || currentUser.name || "admin") : "admin",
                modified_by_role: currentUser ? (currentUser.role || "branch_manager") : "branch_manager"
            })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            alert(`✓ ${data.message || 'تم تحديث رقم الجوال بنجاح'}`);
            await loadEmployees();
        } else {
            alert(data.detail || "تعذر تحديث رقم الجوال");
        }
    } catch (err) {
        console.error("Error updating employee phone:", err);
        alert("حدث خطأ في الاتصال أثناء تعديل رقم الجوال");
    }
}

function openNewEmployeeModal() {
    if (!isLeaveManager()) {
        alert("عذراً! إضافة الموظفين محصورة على المسؤولين (نادر، فيصل، ياسر).");
        return;
    }
    const pwdInput = document.getElementById('emp-password-input');
    if (pwdInput && !pwdInput.value) pwdInput.value = '123456';
    openModal('modal-new-employee');
}

async function handleCreateEmployee(event) {
    event.preventDefault();
    if (!isLeaveManager()) {
        alert("عذراً! إضافة الموظفين محصورة على المسؤولين (نادر، فيصل، ياسر).");
        return;
    }

    const name = document.getElementById('emp-name-input').value.trim();
    const phone = document.getElementById('emp-phone-input').value.trim();
    const username = (document.getElementById('emp-username-input')?.value || '').trim();
    const password = (document.getElementById('emp-password-input')?.value || '123456').trim();
    const role = document.getElementById('emp-role-select').value;
    const weekly_off_day = document.getElementById('emp-weekly-off-select')?.value || 'الثلاثاء';
    const specialty = document.getElementById('emp-specialty-input').value.trim();
    const status = document.getElementById('emp-status-select').value;

    const payload = {
        name,
        phone,
        role,
        username,
        password,
        weekly_off_day,
        specialty,
        status,
        requester_username: currentUser ? (currentUser.username || currentUser.name || '') : '',
        requester_role: currentUser ? (currentUser.role || '') : ''
    };

    try {
        const res = await fetch('/api/employees', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-new-employee');
            document.getElementById('emp-name-input').value = '';
            document.getElementById('emp-phone-input').value = '';
            if (document.getElementById('emp-username-input')) document.getElementById('emp-username-input').value = '';
            if (document.getElementById('emp-password-input')) document.getElementById('emp-password-input').value = '123456';
            if (document.getElementById('emp-specialty-input')) document.getElementById('emp-specialty-input').value = '';

            loadEmployees();
            alert(`✓ تم إنشاء حساب الموظف (${payload.name}) بنجاح!\n\n• اسم المستخدم لتسجيل الدخول: ${data.username}\n• كلمة المرور: ${data.password}\n\nيمكن للموظف الآن الدخول للنظام فوراً بهذه البيانات.`);
        } else {
            alert(data.detail || "حدث خطأ أثناء حفظ الموظف");
        }
    } catch (err) {
        console.error(err);
        alert("حدث خطأ أثناء الاتصال بالخادم");
    }
}

async function handleDeleteEmployee(empId, empName) {
    if (!isLeaveManager()) {
        alert("عذراً! صلاحية حذف الموظفين محصورة على مسؤولي النظام (نادر، فيصل، ياسر).");
        return;
    }
    if (!confirm(`هل أنت متأكد من رغبتك في حذف الموظف (${empName}) نهائياً من النظام؟\nلن يتمكن من تسجيل الدخول بعد الحذف.`)) {
        return;
    }

    try {
        const u = currentUser ? (currentUser.username || currentUser.name || '') : '';
        const r = currentUser ? (currentUser.role || '') : '';
        const res = await fetch(`/api/employees/${empId}?requester_username=${encodeURIComponent(u)}&requester_role=${encodeURIComponent(r)}`, {
            method: 'DELETE'
        });
        const data = await res.json();
        if (data.success) {
            alert(`✓ ${data.message || 'تم حذف الموظف بنجاح'}`);
            loadEmployees();
            loadLeaves();
        } else {
            alert(data.detail || "حدث خطأ أثناء حذف الموظف");
        }
    } catch (err) {
        console.error(err);
        alert("تعذر الاتصال بالخادم لحذف الموظف");
    }
}

async function openRecordLeaveModal() {
    if (!isLeaveManager()) {
        alert("عذراً! تسجيل الإجازات محصور على المسؤولين (مدير الفرع نادر أو الإدارة العامة).");
        return;
    }
    await populateLeaveEmployeeSelect();
    const today = new Date().toISOString().split('T')[0];
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
    document.getElementById('leave-start-date').value = today;
    document.getElementById('leave-end-date').value = nextWeek;
    openModal('modal-record-leave');
}

async function openRecordLeaveModalFor(employeeId) {
    if (!isLeaveManager()) {
        alert("عذراً! تسجيل الإجازات محصور على المسؤولين (مدير الفرع نادر أو الإدارة العامة).");
        return;
    }
    await openRecordLeaveModal();
    document.getElementById('leave-emp-select').value = employeeId;
}

async function populateLeaveEmployeeSelect() {
    try {
        const res = await fetch('/api/employees');
        const employees = await res.json();
        const select = document.getElementById('leave-emp-select');
        select.innerHTML = '<option value="">-- اختر الموظف --</option>';
        employees.forEach(e => {
            select.innerHTML += `<option value="${e.id}">${e.name} (${e.role === 'florist' ? 'منسق ورد' : e.role}) - راحة أسبوعية: [${e.weekly_off_day || 'الثلاثاء'}] - حالته: ${e.status === 'on_duty' ? 'في المحل 🟢' : 'في إجازة 🏖️'}</option>`;
        });
    } catch (err) {
        console.error(err);
    }
}

async function handleCreateLeave(event) {
    event.preventDefault();
    if (!isLeaveManager()) {
        alert("عذراً! تسجيل الإجازات محصور على المسؤولين (المدير نادر أو الإدارة العامة).");
        return;
    }

    const empId = parseInt(document.getElementById('leave-emp-select').value);
    const leaveType = document.getElementById('leave-type-select').value;
    const startDate = document.getElementById('leave-start-date').value;
    const endDate = document.getElementById('leave-end-date').value;
    const reason = document.getElementById('leave-reason-input').value.trim();

    if (!empId) {
        alert("يرجى اختيار الموظف أولاً");
        return;
    }

    try {
        const res = await fetch('/api/employees/leaves', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                employee_id: empId,
                leave_type: leaveType,
                start_date: startDate,
                end_date: endDate,
                reason: reason,
                created_by_username: currentUser ? currentUser.username : "nader",
                created_by_role: currentUser ? currentUser.role : "branch_manager"
            })
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-record-leave');
            loadEmployees();
            loadLeaves();
            alert(`✓ ${data.message}`);
        } else {
            alert(data.detail || "حدث خطأ");
        }
    } catch (err) {
        console.error(err);
    }
}

async function cancelLeave(leaveId) {
    if (!isLeaveManager()) {
        alert("عذراً! صلاحية إلغاء الإجازات محصورة على المسؤولين (المدير نادر أو الإدارة العامة).");
        return;
    }
    if (!confirm("هل أنت متأكد من إلغاء الإجازة وإعادة الموظف لحالة العمل (في المحل)؟")) return;
    try {
        const u = currentUser ? currentUser.username : "nader";
        const r = currentUser ? currentUser.role : "branch_manager";
        const res = await fetch(`/api/employees/leaves/${leaveId}?user_name=${encodeURIComponent(u)}&user_role=${encodeURIComponent(r)}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.success) {
            loadEmployees();
            loadLeaves();
            alert("✓ تم إلغاء الإجازة وعاد الموظف إلى حالة العمل في المحل.");
        } else {
            alert(data.detail || "تعذر إلغاء الإجازة");
        }
    } catch (err) {
        console.error(err);
    }
}

// ==========================================
// 12. PURCHASES & APPROVALS WORKFLOW
// ==========================================
let allPurchases = [];
let activePurchaseFilter = 'all';

async function loadPurchases() {
    try {
        let url = `/api/purchases?status=${activePurchaseFilter}`;
        const res = await fetch(url);
        const data = await res.json();
        
        allPurchases = data.requests || [];
        const stats = data.stats || {};

        // Update KPI Cards
        const totalEl = document.getElementById('purchase-stat-total');
        const pendingEndorseEl = document.getElementById('purchase-stat-pending-endorsement');
        const pendingGmEl = document.getElementById('purchase-stat-pending-gm');
        const approvedEl = document.getElementById('purchase-stat-approved');
        const approvedTotalEl = document.getElementById('purchase-stat-approved-total');
        const navBadge = document.getElementById('badge-nav-purchases');
        const countInd = document.getElementById('purchases-count-indicator');

        if (totalEl) totalEl.textContent = stats.total_count || 0;
        if (pendingEndorseEl) pendingEndorseEl.textContent = stats.pending_endorsement || 0;
        if (pendingGmEl) pendingGmEl.textContent = stats.pending_gm || 0;
        if (approvedEl) approvedEl.textContent = stats.approved_count || 0;
        if (approvedTotalEl) approvedTotalEl.textContent = `${(stats.approved_total_amount || 0).toFixed(2)} ر.س`;

        const pendingTotal = (stats.pending_endorsement || 0) + (stats.pending_gm || 0);
        if (navBadge) {
            navBadge.textContent = pendingTotal;
            if (pendingTotal > 0) {
                navBadge.className = 'text-xs bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold animate-pulse';
            } else {
                navBadge.className = 'text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full font-bold';
            }
        }
        if (countInd) countInd.textContent = `عرض ${allPurchases.length} طلب`;

        renderPurchasesTable();
        renderPurchasesMobileCards();
        initIcons();
    } catch (err) {
        console.error("Failed to load purchases:", err);
    }
}

function filterPurchasesByStatus(status) {
    activePurchaseFilter = status;
    document.querySelectorAll('.purchase-filter-btn').forEach(b => {
        if (b.dataset.status === status) {
            b.className = 'purchase-filter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-olive-900 text-white transition-all';
        } else {
            b.className = 'purchase-filter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all';
        }
    });
    loadPurchases();
}

function renderPurchasesTable() {
    const tbody = document.getElementById('purchases-table-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (allPurchases.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" class="text-center py-10 text-slate-400">لا توجد طلبات مشتريات مسجلة</td></tr>`;
        return;
    }

    allPurchases.forEach(req => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition-colors border-b border-slate-100';

        // Badges
        let statusBadge = '';
        if (req.status === 'pending_review') {
            statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1 w-fit"><span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping"></span> بانتظار التعميد ⏳</span>`;
        } else if (req.status === 'endorsed') {
            statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-black bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1 w-fit"><span class="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span> معمّد (بانتظار ياسر) 👑</span>`;
        } else if (req.status === 'approved') {
            statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1 w-fit">✓ معتمد للصرف</span>`;
        } else if (req.status === 'rejected') {
            statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1 w-fit">✕ مرفوض</span>`;
        }

        // Timeline description
        let lifecycleText = `<span class="text-slate-400">بانتظار المراجعة</span>`;
        if (req.status === 'endorsed' && req.endorsed_by_name) {
            lifecycleText = `<span class="text-blue-700 font-semibold">عمّده: ${req.endorsed_by_name}</span>`;
        } else if (req.status === 'approved' && req.approved_by_name) {
            lifecycleText = `<span class="text-emerald-700 font-bold">اعتمد: ${req.approved_by_name}</span>`;
            if (req.endorsed_by_name) {
                lifecycleText += `<span class="block text-[9px] text-slate-400">بعد تعميد ${req.endorsed_by_name}</span>`;
            }
        } else if (req.status === 'rejected' && req.rejected_by_name) {
            lifecycleText = `<span class="text-rose-700 font-semibold">رفضه: ${req.rejected_by_name}</span>`;
        }

        // Action Buttons based on User Permission
        let actionButtons = `
            <button onclick="openPurchaseActionModal(${req.id}, 'view')" title="عرض التفاصيل" class="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-all cursor-pointer">
                <i data-lucide="eye" class="w-4 h-4"></i>
            </button>
            <button onclick="deletePurchaseRequest(${req.id}, '${req.request_number || ''}')" title="حذف طلب الشراء" class="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-all cursor-pointer">
                <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
        `;

        // Can Endorse: Branch Manager (Nader), Ops Manager (Faisal), GM (Yasser), or Admin
        const canEndorse = (currentUser.role === 'branch_manager' || currentUser.role === 'operations_manager' || currentUser.role === 'general_manager' || currentUser.role === 'admin') && req.status === 'pending_review';
        if (canEndorse) {
            actionButtons += `
                <button onclick="openPurchaseActionModal(${req.id}, 'endorse')" class="bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg shadow-sm flex items-center gap-1 transition-all cursor-pointer">
                    <i data-lucide="pen-tool" class="w-3 h-3"></i>
                    <span>تعميد ✍️</span>
                </button>
            `;
        }

        // Can Approve: General Manager (Yasser) or Admin
        const canApprove = (currentUser.role === 'general_manager' || currentUser.role === 'admin') && req.status !== 'approved' && req.status !== 'rejected';
        if (canApprove) {
            actionButtons += `
                <button onclick="openPurchaseActionModal(${req.id}, 'approve')" class="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg shadow-sm flex items-center gap-1 transition-all cursor-pointer">
                    <i data-lucide="check-check" class="w-3 h-3"></i>
                    <span>اعتماد 👑✅</span>
                </button>
            `;
        }

        // Urgency badge
        let urgencyBadge = '';
        if (req.urgency === 'عاجل جداً اليوم' || req.urgency === 'urgent') {
            urgencyBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200 inline-flex items-center gap-1">عاجل جداً اليوم ⚡</span>`;
        } else {
            urgencyBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 inline-flex items-center gap-1">عادي غداً</span>`;
        }

        const estAmt = req.estimated_amount && req.estimated_amount > 0 
            ? `<span class="font-bold text-emerald-800 font-mono">${parseFloat(req.estimated_amount).toLocaleString()} ر.س</span>`
            : `<span class="text-slate-400 text-xs">غير محدد</span>`;

        tr.innerHTML = `
            <td class="py-3 px-3 font-mono font-bold text-slate-900">${req.request_number}</td>
            <td class="py-3 px-3 font-bold text-slate-800">${req.item_name}</td>
            <td class="py-3 px-3 font-bold text-slate-700">${req.quantity || '-'}</td>
            <td class="py-3 px-3">${estAmt}</td>
            <td class="py-3 px-3">${urgencyBadge}</td>
            <td class="py-3 px-3">
                <span class="font-bold text-purple-900 block">${req.requested_by_name}</span>
                <span class="text-[10px] text-slate-400">${req.created_at ? req.created_at.split('T')[0] : ''}</span>
            </td>
            <td class="py-3 px-3">${statusBadge}</td>
            <td class="py-3 px-3">${lifecycleText}</td>
            <td class="py-3 px-3 text-center">
                <div class="flex items-center justify-center gap-1.5">${actionButtons}</div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function renderPurchasesMobileCards() {
    const container = document.getElementById('purchases-mobile-cards');
    if (!container) return;
    container.innerHTML = '';

    if (allPurchases.length === 0) {
        container.innerHTML = `<div class="text-center py-8 text-slate-400">لا توجد طلبات مشتريات مسجلة</div>`;
        return;
    }

    allPurchases.forEach(req => {
        const card = document.createElement('div');
        card.className = 'p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3';

        let statusBadge = '';
        if (req.status === 'pending_review') {
            statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200">بانتظار التعميد ⏳</span>`;
        } else if (req.status === 'endorsed') {
            statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800 border border-blue-200">معمّد (بانتظار ياسر) 👑</span>`;
        } else if (req.status === 'approved') {
            statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">✓ معتمد للصرف</span>`;
        } else if (req.status === 'rejected') {
            statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">✕ مرفوض</span>`;
        }

        let urgencyBadge = '';
        if (req.urgency === 'عاجل جداً اليوم' || req.urgency === 'urgent') {
            urgencyBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200">عاجل جداً اليوم ⚡</span>`;
        } else {
            urgencyBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">عادي غداً</span>`;
        }

        const estAmtMobile = req.estimated_amount && req.estimated_amount > 0 
            ? `<span class="font-bold text-emerald-700 font-mono">${parseFloat(req.estimated_amount).toLocaleString()} ر.س</span>`
            : `<span class="text-slate-400">غير محدد</span>`;

        const canEndorse = (currentUser.role === 'branch_manager' || currentUser.role === 'operations_manager' || currentUser.role === 'general_manager' || currentUser.role === 'admin') && req.status === 'pending_review';
        const canApprove = (currentUser.role === 'general_manager' || currentUser.role === 'admin') && req.status !== 'approved' && req.status !== 'rejected';

        card.innerHTML = `
            <div class="flex items-center justify-between">
                <span class="font-mono text-xs font-black text-slate-800">${req.request_number}</span>
                ${statusBadge}
            </div>
            <div>
                <h5 class="font-bold text-slate-900 text-sm">${req.item_name}</h5>
                <div class="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500">
                    <span>الكمية: <strong class="text-slate-800">${req.quantity || '-'}</strong></span>
                    <span>•</span>
                    <span>التكلفة: ${estAmtMobile}</span>
                    <span>•</span>
                    <span>الأهمية: ${urgencyBadge}</span>
                </div>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-[11px]">
                <span class="text-slate-500">مقدم الطلب: <strong class="text-purple-800">${req.requested_by_name}</strong></span>
                <span class="text-slate-400">${req.created_at ? req.created_at.split('T')[0] : ''}</span>
            </div>
            <div class="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                <button onclick="deletePurchaseRequest(${req.id}, '${req.request_number || ''}')" class="text-xs bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold px-2.5 py-1.5 rounded-xl cursor-pointer flex items-center gap-1" title="حذف">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    <span>حذف</span>
                </button>
                <button onclick="openPurchaseActionModal(${req.id}, 'view')" class="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-1.5 rounded-xl cursor-pointer">
                    التفاصيل 🔍
                </button>
                ${canEndorse ? `
                    <button onclick="openPurchaseActionModal(${req.id}, 'endorse')" class="text-xs bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-1.5 rounded-xl cursor-pointer">
                        تعميد ✍️
                    </button>
                ` : ''}
                ${canApprove ? `
                    <button onclick="openPurchaseActionModal(${req.id}, 'approve')" class="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-xl cursor-pointer">
                        اعتماد نهائي 👑✅
                    </button>
                ` : ''}
            </div>
        `;
        container.appendChild(card);
    });
}

async function deletePurchaseRequest(id, reqNum) {
    if (!confirm(`هل أنت متأكد من حذف طلب الشراء (${reqNum || '#' + id})؟`)) {
        return;
    }
    try {
        const res = await fetch(`/api/purchases/${id}`, { method: 'DELETE' });
        const data = await res.json();
        if (res.ok && data.success) {
            alert(`تم حذف طلب الشراء (${reqNum || '#' + id}) بنجاح`);
            loadPurchases();
        } else {
            alert(data.detail || data.message || 'حدث خطأ أثناء حذف طلب الشراء');
        }
    } catch (err) {
        console.error(err);
        alert('فشل الاتصال بالسيرفر لحذف طلب الشراء');
    }
}

function openNewPurchaseModal() {
    const itemInput = document.getElementById('purchase-item-name');
    if (itemInput) itemInput.value = '';
    const qtyInput = document.getElementById('purchase-quantity');
    if (qtyInput) qtyInput.value = '';
    const amtInput = document.getElementById('purchase-estimated-amount');
    if (amtInput) amtInput.value = '';
    const reasonInput = document.getElementById('purchase-reason');
    if (reasonInput) reasonInput.value = '';
    const urgencySelect = document.getElementById('purchase-urgency');
    if (urgencySelect) urgencySelect.selectedIndex = 0;

    openModal('modal-new-purchase');
}

async function handleCreatePurchase(event) {
    if (event) event.preventDefault();

    const itemName = document.getElementById('purchase-item-name')?.value.trim();
    const quantity = document.getElementById('purchase-quantity')?.value.trim() || '-';
    const estimatedAmount = parseFloat(document.getElementById('purchase-estimated-amount')?.value) || 0.0;
    const urgency = document.getElementById('purchase-urgency')?.value || 'عاجل جداً اليوم';
    const reason = document.getElementById('purchase-reason')?.value.trim() || '';

    if (!itemName) {
        alert("يرجى إدخال اسم الصنف أو الغرض المطلوب شراؤه");
        return;
    }

    const payload = {
        item_name: itemName,
        category: "مشتريات عامة",
        quantity: quantity,
        estimated_amount: estimatedAmount,
        urgency: urgency,
        reason: reason,
        requested_by_name: currentUser ? currentUser.name : "موظف المحل",
        requested_by_role: currentUser ? currentUser.role : "staff",
        requested_by_id: currentUser ? currentUser.id : null
    };

    try {
        const res = await fetch('/api/purchases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-new-purchase');
            loadPurchases();
            alert(`✓ ${data.message}`);
        } else {
            alert(data.detail || "حدث خطأ أثناء حفظ طلب الشراء");
        }
    } catch (err) {
        console.error("Create purchase error:", err);
        alert("تعذر الاتصال بالخادم");
    }
}

function openPurchaseActionModal(requestId, defaultAction = 'view') {
    const req = allPurchases.find(p => p.id === requestId);
    if (!req) return;

    document.getElementById('action-modal-request-id').value = req.id;
    document.getElementById('action-modal-req-number').textContent = req.request_number;
    document.getElementById('action-modal-item-name').textContent = req.item_name;
    document.getElementById('action-modal-quantity').textContent = req.quantity || '-';
    const amountEl = document.getElementById('action-modal-amount');
    if (amountEl) {
        amountEl.textContent = `${parseFloat(req.estimated_amount || 0).toFixed(2)} ر.س`;
    }
    document.getElementById('action-modal-requester').textContent = req.requested_by_name;

    const urgencyEl = document.getElementById('action-modal-urgency-badge');
    if (urgencyEl) {
        if (req.urgency === 'عاجل جداً اليوم' || req.urgency === 'urgent') {
            urgencyEl.textContent = 'عاجل جداً اليوم ⚡';
            urgencyEl.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200';
        } else {
            urgencyEl.textContent = 'عادي غداً';
            urgencyEl.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200';
        }
    }

    const reasonBox = document.getElementById('action-modal-reason-box');
    const reasonText = document.getElementById('action-modal-reason');
    if (req.reason) {
        reasonBox.classList.remove('hidden');
        reasonText.textContent = req.reason;
    } else {
        reasonBox.classList.add('hidden');
    }

    // Timeline updates
    document.getElementById('timeline-requester-text').textContent = req.requested_by_name;
    document.getElementById('timeline-created-at').textContent = req.created_at ? req.created_at.replace('T', ' ') : '-';

    const endStatusEl = document.getElementById('timeline-endorsement-status');
    const endNotesEl = document.getElementById('timeline-endorsement-notes');
    const step2Icon = document.getElementById('timeline-step-2-icon');
    if (req.endorsed_by_name) {
        endStatusEl.innerHTML = `<span class="text-blue-700 font-bold">تم التعميد بواسطة: ${req.endorsed_by_name}</span> (${req.endorsed_at ? req.endorsed_at.replace('T', ' ') : ''})`;
        endNotesEl.textContent = req.endorsement_notes ? `ملاحظات: ${req.endorsement_notes}` : '';
        step2Icon.className = 'w-5 h-5 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0';
    } else {
        endStatusEl.textContent = 'بانتظار مراجعة وتعميد مدير الفرع (نادر) أو مدير التشغيل (فيصل)';
        endNotesEl.textContent = '';
        step2Icon.className = 'w-5 h-5 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center font-bold text-xs shrink-0';
    }

    const gmStatusEl = document.getElementById('timeline-gm-status');
    const gmNotesEl = document.getElementById('timeline-gm-notes');
    const step3Icon = document.getElementById('timeline-step-3-icon');
    if (req.approved_by_name) {
        gmStatusEl.innerHTML = `<span class="text-emerald-700 font-bold">تم الاعتماد النهائي للصرف بواسطة: ${req.approved_by_name} ✅</span> (${req.approved_at ? req.approved_at.replace('T', ' ') : ''})`;
        gmNotesEl.textContent = req.gm_notes ? `ملاحظات المدير العام: ${req.gm_notes}` : '';
        step3Icon.className = 'w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs shrink-0';
    } else if (req.status === 'rejected') {
        gmStatusEl.innerHTML = `<span class="text-rose-700 font-bold">تم رفض الطلب بواسطة: ${req.rejected_by_name || 'الإدارة'}</span>`;
        gmNotesEl.textContent = req.rejection_reason ? `سبب الرفض: ${req.rejection_reason}` : '';
        step3Icon.className = 'w-5 h-5 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-xs shrink-0';
    } else {
        gmStatusEl.textContent = 'بانتظار موافقة المدير العام (ياسر) النهائية للصرف';
        gmNotesEl.textContent = '';
        step3Icon.className = 'w-5 h-5 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center font-bold text-xs shrink-0';
    }

    // Clear notes input
    document.getElementById('action-modal-notes-input').value = '';

    // Action Controls visibility based on User Role & Status
    const btnEndorse = document.getElementById('btn-action-endorse');
    const btnApprove = document.getElementById('btn-action-approve');
    const gmExpenseOption = document.getElementById('gm-expense-record-option');

    const canEndorse = (currentUser.role === 'branch_manager' || currentUser.role === 'operations_manager' || currentUser.role === 'general_manager' || currentUser.role === 'admin') && req.status === 'pending_review';
    const canApprove = (currentUser.role === 'general_manager' || currentUser.role === 'admin') && req.status !== 'approved' && req.status !== 'rejected';

    if (canEndorse) {
        btnEndorse.classList.remove('hidden');
    } else {
        btnEndorse.classList.add('hidden');
    }

    if (canApprove) {
        btnApprove.classList.remove('hidden');
        gmExpenseOption.classList.remove('hidden');
    } else {
        btnApprove.classList.add('hidden');
        gmExpenseOption.classList.add('hidden');
    }

    openModal('modal-purchase-action');
}

async function submitPurchaseActionDecision(decision) {
    const requestId = document.getElementById('action-modal-request-id')?.value;
    const notes = document.getElementById('action-modal-notes-input')?.value.trim();

    if (!requestId) return;

    if (decision === 'reject') {
        const reason = notes || prompt("يرجى كتابة سبب رفض طلب الشراء:");
        if (!reason) return;

        try {
            const res = await fetch(`/api/purchases/${requestId}/reject`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    rejected_by_name: currentUser ? currentUser.name : "الإدارة",
                    rejection_reason: reason
                })
            });
            const data = await res.json();
            if (data.success) {
                closeModal('modal-purchase-action');
                loadPurchases();
                alert(`✓ ${data.message}`);
            }
        } catch (e) {
            console.error(e);
        }
        return;
    }

    if (decision === 'endorse') {
        try {
            const res = await fetch(`/api/purchases/${requestId}/endorse`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    endorsed_by_name: currentUser ? currentUser.name : "المدير",
                    endorsed_by_role: currentUser ? currentUser.role : "manager",
                    endorsed_by_id: currentUser ? currentUser.id : null,
                    endorsement_notes: notes || "تم التعميد والموافقة المبدئية"
                })
            });
            const data = await res.json();
            if (data.success) {
                closeModal('modal-purchase-action');
                loadPurchases();
                alert(`✓ ${data.message}`);
            } else {
                alert(data.detail || "حدث خطأ");
            }
        } catch (e) {
            console.error(e);
        }
        return;
    }

    if (decision === 'approve') {
        const recordExpense = document.getElementById('action-record-expense-checkbox')?.checked || false;
        try {
            const res = await fetch(`/api/purchases/${requestId}/approve`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    approved_by_name: currentUser ? currentUser.name : "ياسر (المدير العام)",
                    approved_by_id: currentUser ? currentUser.id : null,
                    gm_notes: notes || "معتمد نهائياً للصرف",
                    record_expense: recordExpense,
                    payment_method: "cash"
                })
            });
            const data = await res.json();
            if (data.success) {
                closeModal('modal-purchase-action');
                loadPurchases();
                if (recordExpense && typeof loadExpenses === 'function') {
                    loadExpenses();
                }
                alert(`✓ ${data.message}`);
            } else {
                alert(data.detail || "حدث خطأ");
            }
        } catch (e) {
            console.error(e);
        }
        return;
    }
}

// ==========================================
// 14. NABT CREATIVE PROJECTS TASKS (مهام مشاريع نبت الإبداعية)
// ==========================================
let activeCreativeTaskFilter = 'all';
let allCreativeTasks = [];

async function loadCreativeTasks() {
    try {
        let url = '/api/creative-tasks';
        if (activeCreativeTaskFilter && activeCreativeTaskFilter !== 'all') {
            url += `?status=${activeCreativeTaskFilter}`;
        }
        const res = await fetch(url);
        const data = await res.json();
        allCreativeTasks = data.tasks || [];
        const stats = data.stats || { total: 0, pending: 0, in_progress: 0, completed: 0 };

        // Update KPI counters
        const statTotal = document.getElementById('crt-stat-total');
        if (statTotal) statTotal.textContent = stats.total;
        const statPending = document.getElementById('crt-stat-pending');
        if (statPending) statPending.textContent = stats.pending;
        const statInprogress = document.getElementById('crt-stat-inprogress');
        if (statInprogress) statInprogress.textContent = stats.in_progress;
        const statCompleted = document.getElementById('crt-stat-completed');
        if (statCompleted) statCompleted.textContent = stats.completed;

        // Update Nav Badge
        const navBadge = document.getElementById('badge-nav-creative-tasks');
        if (navBadge) {
            const activeCount = (stats.pending || 0) + (stats.in_progress || 0);
            navBadge.textContent = activeCount;
        }

        const tbody = document.getElementById('creative-tasks-table-tbody');
        const grid = document.getElementById('creative-tasks-grid');
        const emptyState = document.getElementById('creative-tasks-empty');

        if (tbody) tbody.innerHTML = '';
        if (grid) grid.innerHTML = '';

        if (allCreativeTasks.length === 0) {
            if (emptyState) emptyState.classList.remove('hidden');
            return;
        } else {
            if (emptyState) emptyState.classList.add('hidden');
        }

        allCreativeTasks.forEach(task => {
            let statusBadge = '';
            if (task.status === 'pending') {
                statusBadge = '<span class="text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1"><span>⏳</span><span>بانتظار البدء</span></span>';
            } else if (task.status === 'in_progress') {
                statusBadge = '<span class="text-[11px] font-bold bg-purple-50 text-purple-800 border border-purple-200 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1"><span>🎨</span><span>قيد التنفيذ</span></span>';
            } else if (task.status === 'completed') {
                statusBadge = '<span class="text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1"><span>✅</span><span>مكتملة بنجاح</span></span>';
            } else {
                statusBadge = '<span class="text-[11px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">ملغية ❌</span>';
            }

            // WhatsApp Message Generator
            const timePart = task.due_time ? ` (${task.due_time})` : '';
            const waText = `🎨 مهمة جديدة ضمن مشاريع نبت الإبداعية\nمرحباً ${task.assigned_to_name} ✨\nتفاصيل الطلب: ${task.details}\nموعد التسليم: ${task.due_date}${timePart}\nمن: ${task.created_by_name} 🌸`;
            let cleanPhone = (task.assigned_to_phone || task.assignee_phone || '').replace('+', '').replace(/\s+/g, '');
            if (cleanPhone.startsWith('05')) cleanPhone = '966' + cleanPhone.substring(1);
            const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waText)}` : '';

            // 1. Render Table Row (Desktop)
            if (tbody) {
                const tr = document.createElement('tr');
                tr.className = 'hover:bg-slate-50/80 transition-colors text-xs border-b border-slate-100';

                let actionBtns = '';
                if (task.status === 'pending') {
                    actionBtns = `
                        <button onclick="updateCreativeTaskStatus(${task.id}, 'in_progress')" class="bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 py-1 px-2.5 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1 cursor-pointer">
                            <i data-lucide="play" class="w-3.5 h-3.5"></i>
                            <span>بدء التنفيذ</span>
                        </button>
                    `;
                } else if (task.status === 'in_progress') {
                    actionBtns = `
                        <button onclick="updateCreativeTaskStatus(${task.id}, 'completed')" class="bg-emerald-600 hover:bg-emerald-700 text-white py-1 px-3 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1 shadow-xs cursor-pointer">
                            <i data-lucide="check" class="w-3.5 h-3.5"></i>
                            <span>إكمال المهمة ✅</span>
                        </button>
                    `;
                } else {
                    actionBtns = `
                        <span class="text-[11px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg inline-block">
                            منجزة 🌸
                        </span>
                    `;
                }

                tr.innerHTML = `
                    <td class="py-3.5 px-3 font-mono font-black text-purple-700">#${task.task_number}</td>
                    <td class="py-3.5 px-3">
                        <strong class="text-slate-800 block text-xs">${escapeHtml(task.assigned_to_name)}</strong>
                        <span class="text-[10px] text-slate-400 font-mono">${escapeHtml(task.assigned_to_phone || '')}</span>
                    </td>
                    <td class="py-3.5 px-3 max-w-[320px]">
                        <p class="text-slate-800 font-bold text-xs leading-relaxed whitespace-pre-line">${escapeHtml(task.details)}</p>
                        ${task.notes ? `<span class="text-[10px] text-slate-400 block mt-0.5">ملاحظة: ${escapeHtml(task.notes)}</span>` : ''}
                    </td>
                    <td class="py-3.5 px-3">
                        <span class="font-bold text-slate-800 block">${task.due_date}</span>
                        ${task.due_time ? `<span class="text-[10px] text-terracotta-700 font-semibold">${escapeHtml(task.due_time)}</span>` : ''}
                    </td>
                    <td class="py-3.5 px-3 text-slate-600 font-medium">${escapeHtml(task.created_by_name || 'الفريق')}</td>
                    <td class="py-3.5 px-3">${statusBadge}</td>
                    <td class="py-3.5 px-3 text-center">
                        <div class="inline-flex items-center gap-1.5">${actionBtns}</div>
                    </td>
                    <td class="py-3.5 px-3 text-center">
                        <div class="inline-flex items-center gap-1">
                            ${waUrl ? `
                                <button onclick="window.open('${waUrl}', '_blank')" title="إرسال عبر الواتساب" class="p-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 rounded-lg transition-all cursor-pointer">
                                    <i data-lucide="message-circle" class="w-4 h-4"></i>
                                </button>
                            ` : ''}
                            <button onclick="deleteCreativeTask(${task.id})" title="حذف المهمة" class="p-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 rounded-lg transition-all cursor-pointer">
                                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>
                    </td>
                `;
                tbody.appendChild(tr);
            }

            // 2. Render Card (Mobile)
            if (grid) {
                const card = document.createElement('div');
                card.className = 'bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 space-y-3';

                card.innerHTML = `
                    <div class="flex items-center justify-between">
                        <span class="font-mono text-xs font-black text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200/80">#${task.task_number}</span>
                        ${statusBadge}
                    </div>

                    <div>
                        <h4 class="text-xs font-bold text-slate-900 leading-relaxed whitespace-pre-line bg-slate-50 p-2.5 rounded-xl border border-slate-100">${escapeHtml(task.details)}</h4>
                        ${task.notes ? `<p class="text-[11px] text-slate-500 mt-1 italic">ملاحظة: ${escapeHtml(task.notes)}</p>` : ''}
                    </div>

                    <div class="grid grid-cols-2 gap-2 text-[11px] bg-cream-50/60 p-2 rounded-xl border border-cream-200/60">
                        <div>
                            <span class="text-slate-400 block text-[10px]">المُسند إليه:</span>
                            <strong class="text-slate-800 font-bold flex items-center gap-1 mt-0.5">
                                <i data-lucide="user" class="w-3 h-3 text-purple-600"></i>
                                <span>${escapeHtml(task.assigned_to_name)}</span>
                            </strong>
                        </div>
                        <div>
                            <span class="text-slate-400 block text-[10px]">مرسل الطلب:</span>
                            <span class="text-slate-700 font-semibold block mt-0.5">${escapeHtml(task.created_by_name || 'الفريق')}</span>
                        </div>
                    </div>

                    <div class="flex items-center justify-between text-[11px] text-slate-600">
                        <span class="flex items-center gap-1 font-bold text-terracotta-700">
                            <i data-lucide="calendar" class="w-3.5 h-3.5"></i>
                            <span>موعد التسليم: ${task.due_date}</span>
                        </span>
                        ${task.due_time ? `<span class="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md text-[10px] font-semibold">${escapeHtml(task.due_time)}</span>` : ''}
                    </div>

                    <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5 text-xs">
                        <div class="flex items-center gap-1.5 flex-1">
                            ${task.status === 'pending' ? `
                                <button onclick="updateCreativeTaskStatus(${task.id}, 'in_progress')" class="flex-1 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer">
                                    <i data-lucide="play" class="w-3 h-3"></i>
                                    <span>بدء التنفيذ</span>
                                </button>
                            ` : ''}
                            ${task.status === 'in_progress' ? `
                                <button onclick="updateCreativeTaskStatus(${task.id}, 'completed')" class="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 shadow-xs cursor-pointer">
                                    <i data-lucide="check" class="w-3.5 h-3.5"></i>
                                    <span>إكمال المهمة ✅</span>
                                </button>
                            ` : ''}
                            ${task.status === 'completed' ? `
                                <span class="flex-1 text-[11px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 py-1.5 text-center rounded-xl">
                                    مكتملة بنجاح 🎉
                                </span>
                            ` : ''}
                        </div>

                        ${waUrl ? `
                            <button onclick="window.open('${waUrl}', '_blank')" title="إرسال عبر الواتساب" class="p-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 rounded-xl transition-all cursor-pointer">
                                <i data-lucide="message-circle" class="w-4 h-4"></i>
                            </button>
                        ` : ''}

                        <button onclick="deleteCreativeTask(${task.id})" title="حذف المهمة" class="p-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 rounded-xl transition-all cursor-pointer">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                    </div>
                `;
                grid.appendChild(card);
            }
        });

        initIcons();
    } catch (err) {
        console.error("Failed to load creative tasks:", err);
    }
}

function filterCreativeTasks(status) {
    activeCreativeTaskFilter = status;
    document.querySelectorAll('.crt-filter-btn').forEach(btn => {
        if (btn.getAttribute('data-status') === status) {
            btn.className = 'crt-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-bold bg-purple-700 text-white shadow-xs';
        } else {
            btn.className = 'crt-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200';
        }
    });
    loadCreativeTasks();
}

async function openNewCreativeTaskModal() {
    openModal('modal-new-creative-task');

    // Default due date = tomorrow
    const dateInput = document.getElementById('crt-due-date-input');
    if (dateInput) {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        dateInput.value = getLocalDateString(tomorrow);
    }
    const detailsInput = document.getElementById('crt-details-input');
    if (detailsInput) detailsInput.value = '';
    const timeInput = document.getElementById('crt-due-time-input');
    if (timeInput) timeInput.value = '';
    const notesInput = document.getElementById('crt-notes-input');
    if (notesInput) notesInput.value = '';

    initIcons();

    const select = document.getElementById('crt-assigned-to-select');
    if (select) {
        select.innerHTML = '<option value="">جاري تحميل أعضاء الفريق...</option>';
        try {
            const res = await fetch('/api/employees');
            const employees = await res.json();
            if (Array.isArray(employees) && employees.length > 0) {
                select.innerHTML = '<option value="">-- اختر الموظف المُسند إليه الطلب --</option>';
                employees.forEach(e => {
                    select.innerHTML += `<option value="${e.id}">${e.name} (${e.specialty || e.role})</option>`;
                });
            } else {
                select.innerHTML = `
                    <option value="">-- اختر الموظف المُسند إليه الطلب --</option>
                    <option value="1">ياسر (المدير العام)</option>
                    <option value="2">فيصل (مدير تشغيلي)</option>
                    <option value="3">نادر (مدير فرع)</option>
                    <option value="4">عمر (منسق ورد)</option>
                    <option value="5">ريكو (منسق ورد)</option>
                `;
            }
        } catch (e) {
            console.error("Failed to load employees for task modal:", e);
            select.innerHTML = `
                <option value="">-- اختر الموظف المُسند إليه الطلب --</option>
                <option value="1">ياسر (المدير العام)</option>
                <option value="2">فيصل (مدير تشغيلي)</option>
                <option value="3">نادر (مدير فرع)</option>
                <option value="4">عمر (منسق ورد)</option>
                <option value="5">ريكو (منسق ورد)</option>
            `;
        }
    }
}

async function handleCreateCreativeTask(event) {
    event.preventDefault();
    const assignedToId = parseInt(document.getElementById('crt-assigned-to-select').value);
    const details = document.getElementById('crt-details-input').value.trim();
    const dueDate = document.getElementById('crt-due-date-input').value;
    const dueTime = document.getElementById('crt-due-time-input').value.trim();
    const notes = document.getElementById('crt-notes-input').value.trim();

    if (!assignedToId) {
        alert("يرجى اختيار الموظف المُسند إليه الطلب.");
        return;
    }
    if (!details) {
        alert("يرجى كتابة تفاصيل الطلب الإبداعي.");
        return;
    }
    if (!dueDate) {
        alert("يرجى تحديد موعد التسليم.");
        return;
    }

    const payload = {
        assigned_to_id: assignedToId,
        details: details,
        due_date: dueDate,
        due_time: dueTime || null,
        notes: notes || null,
        created_by_name: currentUser ? currentUser.name : "عضو الفريق",
        created_by_id: currentUser ? currentUser.id : null
    };

    try {
        const res = await fetch('/api/creative-tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-new-creative-task');
            loadCreativeTasks();
            if (data.wa_url && confirm(`✓ ${data.message}\n\nهل ترغب في فتح محادثة الواتساب لإرسال تفاصيل المهمة إلى (${data.assignee_name}) مباشرة الآن؟`)) {
                window.open(data.wa_url, '_blank');
            } else {
                alert(`✓ ${data.message}`);
            }
        } else {
            alert(data.detail || "حدث خطأ أثناء حفظ المهمة الإبداعية.");
        }
    } catch (err) {
        console.error("Create creative task failed:", err);
        alert("حدث خطأ أثناء إرسال المهمة.");
    }
}

async function updateCreativeTaskStatus(taskId, newStatus) {
    try {
        const res = await fetch(`/api/creative-tasks/${taskId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });
        const data = await res.json();
        if (data.success) {
            loadCreativeTasks();
        } else {
            alert(data.detail || "حدث خطأ أثناء تحديث الحالة.");
        }
    } catch (err) {
        console.error("Update task status failed:", err);
    }
}

async function deleteCreativeTask(taskId) {
    if (!confirm("هل أنت متأكد من حذف هذه المهمة الإبداعية؟")) return;
    try {
        const res = await fetch(`/api/creative-tasks/${taskId}`, {
            method: 'DELETE'
        });
        const data = await res.json();
        if (data.success) {
            loadCreativeTasks();
        }
    } catch (err) {
        console.error("Delete task failed:", err);
    }
}



// ==========================================
// EMPLOYEE MONTHLY TARGETS (أهداف الشهر ومؤشرات الأداء)
// ==========================================
let allTargetEmployees = [];

async function loadMonthlyTargets() {
    const monthInput = document.getElementById('filter-target-month');
    const empSelect = document.getElementById('filter-target-employee');

    // Default month to current year-month if not set
    if (monthInput && !monthInput.value) {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        monthInput.value = `${y}-${m}`;
    }

    const month = monthInput ? monthInput.value : '';
    let empId = empSelect ? empSelect.value : 'all';

    // If logged in as florist, show their target or auto-select their employee id
    if (currentUser && currentUser.role === 'florist' && currentUser.id) {
        empId = currentUser.id;
        if (empSelect) {
            empSelect.value = currentUser.id;
        }
    }

    // Role-based visibility for target creation button
    const btnAdd = document.getElementById('btn-open-target-modal');
    if (btnAdd) {
        const isManager = isManagerRole(currentUser ? currentUser.role : null);
        if (isManager) {
            btnAdd.classList.remove('hidden');
        } else {
            btnAdd.classList.add('hidden');
        }
    }

    // Load employee list for dropdown if not already loaded
    if (allTargetEmployees.length === 0) {
        await loadTargetEmployeesList();
    }

    try {
        let url = `/api/monthly-targets?month=${encodeURIComponent(month)}`;
        if (empId && empId !== 'all') {
            url += `&employee_id=${encodeURIComponent(empId)}`;
        }

        const res = await fetch(url);
        const data = await res.json();

        // Update Stats
        const stats = data.stats || {};
        const totalTargetsEl = document.getElementById('stat-total-targets');
        const inProgressEl = document.getElementById('stat-inprogress-targets');
        const completedEl = document.getElementById('stat-completed-targets');
        const reviewedEl = document.getElementById('stat-reviewed-targets');

        if (totalTargetsEl) totalTargetsEl.textContent = stats.total_tasks || 0;
        if (inProgressEl) inProgressEl.textContent = stats.in_progress || 0;
        if (completedEl) completedEl.textContent = stats.completed || 0;
        if (reviewedEl) reviewedEl.textContent = stats.reviewed || 0;

        // Render Targets
        renderMonthlyTargetCards(data.targets || []);
    } catch (err) {
        console.error("Error loading monthly targets:", err);
    }
}

async function loadTargetEmployeesList() {
    try {
        const res = await fetch('/api/monthly-targets/employees');
        const data = await res.json();
        allTargetEmployees = data.employees || [];

        // Populate filter dropdown
        const filterEmp = document.getElementById('filter-target-employee');
        if (filterEmp) {
            const currentVal = filterEmp.value;
            filterEmp.innerHTML = '<option value="all">كل الموظفين 👥</option>';
            allTargetEmployees.forEach(emp => {
                const opt = document.createElement('option');
                opt.value = emp.id;
                opt.textContent = `${emp.name} (${translateRole(emp.role)})`;
                filterEmp.appendChild(opt);
            });
            if (currentVal) filterEmp.value = currentVal;
        }

        // Populate modal dropdown
        const formEmp = document.getElementById('target-form-employee');
        if (formEmp) {
            formEmp.innerHTML = '<option value="">اختر الموظف...</option>';
            allTargetEmployees.forEach(emp => {
                const opt = document.createElement('option');
                opt.value = emp.id;
                opt.textContent = `${emp.name} (${translateRole(emp.role)})`;
                formEmp.appendChild(opt);
            });
        }
    } catch (err) {
        console.error("Error loading employees list:", err);
    }
}

function translateRole(r) {
    const roles = {
        florist: 'منسق ورد 🌸',
        general_manager: 'المدير العام 👑',
        operations_manager: 'مدير تشغيلي 👑',
        branch_manager: 'مدير فرع',
        admin: 'إدارة'
    };
    return roles[r] || r || 'موظف';
}

function renderMonthlyTargetCards(targets) {
    const container = document.getElementById('targets-list-container');
    const emptyState = document.getElementById('targets-empty-state');
    if (!container) return;

    container.innerHTML = '';
    if (!targets || targets.length === 0) {
        if (emptyState) emptyState.classList.remove('hidden');
        return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    const isManager = isManagerRole(currentUser ? currentUser.role : null);

    targets.forEach(t => {
        const card = document.createElement('div');
        card.className = "bg-white rounded-3xl p-5 md:p-6 border border-cream-200/90 shadow-sm hover:shadow-md transition-all space-y-4 relative overflow-hidden";

        // Status badge
        let statusBadge = '';
        if (t.status === 'completed' || t.status === 'achieved') {
            statusBadge = '<span class="text-xs font-black px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">✅ تم الإنجاز</span>';
        } else if (t.status === 'reviewed') {
            statusBadge = '<span class="text-xs font-black px-2.5 py-1 rounded-xl bg-purple-100 text-purple-800 border border-purple-200 flex items-center gap-1">👑 معتمد ومقيم</span>';
        } else {
            statusBadge = '<span class="text-xs font-black px-2.5 py-1 rounded-xl bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">⏳ قيد التنفيذ</span>';
        }

        // Star rating HTML
        let starsHtml = '';
        if (t.rating && t.rating > 0) {
            starsHtml = '⭐'.repeat(Math.min(5, t.rating));
        }

        // Action button for Employee (Toggle completion)
        let toggleCompleteBtn = '';
        if (t.status !== 'completed' && t.status !== 'achieved' && t.status !== 'reviewed') {
            toggleCompleteBtn = `
                <button onclick="toggleMonthlyTaskStatus(${t.id}, 'completed')" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer">
                    <i data-lucide="check-check" class="w-4 h-4"></i>
                    <span>أكدت إنجاز المهام المطلوبة ✅</span>
                </button>
            `;
        } else {
            toggleCompleteBtn = `
                <button onclick="toggleMonthlyTaskStatus(${t.id}, 'in_progress')" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs border border-slate-200 flex items-center gap-1 transition-all cursor-pointer">
                    <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>
                    <span>إعادة إلى قيد التنفيذ ⏳</span>
                </button>
            `;
        }

        // Manager action buttons (Edit, Evaluate, Delete)
        let actionsHtml = '';
        if (isManager) {
            actionsHtml = `
                <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <div class="flex items-center gap-2">
                        ${toggleCompleteBtn}
                    </div>
                    <div class="flex items-center gap-2">
                        <button onclick="openEvaluateTargetModal(${t.id}, '${escapeHtml(t.employee_name)}', '${t.status}', ${t.rating || 0}, '${escapeHtml(t.manager_feedback || '')}')" class="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold text-xs border border-amber-200 flex items-center gap-1 transition-all cursor-pointer">
                            <span>⭐ تقييم الإنجاز</span>
                        </button>
                        <button onclick="openMonthlyTargetModal(${t.id})" class="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-200 flex items-center gap-1 transition-all cursor-pointer">
                            <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                            <span>تعديل</span>
                        </button>
                        <button onclick="deleteMonthlyTarget(${t.id}, '${escapeHtml(t.employee_name)}')" class="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs border border-rose-200 transition-all cursor-pointer" title="حذف المهمة">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                    </div>
                </div>
            `;
        } else {
            actionsHtml = `
                <div class="flex items-center justify-end pt-3 border-t border-slate-100">
                    ${toggleCompleteBtn}
                </div>
            `;
        }

        card.innerHTML = `
            <!-- Card Header: Employee Info + Status -->
            <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-700 to-teal-600 text-white flex items-center justify-center font-black text-sm shadow-sm">
                        ${(t.employee_name || 'م').charAt(0)}
                    </div>
                    <div>
                        <h4 class="font-black text-slate-900 text-sm sm:text-base flex items-center gap-2">
                            <span>${escapeHtml(t.employee_name)}</span>
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">${translateRole(t.employee_role)}</span>
                        </h4>
                        <div class="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                            <span class="font-mono font-bold text-emerald-700">شهر: ${escapeHtml(t.target_month)}</span>
                            <span>•</span>
                            <span class="text-slate-600">بواسطة: <strong class="text-amber-800">${escapeHtml(t.set_by_name || 'الإدارة')}</strong> 👑</span>
                        </div>
                    </div>
                </div>
                <div>
                    ${statusBadge}
                </div>
            </div>

            <!-- Task / Goal Title -->
            <div class="bg-emerald-50/60 rounded-2xl p-3 border border-emerald-100 text-xs font-black text-emerald-950 flex items-center gap-2">
                <i data-lucide="target" class="w-4 h-4 text-emerald-600 shrink-0"></i>
                <span>${escapeHtml(t.target_title)}</span>
            </div>

            <!-- Written Tasks Section (نص المهام والأهداف المكتوبة بالتفصيل) -->
            <div class="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 space-y-2">
                <div class="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                    <i data-lucide="list-checks" class="w-4 h-4 text-emerald-600"></i>
                    <span>المهام والأهداف المحددة للشهر:</span>
                </div>
                <div class="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed whitespace-pre-line">
${escapeHtml(t.description || 'لم يتم كتابة تفاصيل إضافية')}
                </div>
            </div>

            <!-- Special Instructions -->
            ${t.special_instructions ? `
                <div class="p-3 rounded-2xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900 flex items-start gap-2">
                    <span class="text-sm">📌</span>
                    <div>
                        <strong class="font-bold">توجيهات وملاحظات المدير:</strong> ${escapeHtml(t.special_instructions)}
                    </div>
                </div>
            ` : ''}

            <!-- Manager Feedback & Rating -->
            ${(t.manager_feedback || starsHtml) ? `
                <div class="p-3.5 rounded-2xl bg-purple-50/80 border border-purple-200/80 text-xs text-purple-950 space-y-1.5">
                    <div class="flex items-center justify-between">
                        <span class="font-bold text-[11px] text-purple-800">تقييم المدير (فيصل / ياسر):</span>
                        <span class="text-sm">${starsHtml}</span>
                    </div>
                    ${t.manager_feedback ? `<p class="text-slate-700 font-medium leading-relaxed">${escapeHtml(t.manager_feedback)}</p>` : ''}
                </div>
            ` : ''}

            <!-- Actions Footer -->
            ${actionsHtml}
        `;

        container.appendChild(card);
    });

    initIcons();
}

function openMonthlyTargetModal(targetId = null) {
    const modal = document.getElementById('modal-monthly-target');
    const titleEl = document.getElementById('modal-target-title');
    const idInput = document.getElementById('editing-target-id');
    const empSelect = document.getElementById('target-form-employee');
    const monthInput = document.getElementById('target-form-month');
    const managerSelect = document.getElementById('target-form-manager');
    const titleInput = document.getElementById('target-form-title');
    const descInput = document.getElementById('target-form-description');
    const instInput = document.getElementById('target-form-instructions');

    if (!modal) return;

    if (!allTargetEmployees || allTargetEmployees.length === 0) {
        loadTargetEmployeesList();
    }

    if (idInput) idInput.value = targetId || '';

    // Set default month
    const filterMonth = document.getElementById('filter-target-month');
    if (monthInput) {
        monthInput.value = (filterMonth && filterMonth.value) ? filterMonth.value : new Date().toISOString().slice(0, 7);
    }

    // Set default manager based on logged in user
    if (managerSelect && currentUser) {
        if (currentUser.name && currentUser.name.includes('ياسر')) {
            managerSelect.value = 'ياسر (المدير العام)';
        } else if (currentUser.name && currentUser.name.includes('فيصل')) {
            managerSelect.value = 'فيصل (مدير تشغيلي)';
        }
    }

    if (!targetId) {
        if (titleEl) titleEl.textContent = 'إسناد مهام وأهداف الشهر للموظف 📝';
        if (empSelect) empSelect.value = '';
        if (titleInput) titleInput.value = '';
        if (descInput) descInput.value = '';
        if (instInput) instInput.value = '';
    } else {
        if (titleEl) titleEl.textContent = 'تعديل مهام وأهداف الشهر ✏️';
    }

    openModal('modal-monthly-target');
}

async function handleMonthlyTargetSubmit(e) {
    e.preventDefault();

    const idInput = document.getElementById('editing-target-id');
    const targetId = idInput ? idInput.value : '';
    const empSelect = document.getElementById('target-form-employee');
    const monthInput = document.getElementById('target-form-month');
    const managerSelect = document.getElementById('target-form-manager');
    const titleInput = document.getElementById('target-form-title');
    const descInput = document.getElementById('target-form-description');
    const instInput = document.getElementById('target-form-instructions');

    const payload = {
        employee_id: parseInt(empSelect.value),
        target_month: monthInput.value,
        target_title: titleInput.value.trim(),
        description: descInput ? descInput.value.trim() : '',
        special_instructions: instInput ? instInput.value.trim() : '',
        set_by_name: managerSelect ? managerSelect.value : 'فيصل (مدير تشغيلي)',
        set_by_role: (managerSelect && managerSelect.value.includes('ياسر')) ? 'general_manager' : 'operations_manager',
        set_by_id: currentUser ? currentUser.id : null
    };

    try {
        let res;
        if (targetId) {
            res = await fetch(`/api/monthly-targets/${targetId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        } else {
            res = await fetch('/api/monthly-targets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        }

        const data = await res.json();
        if (data.success) {
            alert(data.message || "تم حفظ وإسناد المهام بنجاح 📝✅");
            closeModal('modal-monthly-target');
            loadMonthlyTargets();
        } else {
            alert(data.detail || "تعذر حفظ المهام");
        }
    } catch (err) {
        console.error("Save target error:", err);
        alert("حدث خطأ أثناء حفظ المهمة");
    }
}

async function toggleMonthlyTaskStatus(targetId, newStatus) {
    try {
        const res = await fetch(`/api/monthly-targets/${targetId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });
        const data = await res.json();
        if (data.success) {
            loadMonthlyTargets();
        } else {
            alert(data.detail || "تعذر تحديث حالة المهمة");
        }
    } catch (err) {
        console.error("Toggle task error:", err);
        alert("حدث خطأ أثناء تحديث حالة المهمة");
    }
}

async function deleteMonthlyTarget(targetId, empName) {
    if (!confirm(`هل أنت متأكد من حذف هذه المهمة الخاصة بالموظف (${empName})؟`)) {
        return;
    }
    try {
        const res = await fetch(`/api/monthly-targets/${targetId}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.success) {
            loadMonthlyTargets();
        } else {
            alert(data.detail || "تعذر حذف المهمة");
        }
    } catch (err) {
        console.error("Delete target error:", err);
        alert("حدث خطأ أثناء حذف المهمة");
    }
}

function openEvaluateTargetModal(targetId, empName, status, rating, feedback) {
    const modal = document.getElementById('modal-evaluate-target');
    const idInput = document.getElementById('eval-target-id');
    const nameEl = document.getElementById('eval-target-emp-name');
    const statusSelect = document.getElementById('eval-target-status');
    const ratingSelect = document.getElementById('eval-target-rating');
    const feedbackText = document.getElementById('eval-target-feedback');

    if (!modal) return;

    if (idInput) idInput.value = targetId;
    if (nameEl) nameEl.textContent = `الموظف: ${empName}`;
    if (statusSelect) statusSelect.value = status || 'in_progress';
    if (ratingSelect) ratingSelect.value = rating || 5;
    if (feedbackText) feedbackText.value = feedback || '';

    openModal('modal-evaluate-target');
}

async function handleTargetEvaluationSubmit(e) {
    e.preventDefault();

    const idInput = document.getElementById('eval-target-id');
    const targetId = idInput ? idInput.value : '';
    const statusSelect = document.getElementById('eval-target-status');
    const ratingSelect = document.getElementById('eval-target-rating');
    const feedbackText = document.getElementById('eval-target-feedback');

    if (!targetId) return;

    const payload = {
        status: statusSelect ? statusSelect.value : 'in_progress',
        rating: parseInt(ratingSelect.value) || 5,
        manager_feedback: feedbackText ? feedbackText.value.trim() : ''
    };

    try {
        const res = await fetch(`/api/monthly-targets/${targetId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            closeModal('modal-evaluate-target');
            loadMonthlyTargets();
        } else {
            alert(data.detail || "تعذر حفظ التقييم");
        }
    } catch (err) {
        console.error("Save evaluation error:", err);
        alert("حدث خطأ أثناء حفظ التقييم");
    }
}

window.loadMonthlyTargets = loadMonthlyTargets;
window.openMonthlyTargetModal = openMonthlyTargetModal;
window.handleMonthlyTargetSubmit = handleMonthlyTargetSubmit;
window.toggleMonthlyTaskStatus = toggleMonthlyTaskStatus;
window.deleteMonthlyTarget = deleteMonthlyTarget;
window.openEvaluateTargetModal = openEvaluateTargetModal;
window.handleTargetEvaluationSubmit = handleTargetEvaluationSubmit;

// ==========================================
// EMPLOYEE EVALUATIONS & FLORIST PERFORMANCE (تقييم وأداء المنسقين والطلبات)
// ==========================================
let allEvaluationRecords = [];

async function loadEmployeeEvaluations() {
    const monthSelect = document.getElementById('filter-eval-month');
    const selectedMonth = monthSelect ? monthSelect.value : '2026-11';

    try {
        const url = `/api/evaluations?month=${encodeURIComponent(selectedMonth)}`;
        const res = await fetch(url);
        const data = await res.json();

        if (data.success) {
            allEvaluationRecords = data.evaluations || [];

            // 1. Populate summary stats
            const stats = data.stats || {};
            const totalOrdersEl = document.getElementById('eval-stat-total-orders');
            const totalSalesEl = document.getElementById('eval-stat-total-sales');
            const topFloristEl = document.getElementById('eval-stat-top-florist');
            const topSalesEl = document.getElementById('eval-stat-top-sales');

            if (totalOrdersEl) totalOrdersEl.textContent = `${stats.total_orders_all || 0} طلب / باقة`;
            if (totalSalesEl) totalSalesEl.textContent = `${Number(stats.total_sales_all || 0).toLocaleString()} ر.س`;
            if (topFloristEl) {
                topFloristEl.textContent = stats.top_florist_name && stats.top_florist_name !== '—'
                    ? `${stats.top_florist_name} (${stats.top_florist_orders} طلب)`
                    : '—';
            }
            if (topSalesEl) {
                topSalesEl.textContent = stats.top_sales_florist_name && stats.top_sales_florist_name !== '—'
                    ? `${stats.top_sales_florist_name} (${Number(stats.top_sales_amount || 0).toLocaleString()} ر.س)`
                    : '—';
            }

            // 2. Render cards
            renderEvaluationsCards(allEvaluationRecords);
        }
    } catch (err) {
        console.error("Load evaluations error:", err);
    }
}

function renderEvaluationsCards(evaluations) {
    const container = document.getElementById('evaluations-cards-container');
    const emptyState = document.getElementById('evaluations-empty-state');
    if (!container) return;

    if (!evaluations || evaluations.length === 0) {
        container.innerHTML = '';
        if (emptyState) emptyState.classList.remove('hidden');
        return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    const monthSelect = document.getElementById('filter-eval-month');
    const selectedMonth = monthSelect ? monthSelect.value : '2026-11';
    const monthLabel = selectedMonth === 'all' ? 'كافة الفترات' : `شهر ${selectedMonth}`;

    // Separate into florists (coordinators) and other employees
    const florists = evaluations.filter(e => e.employee_role === 'florist');
    const others = evaluations.filter(e => e.employee_role !== 'florist');
    const sortedList = [...florists, ...others];

    let html = '';

    sortedList.forEach((emp) => {
        const isFlorist = emp.employee_role === 'florist';
        const starsCount = emp.rating || 5;
        const starsHtml = '⭐'.repeat(starsCount);
        const scorePct = emp.score || 95;

        // Status badge
        const isDuty = emp.employee_status === 'on_duty';
        const statusBadge = isDuty 
            ? '<span class="text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>في المحل (دوام)</span>'
            : '<span class="text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full">في إجازة 🌴</span>';

        const roleBadge = isFlorist
            ? '<span class="text-[11px] font-black bg-pink-100 text-pink-800 border border-pink-200 px-2.5 py-0.5 rounded-full">منسق ورد رئيسي 🌸</span>'
            : `<span class="text-[11px] font-bold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full">${emp.employee_role}</span>`;

        // Card Border highlight
        const borderClass = isFlorist 
            ? 'border-2 border-amber-300/90 hover:border-amber-400 bg-white shadow-md' 
            : 'border border-slate-200 bg-white/90 shadow-xs';

        // Tasks assigned HTML snippet
        let tasksHtml = '';
        if (emp.assigned_tasks && emp.assigned_tasks.length > 0) {
            tasksHtml = `
            <div class="mt-2.5 space-y-2">
                ${emp.assigned_tasks.map(t => `
                    <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
                        <div class="flex items-center justify-between mb-1">
                            <strong class="text-slate-900 font-bold flex items-center gap-1.5">
                                <i data-lucide="check-circle" class="w-3.5 h-3.5 text-emerald-600"></i>
                                ${t.target_title}
                            </strong>
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${t.status === 'completed' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-800 border border-amber-200'}">
                                ${t.status === 'completed' ? 'منجزة بالكامل ✅' : 'قيد التنفيذ ⏳'}
                            </span>
                        </div>
                        <p class="text-slate-700 leading-relaxed font-medium whitespace-pre-line text-[11px] bg-white p-2.5 rounded-xl border border-slate-100">
                            ${t.description || 'مهام تنسيق وباقات'}
                        </p>
                    </div>
                `).join('')}
            </div>
            `;
        } else {
            tasksHtml = `
                <div class="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-500 flex items-center justify-between">
                    <span>لم يتم كتابة مهام شهرية مسندة لهذا المنسق في ${monthLabel} بعد.</span>
                    <button onclick="switchTab('monthly-targets')" class="text-emerald-700 font-bold hover:underline cursor-pointer">
                        + كتابة مهام الشهر ✍️
                    </button>
                </div>
            `;
        }

        html += `
        <div class="rounded-3xl p-5 md:p-6 transition-all ${borderClass}">
            <!-- Top Employee Header -->
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                <div class="flex items-start gap-4">
                    <div class="w-14 h-14 rounded-2xl bg-gradient-to-br ${isFlorist ? 'from-amber-600 to-terracotta-700 text-white shadow-md shadow-amber-900/20' : 'from-slate-700 to-slate-900 text-white'} flex items-center justify-center text-xl font-black shrink-0">
                        ${isFlorist ? '🌸' : '👤'}
                    </div>
                    <div class="space-y-1">
                        <div class="flex flex-wrap items-center gap-2">
                            <h3 class="text-base md:text-lg font-black text-slate-900">${emp.employee_name}</h3>
                            ${roleBadge}
                            ${statusBadge}
                        </div>
                        <p class="text-xs text-slate-500 font-medium flex flex-wrap items-center gap-3">
                            <span>التخصص: <strong class="text-slate-700">${emp.employee_specialty}</strong></span>
                            <span>•</span>
                            <span>يوم الراحة: <strong class="text-slate-700">${emp.weekly_off_day}</strong></span>
                            <span>•</span>
                            <span class="font-mono text-slate-600">${emp.employee_phone || ''}</span>
                        </p>
                    </div>
                </div>

                <!-- Monthly Overall Evaluation Stamp -->
                <div class="flex items-center gap-3 self-end md:self-auto">
                    <div class="text-right">
                        <div class="text-amber-500 text-sm font-black flex items-center gap-1 justify-end">
                            <span>${starsHtml}</span>
                            <span class="text-xs text-slate-800 font-mono font-bold mr-1">(${emp.rating}/5)</span>
                        </div>
                        <span class="text-[11px] font-black text-emerald-800 bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full inline-block mt-0.5">
                            درجة نهاية الشهر: ${scorePct}%
                        </span>
                    </div>

                    <button onclick="openNewEvaluationModal(${emp.employee_id})" class="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-600 to-terracotta-600 hover:from-amber-700 hover:to-terracotta-700 text-white text-xs font-black shadow-md shadow-amber-900/20 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95">
                        <i data-lucide="award" class="w-4 h-4"></i>
                        <span>${emp.is_evaluated ? 'تعديل تقييم نهاية الشهر ⭐' : '✍️ تسجيل تقييم نهاية الشهر'}</span>
                    </button>
                </div>
            </div>

            <!-- Two Core Criteria Sections for the Month -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 my-5">
                <!-- 1. Orders Completed in this Month (معيار الطلبات) -->
                <div class="bg-gradient-to-br from-amber-50/90 via-cream-50 to-amber-100/50 rounded-3xl p-5 border-2 border-amber-300/80 shadow-xs space-y-3">
                    <div class="flex items-center justify-between border-b border-amber-200/80 pb-3">
                        <div class="flex items-center gap-2">
                            <span class="w-8 h-8 rounded-xl bg-amber-600 text-white flex items-center justify-center font-black text-sm shadow-xs">
                                1
                            </span>
                            <div>
                                <h4 class="text-xs sm:text-sm font-black text-amber-950">إنجاز عدد الطلبات (${monthLabel})</h4>
                                <span class="text-[10px] text-amber-800">حصر الباقات والطلبات المنفذة بواسطة المنسق</span>
                            </div>
                        </div>
                        <span class="text-xs font-black font-mono text-amber-900 bg-amber-200/80 px-2.5 py-1 rounded-xl">
                            ${emp.orders_score}/5 ⭐
                        </span>
                    </div>

                    <div class="grid grid-cols-3 gap-2 text-center pt-1">
                        <div class="bg-white/90 p-3 rounded-2xl border border-amber-200">
                            <span class="text-[10px] text-slate-500 font-bold block mb-1">الطلبات المنفذة</span>
                            <span class="text-xl sm:text-2xl font-black text-amber-950 font-mono">${emp.total_orders}</span>
                            <span class="text-[10px] text-amber-800 block">باقة / طلب</span>
                        </div>
                        <div class="bg-white/90 p-3 rounded-2xl border border-amber-200">
                            <span class="text-[10px] text-slate-500 font-bold block mb-1">إجمالي المبيعات</span>
                            <span class="text-base sm:text-lg font-black text-emerald-700 font-mono">${Number(emp.total_sales || 0).toLocaleString()}</span>
                            <span class="text-[10px] text-emerald-800 block">ر.س</span>
                        </div>
                        <div class="bg-white/90 p-3 rounded-2xl border border-amber-200">
                            <span class="text-[10px] text-slate-500 font-bold block mb-1">متوسط الطلب</span>
                            <span class="text-base sm:text-lg font-black text-slate-800 font-mono">${Number(emp.avg_order_value || 0).toLocaleString()}</span>
                            <span class="text-[10px] text-slate-600 block">ر.س</span>
                        </div>
                    </div>

                    <div class="flex items-center justify-between pt-2">
                        <span class="text-[11px] text-amber-900 font-bold">
                            ${emp.completed_orders} مكتمل ومسلّم للعميل • ${emp.in_progress_orders} جاري تجهيزه
                        </span>
                        <button onclick="toggleOrdersAccordion(${emp.employee_id})" class="text-xs font-black text-amber-800 hover:text-amber-950 underline flex items-center gap-1 cursor-pointer">
                            <span>استعراض الطلبات (${emp.orders_list.length})</span>
                            <i id="accordion-arrow-${emp.employee_id}" data-lucide="chevron-down" class="w-3.5 h-3.5 transition-transform"></i>
                        </button>
                    </div>
                </div>

                <!-- 2. Tasks Completed in this Month (معيار المهام الشهرية المكتوبة) -->
                <div class="bg-gradient-to-br from-emerald-50/90 via-cream-50 to-emerald-100/50 rounded-3xl p-5 border-2 border-emerald-300/80 shadow-xs space-y-3">
                    <div class="flex items-center justify-between border-b border-emerald-200/80 pb-3">
                        <div class="flex items-center gap-2">
                            <span class="w-8 h-8 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-black text-sm shadow-xs">
                                2
                            </span>
                            <div>
                                <h4 class="text-xs sm:text-sm font-black text-emerald-950">إنجاز المهام المطلوبة (${monthLabel})</h4>
                                <span class="text-[10px] text-emerald-800">الالتزام بالواجبات والمهام المكتوبة من الإدارة</span>
                            </div>
                        </div>
                        <span class="text-xs font-black font-mono text-emerald-900 bg-emerald-200/80 px-2.5 py-1 rounded-xl">
                            ${emp.tasks_score}/5 📝
                        </span>
                    </div>

                    <!-- Tasks Completion Badge -->
                    <div class="flex items-center justify-between bg-white/90 p-3 rounded-2xl border border-emerald-200">
                        <div class="flex items-center gap-2">
                            <i data-lucide="clipboard-check" class="w-5 h-5 text-emerald-600"></i>
                            <div>
                                <span class="text-[11px] text-slate-500 font-bold block">حالة المهام المسندة:</span>
                                <strong class="text-xs font-black text-emerald-950">${emp.tasks_status_summary}</strong>
                            </div>
                        </div>
                        <div class="text-right font-mono text-xs font-black text-slate-800">
                            ${emp.completed_tasks_count} منجز / ${emp.total_tasks_count} إجمالي
                        </div>
                    </div>

                    <!-- Tasks Preview -->
                    ${tasksHtml}
                </div>
            </div>

            <!-- 3. Quality & Evaluation Decision Box -->
            <div class="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                <div class="flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-3">
                        <span class="font-bold text-slate-800">معايير التقييم:</span>
                        <span class="bg-white px-2.5 py-1 rounded-xl border border-slate-200 font-bold text-purple-900">الجودة: ${emp.quality_score}/5 ⭐</span>
                        <span class="bg-white px-2.5 py-1 rounded-xl border border-slate-200 font-bold text-amber-900">السرعة: ${emp.speed_score}/5 ⚡</span>
                        <span class="bg-white px-2.5 py-1 rounded-xl border border-slate-200 font-bold text-blue-900">الانضباط: ${emp.discipline_score}/5 ⏰</span>
                        ${emp.bonus_recommendation ? `<span class="bg-amber-100 text-amber-900 border border-amber-300 font-black px-2.5 py-1 rounded-xl">🎁 ${emp.bonus_recommendation}</span>` : ''}
                    </div>

                    ${emp.manager_feedback ? `
                        <p class="text-slate-700 font-medium leading-relaxed pt-1">
                            <strong>ملاحظات المدير (${emp.evaluator_name || 'الإدارة'}):</strong> «${emp.manager_feedback}»
                            ${emp.evaluated_at ? `<span class="text-slate-400 font-mono mr-1">(${emp.evaluated_at})</span>` : ''}
                        </p>
                    ` : '<p class="text-slate-400 pt-1">لم يتم تسجيل ملاحظات نهاية الشهر بعد.</p>'}
                </div>

                <button onclick="openNewEvaluationModal(${emp.employee_id})" class="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold text-xs shadow-2xs transition-all cursor-pointer whitespace-nowrap self-end md:self-auto">
                    تعديل التقييم ✍️
                </button>
            </div>

            <!-- Collapsible Orders Table (Accordion) -->
            <div id="orders-accordion-${emp.employee_id}" class="hidden mt-4 pt-4 border-t border-dashed border-slate-200 animate-fade-in">
                ${renderCoordinatorOrdersTable(emp.orders_list, emp.employee_name)}
            </div>
        </div>
        `;
    });

    container.innerHTML = html;
    initIcons();
}

function renderCoordinatorOrdersTable(orders, coordinatorName) {
    if (!orders || orders.length === 0) {
        return `
            <div class="p-6 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-500">
                لا توجد طلبات مسجلة باسم المنسق (${coordinatorName}) في هذه الفترة.
            </div>
        `;
    }

    let rowsHtml = '';
    orders.forEach(order => {
        const isDelivered = order.status === 'delivered';
        const statusBadge = isDelivered
            ? '<span class="text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full">تم التوصيل ✅</span>'
            : `<span class="text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">${order.status}</span>`;

        rowsHtml += `
            <tr class="hover:bg-amber-50/30 border-b border-slate-100 transition-colors text-xs">
                <td class="p-3 font-mono font-black text-amber-700">
                    <button onclick="openOrderDetailModal(${order.id})" class="hover:underline flex items-center gap-1 cursor-pointer">
                        <i data-lucide="external-link" class="w-3.5 h-3.5 text-amber-600"></i>
                        <span>${order.order_number}</span>
                    </button>
                </td>
                <td class="p-3 font-bold text-slate-800">${order.customer_name || 'عميل نبت'}</td>
                <td class="p-3 text-slate-600 font-mono">${order.delivery_date || '—'} ${order.delivery_time_slot || ''}</td>
                <td class="p-3 font-mono font-black text-emerald-700">${Number(order.total_amount || 0).toLocaleString()} ر.س</td>
                <td class="p-3">${statusBadge}</td>
                <td class="p-3 text-slate-500 max-w-xs truncate">${order.flower_colors || order.notes || '—'}</td>
            </tr>
        `;
    });

    return `
        <div class="overflow-x-auto rounded-2xl border border-slate-200 shadow-2xs">
            <table class="w-full text-right bg-white">
                <thead class="bg-slate-50 border-b border-slate-200 text-slate-700 text-[11px] font-black">
                    <tr>
                        <th class="p-3">رقم الطلب</th>
                        <th class="p-3">العميل</th>
                        <th class="p-3">تاريخ ووقت التوصيل</th>
                        <th class="p-3">المبلغ (ر.س)</th>
                        <th class="p-3">حالة الطلب</th>
                        <th class="p-3">التفاصيل / الألوان</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                    ${rowsHtml}
                </tbody>
            </table>
        </div>
    `;
}

function toggleOrdersAccordion(employeeId) {
    const el = document.getElementById(`orders-accordion-${employeeId}`);
    const arrow = document.getElementById(`accordion-arrow-${employeeId}`);
    if (!el) return;

    if (el.classList.contains('hidden')) {
        el.classList.remove('hidden');
        if (arrow) arrow.style.transform = 'rotate(180deg)';
    } else {
        el.classList.add('hidden');
        if (arrow) arrow.style.transform = 'rotate(0deg)';
    }
}

function openNewEvaluationModal(defaultEmployeeId = null) {
    const empSelect = document.getElementById('eval-form-employee');
    const monthInput = document.getElementById('eval-form-month');
    const monthFilter = document.getElementById('filter-eval-month');

    // Populate employees select
    if (empSelect) {
        empSelect.innerHTML = '';
        allEvaluationRecords.forEach(emp => {
            const opt = document.createElement('option');
            opt.value = emp.employee_id;
            opt.textContent = `${emp.employee_name} (${emp.employee_role === 'florist' ? 'منسق ورد 🌸' : emp.employee_role})`;
            if (defaultEmployeeId && emp.employee_id == defaultEmployeeId) {
                opt.selected = true;
            }
            empSelect.appendChild(opt);
        });
    }

    // Default month from filter or current date
    if (monthInput) {
        if (monthFilter && monthFilter.value && monthFilter.value !== 'all') {
            monthInput.value = monthFilter.value;
        } else {
            const now = new Date();
            const y = now.getFullYear();
            const m = String(now.getMonth() + 1).padStart(2, '0');
            monthInput.value = `${y}-${m}`;
        }
    }

    // Pre-populate values
    handleEvalEmployeeChange();

    const modal = document.getElementById('modal-employee-evaluation');
    if (modal) modal.classList.remove('hidden');
    initIcons();
}

function handleEvalEmployeeChange() {
    const empSelect = document.getElementById('eval-form-employee');
    const previewEl = document.getElementById('eval-form-summary-preview');
    if (!empSelect || !previewEl) return;

    const empId = parseInt(empSelect.value);
    const target = allEvaluationRecords.find(e => e.employee_id == empId);

    if (target) {
        previewEl.innerHTML = `
            <div class="flex items-center justify-between">
                <span>إنجاز المنسق (${target.employee_name}) للشهر:</span>
                <strong class="font-mono text-amber-950">${target.total_orders} طلب • ${Number(target.total_sales || 0).toLocaleString()} ر.س</strong>
            </div>
            <div class="text-[11px] text-emerald-800 font-semibold">
                حالة المهام المكتوبة: ${target.tasks_status_summary} (${target.completed_tasks_count} منجز من ${target.total_tasks_count})
            </div>
        `;

        // Pre-populate fields
        const ratingSelect = document.getElementById('eval-form-rating');
        const scoreInput = document.getElementById('eval-form-score');
        const ordersScore = document.getElementById('eval-form-orders-score');
        const tasksScore = document.getElementById('eval-form-tasks-score');
        const qualitySelect = document.getElementById('eval-form-quality');
        const speedSelect = document.getElementById('eval-form-speed');
        const discSelect = document.getElementById('eval-form-discipline');
        const bonusInput = document.getElementById('eval-form-bonus');
        const feedbackInput = document.getElementById('eval-form-feedback');

        if (ratingSelect) ratingSelect.value = target.rating || 5;
        if (scoreInput) scoreInput.value = target.score || 95;
        if (ordersScore) ordersScore.value = target.orders_score || 5;
        if (tasksScore) tasksScore.value = target.tasks_score || 5;
        if (qualitySelect) qualitySelect.value = target.quality_score || 5;
        if (speedSelect) speedSelect.value = target.speed_score || 5;
        if (discSelect) discSelect.value = target.discipline_score || 5;
        if (bonusInput) bonusInput.value = target.bonus_recommendation || '';
        if (feedbackInput) feedbackInput.value = target.manager_feedback || '';
    } else {
        previewEl.innerHTML = 'اختر المنسق وشهر التقييم لاستعراض أدائه';
    }
}

async function handleEmployeeEvaluationSubmit(event) {
    event.preventDefault();

    const empSelect = document.getElementById('eval-form-employee');
    const monthInput = document.getElementById('eval-form-month');
    const ratingSelect = document.getElementById('eval-form-rating');
    const scoreInput = document.getElementById('eval-form-score');
    const ordersScore = document.getElementById('eval-form-orders-score');
    const tasksScore = document.getElementById('eval-form-tasks-score');
    const qualitySelect = document.getElementById('eval-form-quality');
    const speedSelect = document.getElementById('eval-form-speed');
    const discSelect = document.getElementById('eval-form-discipline');
    const bonusInput = document.getElementById('eval-form-bonus');
    const managerSelect = document.getElementById('eval-form-manager');
    const feedbackInput = document.getElementById('eval-form-feedback');

    const payload = {
        employee_id: parseInt(empSelect.value),
        eval_month: monthInput.value,
        rating: parseInt(ratingSelect.value) || 5,
        score: parseInt(scoreInput.value) || 95,
        orders_score: parseInt(ordersScore ? ordersScore.value : 5) || 5,
        tasks_score: parseInt(tasksScore ? tasksScore.value : 5) || 5,
        quality_score: parseInt(qualitySelect.value) || 5,
        speed_score: parseInt(speedSelect.value) || 5,
        discipline_score: parseInt(discSelect.value) || 5,
        bonus_recommendation: bonusInput ? bonusInput.value.trim() : null,
        evaluator_name: managerSelect ? managerSelect.value : 'فيصل (مدير تشغيلي)',
        manager_feedback: feedbackInput ? feedbackInput.value.trim() : ''
    };

    try {
        const res = await fetch('/api/evaluations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (data.success) {
            closeModal('modal-employee-evaluation');
            loadEmployeeEvaluations();
            alert("✓ تم حفظ واعتماد تقييم نهاية الشهر للمنسق بنجاح ⭐");
        } else {
            alert(data.detail || "تعذر حفظ التقييم");
        }
    } catch (err) {
        console.error("Save evaluation error:", err);
        alert("حدث خطأ أثناء حفظ التقييم");
    }
}

window.loadEmployeeEvaluations = loadEmployeeEvaluations;
window.renderEvaluationsCards = renderEvaluationsCards;
window.toggleOrdersAccordion = toggleOrdersAccordion;
window.openNewEvaluationModal = openNewEvaluationModal;
window.handleEvalEmployeeChange = handleEvalEmployeeChange;
window.handleEmployeeEvaluationSubmit = handleEmployeeEvaluationSubmit;

// ============================================================================
// 17. EMPLOYEE DAILY REPORTS LOGIC (التقارير اليومية للموظفين والمنسقين)
// ============================================================================

let cachedDailyReports = [];
let cachedDailyReportsStats = null;

async function loadDailyReports() {
    const dateInput = document.getElementById('daily-reports-filter-date');
    const employeeSelect = document.getElementById('daily-reports-filter-employee');
    const statusSelect = document.getElementById('daily-reports-filter-status');

    if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().split('T')[0];
    }

    const dateVal = dateInput ? dateInput.value : '';
    const empVal = employeeSelect ? employeeSelect.value : '';
    const statusVal = statusSelect ? statusSelect.value : 'all';

    let url = `/api/daily-reports?`;
    if (dateVal) url += `date=${encodeURIComponent(dateVal)}&`;
    else url += `date=all&`;
    if (empVal) url += `employee_id=${encodeURIComponent(empVal)}&`;
    if (statusVal && statusVal !== 'all') url += `status=${encodeURIComponent(statusVal)}&`;

    try {
        const res = await fetch(url);
        const data = await res.json();

        if (!data.success) {
            console.error("Failed to load daily reports:", data);
            return;
        }

        cachedDailyReports = data.reports || [];
        cachedDailyReportsStats = data.stats || null;

        // 1. Update Stats KPIs
        const stats = data.stats;
        if (stats) {
            const ratioEl = document.getElementById('dr-stat-submitted-ratio');
            if (ratioEl) ratioEl.textContent = `${stats.submitted_count} / ${stats.total_employees}`;

            const ordersEl = document.getElementById('dr-stat-total-orders');
            if (ordersEl) ordersEl.textContent = stats.total_orders_reported || 0;

            const pendingEl = document.getElementById('dr-stat-pending-employees');
            if (pendingEl) {
                if (stats.pending_employees && stats.pending_employees.length > 0) {
                    const names = stats.pending_employees.map(e => e.name.split(' ')[0]).join('، ');
                    pendingEl.innerHTML = `<span class="text-amber-800 font-bold">${names}</span> <span class="text-[10px] text-amber-600">(لم يسلموا بعد ⏳)</span>`;
                } else {
                    pendingEl.innerHTML = `<span class="text-emerald-700 font-bold">جميع الموظفين سلموا التقرير ✅</span>`;
                }
            }

            const reviewedEl = document.getElementById('dr-stat-reviewed-count');
            if (reviewedEl) reviewedEl.textContent = `${stats.reviewed_count} معتمد`;
        }

        // 2. Render Cards
        renderDailyReportsCards(cachedDailyReports);

        if (typeof initIcons === 'function') initIcons();
    } catch (err) {
        console.error("Error loading daily reports:", err);
    }
}

function setDailyReportsQuickDate(mode) {
    const dateInput = document.getElementById('daily-reports-filter-date');
    const btnToday = document.getElementById('btn-dr-quick-today');
    const btnYest = document.getElementById('btn-dr-quick-yesterday');
    const btnAll = document.getElementById('btn-dr-quick-all');

    [btnToday, btnYest, btnAll].forEach(b => {
        if (b) {
            b.classList.remove('bg-white', 'shadow-xs', 'text-sky-800');
            b.classList.add('text-slate-600');
        }
    });

    const now = new Date();
    if (mode === 'today') {
        if (dateInput) dateInput.value = now.toISOString().split('T')[0];
        if (btnToday) {
            btnToday.classList.add('bg-white', 'shadow-xs', 'text-sky-800');
            btnToday.classList.remove('text-slate-600');
        }
    } else if (mode === 'yesterday') {
        const yest = new Date(now);
        yest.setDate(yest.getDate() - 1);
        if (dateInput) dateInput.value = yest.toISOString().split('T')[0];
        if (btnYest) {
            btnYest.classList.add('bg-white', 'shadow-xs', 'text-sky-800');
            btnYest.classList.remove('text-slate-600');
        }
    } else if (mode === 'all') {
        if (dateInput) dateInput.value = '';
        if (btnAll) {
            btnAll.classList.add('bg-white', 'shadow-xs', 'text-sky-800');
            btnAll.classList.remove('text-slate-600');
        }
    }

    loadDailyReports();
}

function renderDailyReportsCards(reports) {
    const container = document.getElementById('daily-reports-cards-container');
    const emptyState = document.getElementById('daily-reports-empty-state');
    if (!container) return;

    if (!reports || reports.length === 0) {
        container.innerHTML = '';
        if (emptyState) emptyState.classList.remove('hidden');
        return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    const cardsHtml = reports.map(r => {
        const shiftMap = {
            unified: { label: 'وردية موحدة (1:00 ظ - 11:00 م) ⏰', bg: 'bg-sky-50 text-sky-800 border-sky-200' },
            morning: { label: 'وردية موحدة (1:00 ظ - 11:00 م) ⏰', bg: 'bg-sky-50 text-sky-800 border-sky-200' },
            evening: { label: 'وردية موحدة (1:00 ظ - 11:00 م) ⏰', bg: 'bg-sky-50 text-sky-800 border-sky-200' },
            full: { label: 'وردية موحدة (1:00 ظ - 11:00 م) ⏰', bg: 'bg-sky-50 text-sky-800 border-sky-200' }
        };
        const shiftInfo = shiftMap[r.shift_type] || shiftMap.unified;

        const isAppreciated = r.manager_status === 'appreciated';
        const isReviewed = r.manager_status === 'reviewed';

        const statusBadge = isAppreciated
            ? `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-sm shadow-amber-900/20">
                    <span>👏</span> <span>شكر وتقدير متميز</span>
               </span>`
            : (isReviewed
                ? `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
                        <i data-lucide="check-check" class="w-3.5 h-3.5 text-emerald-600"></i>
                        <span>تم الاطلاع والاعتماد</span>
                   </span>`
                : `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 animate-pulse">
                        <i data-lucide="clock" class="w-3.5 h-3.5 text-amber-600"></i>
                        <span>بانتظار مراجعة الإدارة</span>
                   </span>`);

        // Format tasks
        const tasksFormatted = (r.tasks_completed || '').split('\n').filter(line => line.trim()).map(line => {
            const cleanLine = line.replace(/^[-*•]\s*/, '');
            return `<li class="flex items-start gap-2 text-xs text-slate-800 font-medium leading-relaxed">
                <span class="text-sky-600 font-bold mt-0.5">•</span>
                <span>${escapeHtml(cleanLine)}</span>
            </li>`;
        }).join('') || `<p class="text-xs text-slate-600">${escapeHtml(r.tasks_completed || 'لا يوجد تفاصيل')}</p>`;

        const repJson = encodeURIComponent(JSON.stringify(r));

        return `
        <div class="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-sm hover:shadow-md transition-all space-y-4">
            <!-- Card Top: Employee, Shift, Status -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div class="flex items-center gap-3">
                    <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-600 to-indigo-700 text-white flex items-center justify-center font-black text-lg shadow-md shadow-sky-600/20">
                        ${(r.employee_name || 'م')[0]}
                    </div>
                    <div>
                        <div class="flex items-center gap-2">
                            <h3 class="text-base font-black text-slate-900">${escapeHtml(r.employee_name)}</h3>
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                ${escapeHtml(r.employee_specialty || r.employee_role || 'منسق')}
                            </span>
                        </div>
                        <div class="flex items-center gap-3 text-xs text-slate-500 font-mono mt-0.5">
                            <span class="flex items-center gap-1 font-bold text-sky-700">
                                <i data-lucide="calendar" class="w-3.5 h-3.5"></i>
                                <span>${r.report_date}</span>
                            </span>
                            ${r.work_hours ? `<span>• ساعات الدوام: ${escapeHtml(r.work_hours)}</span>` : ''}
                        </div>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <span class="text-xs font-bold px-3 py-1 rounded-full border ${shiftInfo.bg}">
                        ${shiftInfo.label}
                    </span>
                    ${statusBadge}
                </div>
            </div>

            <!-- Card Center: Tasks Accomplished & Orders -->
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <!-- Tasks List (2 cols) -->
                <div class="lg:col-span-2 bg-sky-50/40 rounded-2xl p-4 border border-sky-100/80 space-y-2">
                    <div class="flex items-center justify-between">
                        <span class="text-xs font-black text-sky-950 flex items-center gap-1.5">
                            <i data-lucide="check-square" class="w-4 h-4 text-sky-600"></i>
                            <span>ما تم إنجازه خلال أوقات العمل:</span>
                        </span>
                        <span class="text-[10px] bg-white px-2 py-0.5 rounded-md font-bold text-sky-700 border border-sky-200">
                            توثيق الإنجاز ✅
                        </span>
                    </div>
                    <ul class="space-y-1.5 pt-1">
                        ${tasksFormatted}
                    </ul>
                </div>

                <!-- Orders & Shift Metrics (1 col) -->
                <div class="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 flex flex-col justify-between space-y-3">
                    <div>
                        <span class="text-[11px] font-bold text-slate-500 block mb-1">الطلبات المنسقة والمنفذة اليوم</span>
                        <div class="flex items-baseline gap-2">
                            <span class="text-3xl font-black text-emerald-700 font-mono">${r.orders_count || 0}</span>
                            <span class="text-xs font-bold text-emerald-600">باقات / طلبات 🌸</span>
                        </div>
                        <p class="text-[10px] text-slate-400 mt-1">تم إنجازها وتوثيقها خلال ساعات العمل</p>
                    </div>

                    ${r.handover_notes ? `
                    <div class="pt-2 border-t border-slate-200 text-xs">
                        <span class="font-bold text-slate-700 block text-[10px] mb-0.5 flex items-center gap-1">
                            <i data-lucide="arrow-right-left" class="w-3 h-3 text-indigo-600"></i>
                            <span>تسليم الوردية:</span>
                        </span>
                        <p class="text-slate-600 text-[11px] leading-relaxed bg-white p-2 rounded-xl border border-slate-200">
                            ${escapeHtml(r.handover_notes)}
                        </p>
                    </div>
                    ` : ''}
                </div>
            </div>

            <!-- Challenges / Missing Items (if any) -->
            ${r.challenges_or_notes ? `
            <div class="bg-amber-50/60 rounded-2xl p-3 border border-amber-200/70 text-xs text-amber-900 flex items-start gap-2">
                <i data-lucide="alert-circle" class="w-4 h-4 text-amber-600 shrink-0 mt-0.5"></i>
                <div>
                    <span class="font-black text-amber-950">صعوبات أو نواقص في المحل أو الورد: </span>
                    <span class="font-medium">${escapeHtml(r.challenges_or_notes)}</span>
                </div>
            </div>
            ` : ''}

            <!-- Manager Review / Feedback Box -->
            <div class="rounded-2xl p-3.5 border ${isAppreciated ? 'bg-amber-50/80 border-amber-300' : (isReviewed ? 'bg-emerald-50/60 border-emerald-200' : 'bg-slate-50 border-slate-200')} text-xs">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-1.5">
                    <span class="font-black flex items-center gap-1.5 ${isAppreciated ? 'text-amber-950' : (isReviewed ? 'text-emerald-950' : 'text-slate-700')}">
                        <i data-lucide="crown" class="w-3.5 h-3.5 ${isAppreciated ? 'text-amber-600' : (isReviewed ? 'text-emerald-600' : 'text-slate-400')}"></i>
                        <span>مراجعة واعتماد الإدارة:</span>
                    </span>
                    ${r.reviewed_by ? `
                    <span class="text-[10px] text-slate-500 font-mono">
                        معتمد من: <strong class="text-slate-800">${escapeHtml(r.reviewed_by)}</strong> • ${r.reviewed_at ? r.reviewed_at.split(' ')[0] : ''}
                    </span>
                    ` : ''}
                </div>
                <p class="text-xs ${isAppreciated ? 'text-amber-900 font-bold' : (isReviewed ? 'text-emerald-900' : 'text-slate-500 italic')} leading-relaxed">
                    ${escapeHtml(r.manager_review || 'في انتظار اطلاع واعتماد الإدارة على تقرير اليوم.')}
                </p>
            </div>

            <!-- Card Bottom Actions -->
            <div class="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100">
                <button type="button" onclick="editDailyReportById(${r.id})" class="px-3.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer">
                    <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                    <span>تعديل التقرير</span>
                </button>
                <button type="button" onclick="openReviewDailyReportModalById(${r.id})" class="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm transition-all flex items-center gap-1.5 cursor-pointer">
                    <i data-lucide="crown" class="w-3.5 h-3.5"></i>
                    <span>${isReviewed || isAppreciated ? 'تحديث اعتماد الإدارة 👑' : 'اعتماد ورد الإدارة 👑'}</span>
                </button>
                <button type="button" onclick="deleteDailyReport(${r.id})" class="px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold transition-all cursor-pointer" title="حذف التقرير">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
            </div>
        </div>
        `;
    }).join('');

    container.innerHTML = cardsHtml;
}

function openNewDailyReportModal() {
    try {
        const editId = document.getElementById('dr-form-edit-id');
        const empInput = document.getElementById('dr-form-employee');
        const empNameEl = document.getElementById('dr-form-employee-name');
        const empAvatarEl = document.getElementById('dr-form-employee-avatar');
        const empRoleEl = document.getElementById('dr-form-employee-role');
        const dateInput = document.getElementById('dr-form-date');
        const shiftInput = document.getElementById('dr-form-shift');
        const hoursInput = document.getElementById('dr-form-hours');
        const ordersCount = document.getElementById('dr-form-orders-count');
        const tasksInput = document.getElementById('dr-form-tasks');
        const challengesInput = document.getElementById('dr-form-challenges');
        const handoverInput = document.getElementById('dr-form-handover');
        const titleEl = document.getElementById('modal-dr-title');

        if (editId) editId.value = '';
        if (titleEl) titleEl.textContent = 'كتابة التقرير اليومي للموظف ✍️';

        const todayStr = new Date().toISOString().split('T')[0];
        if (dateInput) dateInput.value = todayStr;

        // Auto-select current logged-in employee automatically
        let userObj = currentUser;
        if (!userObj && typeof localStorage !== 'undefined') {
            try { userObj = JSON.parse(localStorage.getItem('nabt_current_user') || 'null'); } catch(e){}
        }

        const empId = (userObj && userObj.id) ? userObj.id : 4;
        const empName = (userObj && userObj.name) ? userObj.name : 'عمر (منسق ورد)';
        const empRoleDesc = (userObj && userObj.role === 'florist') ? 'منسق ورد 🌸' : ((userObj && userObj.role === 'general_manager') ? 'المدير العام 👑' : 'فريق العمل');

        if (empInput) empInput.value = empId;
        if (empNameEl) empNameEl.textContent = empName;
        if (empAvatarEl) empAvatarEl.textContent = (empName || 'م').charAt(0);
        if (empRoleEl) empRoleEl.textContent = `حسابك الحالي: ${empRoleDesc} ✅`;

        if (shiftInput) shiftInput.value = 'unified';
        if (hoursInput) hoursInput.value = '10 ساعات (من 1:00 ظهراً إلى 11:00 مساءً)';
        if (ordersCount) ordersCount.value = '0';
        if (tasksInput) tasksInput.value = '';
        if (challengesInput) challengesInput.value = '';
        if (handoverInput) handoverInput.value = '';

        openModal('modal-daily-report');
        suggestDailyReportOrders();
    } catch (e) {
        console.error("openNewDailyReportModal error:", e);
        openModal('modal-daily-report');
    }
}

function editDailyReportById(reportId) {
    const rep = (cachedDailyReports || []).find(r => r.id === reportId);
    if (rep) {
        editDailyReport(rep);
    }
}

function openReviewDailyReportModalById(reportId) {
    const rep = (cachedDailyReports || []).find(r => r.id === reportId);
    if (rep) {
        openReviewDailyReportModal(rep);
    }
}

function editDailyReport(rep) {
    if (!rep) return;

    const editId = document.getElementById('dr-form-edit-id');
    const empInput = document.getElementById('dr-form-employee');
    const empNameEl = document.getElementById('dr-form-employee-name');
    const empAvatarEl = document.getElementById('dr-form-employee-avatar');
    const empRoleEl = document.getElementById('dr-form-employee-role');
    const dateInput = document.getElementById('dr-form-date');
    const shiftInput = document.getElementById('dr-form-shift');
    const hoursInput = document.getElementById('dr-form-hours');
    const ordersCount = document.getElementById('dr-form-orders-count');
    const tasksInput = document.getElementById('dr-form-tasks');
    const challengesInput = document.getElementById('dr-form-challenges');
    const handoverInput = document.getElementById('dr-form-handover');
    const titleEl = document.getElementById('modal-dr-title');

    if (editId) editId.value = rep.id || '';
    if (titleEl) titleEl.textContent = `تعديل التقرير اليومي (${rep.employee_name || ''}) ✏️`;

    if (empInput) empInput.value = rep.employee_id || '';
    if (empNameEl) empNameEl.textContent = rep.employee_name || 'موظف';
    if (empAvatarEl) empAvatarEl.textContent = (rep.employee_name || 'م').charAt(0);
    if (empRoleEl) empRoleEl.textContent = 'تعديل التقرير المسجل ✏️';

    if (dateInput) dateInput.value = rep.report_date || '';
    if (shiftInput) shiftInput.value = rep.shift_type || 'unified';
    if (hoursInput) hoursInput.value = rep.work_hours || '10 ساعات (من 1:00 ظهراً إلى 11:00 مساءً)';
    if (ordersCount) ordersCount.value = rep.orders_count || 0;
    if (tasksInput) tasksInput.value = rep.tasks_completed || '';
    if (challengesInput) challengesInput.value = rep.challenges_or_notes || '';
    if (handoverInput) handoverInput.value = rep.handover_notes || '';

    openModal('modal-daily-report');
}

function handleDailyReportEmployeeChange() {
    suggestDailyReportOrders();
}

async function suggestDailyReportOrders() {
    const empSelect = document.getElementById('dr-form-employee');
    const dateInput = document.getElementById('dr-form-date');
    const ordersCount = document.getElementById('dr-form-orders-count');
    if (!empSelect || !ordersCount) return;

    const empId = empSelect.value;
    const dateVal = dateInput ? dateInput.value : '';
    if (!empId) return;

    try {
        const res = await fetch(`/api/daily-reports/suggest-orders-count?employee_id=${empId}&date=${dateVal}`);
        const data = await res.json();
        if (data.success && typeof data.suggested_orders_count === 'number') {
            ordersCount.value = data.suggested_orders_count;
        }
    } catch (e) {
        console.warn("Could not suggest orders count:", e);
    }
}

async function handleDailyReportSubmit(e) {
    e.preventDefault();

    const empSelect = document.getElementById('dr-form-employee');
    const dateInput = document.getElementById('dr-form-date');
    const shiftSelect = document.getElementById('dr-form-shift');
    const hoursInput = document.getElementById('dr-form-hours');
    const ordersCount = document.getElementById('dr-form-orders-count');
    const tasksInput = document.getElementById('dr-form-tasks');
    const challengesInput = document.getElementById('dr-form-challenges');
    const handoverInput = document.getElementById('dr-form-handover');

    const payload = {
        employee_id: parseInt(empSelect.value),
        report_date: dateInput.value,
        shift_type: shiftSelect ? shiftSelect.value : 'morning',
        work_hours: hoursInput ? hoursInput.value.trim() : null,
        tasks_completed: tasksInput ? tasksInput.value.trim() : '',
        orders_count: parseInt(ordersCount ? ordersCount.value : 0) || 0,
        challenges_or_notes: challengesInput ? challengesInput.value.trim() : null,
        handover_notes: handoverInput ? handoverInput.value.trim() : null
    };

    if (!payload.employee_id) {
        alert("يرجى اختيار الموظف كاتب التقرير");
        return;
    }
    if (!payload.tasks_completed) {
        alert("يرجى كتابة ما تم إنجازه خلال أوقات العمل");
        return;
    }

    try {
        const res = await fetch('/api/daily-reports', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (data.success) {
            closeModal('modal-daily-report');
            loadDailyReports();
            alert("✓ " + (data.message || "تم تسجيل التقرير اليومي بنجاح ✨"));
        } else {
            alert(data.detail || "تعذر حفظ التقرير اليومي");
        }
    } catch (err) {
        console.error("Submit daily report error:", err);
        alert("حدث خطأ أثناء حفظ التقرير اليومي");
    }
}

function openReviewDailyReportModal(rep) {
    if (!rep) return;

    const idInput = document.getElementById('dr-review-id');
    const infoEl = document.getElementById('dr-review-report-info');
    const statusSelect = document.getElementById('dr-review-status');
    const notesInput = document.getElementById('dr-review-notes');

    if (idInput) idInput.value = rep.id;
    if (infoEl) {
        infoEl.innerHTML = `
            <div class="flex items-center justify-between pb-1 border-b border-slate-200">
                <span class="font-black text-slate-800">${escapeHtml(rep.employee_name)}</span>
                <span class="font-mono text-slate-600 font-bold">${rep.report_date}</span>
            </div>
            <div class="text-[11px] text-slate-600 pt-1">
                <strong>الطلبات المنفذة:</strong> ${rep.orders_count || 0} طلبات • <strong>الوردية:</strong> ${rep.shift_type === 'morning' ? 'صباحية' : (rep.shift_type === 'evening' ? 'مسائية' : 'دوام كامل')}
            </div>
        `;
    }

    if (statusSelect) statusSelect.value = rep.manager_status === 'appreciated' ? 'appreciated' : 'reviewed';
    if (notesInput) notesInput.value = rep.manager_review || '';

    openModal('modal-review-daily-report');
}

async function handleDailyReportReviewSubmit(e) {
    e.preventDefault();

    const idInput = document.getElementById('dr-review-id');
    const statusSelect = document.getElementById('dr-review-status');
    const managerSelect = document.getElementById('dr-review-manager');
    const notesInput = document.getElementById('dr-review-notes');

    const reportId = idInput ? idInput.value : null;
    if (!reportId) return;

    const payload = {
        manager_status: statusSelect ? statusSelect.value : 'reviewed',
        reviewed_by: managerSelect ? managerSelect.value : 'فيصل (مدير تشغيلي)',
        manager_review: notesInput ? notesInput.value.trim() : ''
    };

    try {
        const res = await fetch(`/api/daily-reports/${reportId}/review`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (data.success) {
            closeModal('modal-review-daily-report');
            loadDailyReports();
            alert("✓ " + (data.message || "تم اعتماد التقرير اليومي بنجاح 👑"));
        } else {
            alert(data.detail || "تعذر حفظ اعتماد التقرير");
        }
    } catch (err) {
        console.error("Review daily report error:", err);
        alert("حدث خطأ أثناء اعتماد التقرير");
    }
}

async function deleteDailyReport(id) {
    if (!confirm("هل أنت متأكد من رغبتك في حذف هذا التقرير اليومي؟")) return;

    try {
        const res = await fetch(`/api/daily-reports/${id}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.success) {
            loadDailyReports();
            alert("✓ تم حذف التقرير اليومي بنجاح");
        } else {
            alert(data.detail || "تعذر حذف التقرير");
        }
    } catch (e) {
        console.error("Delete report error:", e);
        alert("حدث خطأ أثناء حذف التقرير");
    }
}

function printDailyReports() {
    window.print();
}

window.switchTab = switchTab;
window.loadDailyReports = loadDailyReports;
window.setDailyReportsQuickDate = setDailyReportsQuickDate;
window.renderDailyReportsCards = renderDailyReportsCards;
window.openNewDailyReportModal = openNewDailyReportModal;
window.editDailyReport = editDailyReport;
window.editDailyReportById = editDailyReportById;
window.openReviewDailyReportModalById = openReviewDailyReportModalById;
window.handleDailyReportEmployeeChange = handleDailyReportEmployeeChange;
window.suggestDailyReportOrders = suggestDailyReportOrders;
window.handleDailyReportSubmit = handleDailyReportSubmit;
window.openReviewDailyReportModal = openReviewDailyReportModal;
window.handleDailyReportReviewSubmit = handleDailyReportReviewSubmit;
window.deleteDailyReport = deleteDailyReport;
window.printDailyReports = printDailyReports;






