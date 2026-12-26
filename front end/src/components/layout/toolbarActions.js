

export const actionsByPage = {
    dashboard: ['editCards', 'mapScope', 'pendingToday'],
    'admin-dashboard': ['editCards', 'showCards'],
    'admin-pharmacies': ['addPharmacy', 'date'],
    'admin-medicines': ['addMedicine'],
    'admin-insurance': ['addInsurer'],
    'admin-customers': ['addCustomer'],
    'admin-reservations': ['date'],
    'admin-audit': ['date'],
    'admin-profile': ['profile', 'password'],
    today: ['pending', 'pickups', 'todayStock'],
    reservations: ['date', 'clearFilters'],
    inventory: ['addStock', 'lowStock'],
    'stock-history': ['openInventory'],
    'my-pharmacies': ['addPharmacy'],
    'managed-pharmacy': ['editPharmacy', 'myPharmacies'],
    'owner-profile': ['profile', 'password'],
};

export const actions = {
    editCards: ['تعديل البطاقات', 'Edit cards', 'edit'],
    showCards: ['إظهار بطاقة', 'Show card', 'add'],
    mapScope: ['الخريطة', 'Map', 'map'],
    pendingToday: ['حجوزات تتطلب ردًا', 'Reservations needing response', 'clock'],
    pending: ['تتطلب ردًا', 'Needs response', 'clock'],
    pickups: ['استلامات اليوم', 'Today’s pickups', 'bag'],
    todayStock: ['مشاكل المخزون', 'Stock issues', 'filter'],
    date: ['تصفية حسب التاريخ', 'Date filter', 'calendar'],
    clearFilters: ['إزالة عوامل التصفية', 'Clear filters', 'filter'],
    addMedicine: ['إضافة دواء', 'Add medicine', 'add'],
    addInsurer: ['إضافة شركة تأمين', 'Add insurance company', 'add'],
    addCustomer: ['إضافة عميل', 'Add customer', 'add'],
    addStock: ['إضافة دواء', 'Add medicine', 'add'],
    lowStock: ['مخزون منخفض', 'Low stock', 'filter'],
    openInventory: ['المخزون', 'Inventory', 'shop', 'inventory'],
    addPharmacy: ['إضافة صيدلية', 'Add pharmacy', 'add'],
    editPharmacy: ['تعديل الصيدلية', 'Edit pharmacy', 'edit'],
    myPharmacies: ['صيدلياتي', 'My pharmacies', 'store', 'my-pharmacies'],
    profile: ['تعديل الملف', 'Edit profile', 'edit'],
    password: ['تغيير كلمة السر', 'Change password', 'lock'],
};

export const icons = {
    back: 'M20 12H4m7-7-7 7 7 7',
    forward: 'M4 12h16m-7-7 7 7-7 7',
    shop: 'M3 10l2-5h14l2 5v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0v-2m0 4v6h14v-6',
    search: 'm21 21-4-4m2-6a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    menu: 'M4 6h16M4 12h16M4 18h16',
    edit: 'M4 20l4-1 11-11-3-3L5 16l-1 4Zm10-13 3 3',
    map: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-6 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
    calendar: 'M4 6h16v14H4zM8 3v5m8-5v5M4 10h16',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
    bag: 'M5 8h14l1 12H4L5 8Zm4 0V6a3 3 0 0 1 6 0v2',
    filter: 'M4 7h16M7 12h10m-7 5h4',
    add: 'M5 12h14m-7-7v14',
    store: 'M3 10l2-5h14l2 5v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0H3v-2m2 4v6h14v-6',
    package: 'M12 22 3 17V7l9-5 9 5v10l-9 5Zm0 0V12m9-5-9 5-9-5m4.5-2.5 9 5',
    lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4m-4 4v2',
};

export const copy = {
    ar: {
        search: 'بحث سريع', sections: 'الأقسام', shortcuts: 'اختصارات الصفحة', choose: 'اختيار الاختصارات',
        move: 'اسحب لتحريك الشريط أو استخدم مفاتيح الأسهم', reset: 'إرجاع مكان الشريط',
        prompt: 'ابحث عن دواء أو صيدلية أو حجز', empty: 'لا توجد نتائج مطابقة', close: 'إغلاق',
        loading: 'جارٍ البحث…', failed: 'تعذّر تحميل النتائج. أعد المحاولة.',
    },
    en: {
        search: 'Quick search', sections: 'Sections', shortcuts: 'Page shortcuts', choose: 'Choose shortcuts',
        move: 'Drag the toolbar or use the arrow keys to move it', reset: 'Reset toolbar position',
        prompt: 'Search medicines, pharmacies, or reservations', empty: 'No matching results', close: 'Close',
        loading: 'Searching…', failed: 'Could not load results. Try again.',
    },
};

export const recordGroups = {
    medicines: ['الأدوية', 'Medicines'], inventory: ['المخزون', 'Inventory'],
    pharmacies: ['الصيدليات', 'Pharmacies'], reservations: ['الحجوزات', 'Reservations'],
    customers: ['العملاء', 'Customers'], requests: ['طلبات المراجعة', 'Review requests'],
    insurance: ['شركات التأمين', 'Insurance companies'], audit: ['سجل النشاط', 'Activity log'],
};
