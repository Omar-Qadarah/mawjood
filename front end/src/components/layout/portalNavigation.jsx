export const adminGroups = {
    oversight: ['dashboard', 'today', 'requests'],
    management: ['pharmacies', 'medicines', 'insurance'],
    operations: ['customers', 'reservations', 'audit'],
};

export const adminLabels = {
    ar: {
        brand: 'موجود', panel: 'لوحة الإدارة', navigation: 'أقسام لوحة الإدارة', oversight: 'المتابعة', management: 'الإدارة', operations: 'العمليات',
        dashboard: 'لوحة المعلومات', today: 'جدول المتابعة', requests: 'طلبات المراجعة', pharmacies: 'الصيدليات', medicines: 'الأدوية', insurance: 'شركات التأمين',
        customers: 'العملاء', reservations: 'الحجوزات', audit: 'سجل النشاط', dark: 'التبديل إلى الوضع الداكن', light: 'التبديل إلى الوضع الفاتح',
        account: 'مشرف المنصة', accountMenu: 'قائمة الحساب', profile: 'ملفي', logout: 'تسجيل الخروج',
        confirmLogout: 'هل تريد تسجيل الخروج؟', cancel: 'إلغاء', logoutError: 'تعذّر تسجيل الخروج. حاول مرة أخرى.',
        pending: 'ستتاح هذه الصفحة عند اكتمال نقلها.',
    },
    en: {
        brand: 'Mawjood', panel: 'Administration', navigation: 'Administration sections', oversight: 'Oversight', management: 'Management', operations: 'Operations',
        dashboard: 'Dashboard', today: 'Schedule', requests: 'Review requests', pharmacies: 'Pharmacies', medicines: 'Medicines', insurance: 'Insurance companies',
        customers: 'Customers', reservations: 'Reservations', audit: 'Activity log', dark: 'Switch to dark mode', light: 'Switch to light mode',
        account: 'Platform administrator', accountMenu: 'Account menu', profile: 'My profile', logout: 'Sign out',
        confirmLogout: 'Do you want to sign out?', cancel: 'Cancel', logoutError: 'Could not sign out. Try again.',
        pending: 'This page will be available once it has been migrated.',
    },
};

export const ownerGroups = [
    { id: 'overview', items: ['dashboard', 'today'] },
    { id: 'operations', items: ['reservations', 'inventory', 'stock-history'] },
    { id: 'management', items: ['my-pharmacies'] },
];

export const ownerLabels = {
    ar: {
        brand: 'موجود', sections: 'أقسام لوحة الصيدلية', navigation: 'لوحة الصيدلية',
        activePharmacy: 'الصيدلية النشطة', allPharmacies: 'كل صيدلياتي', account: 'حساب المالك',
        overview: 'نظرة عامة', operations: 'العمليات', management: 'إدارة الصيدليات',
        dashboard: 'لوحة المعلومات', today: 'جدول المتابعة', reservations: 'الحجوزات', inventory: 'المخزون',
        'stock-history': 'حركات المخزون', 'my-pharmacies': 'صيدلياتي',
        profile: 'ملفي', signOut: 'تسجيل الخروج', closeNavigation: 'إغلاق القائمة',
    },
    en: {
        brand: 'Mawjood', sections: 'Pharmacy sections', navigation: 'Pharmacy dashboard',
        activePharmacy: 'Active pharmacy', allPharmacies: 'All my pharmacies', account: 'Owner account',
        overview: 'Overview', operations: 'Operations', management: 'Pharmacy management',
        dashboard: 'Dashboard', today: 'Schedule', reservations: 'Reservations', inventory: 'Inventory',
        'stock-history': 'Stock movements', 'my-pharmacies': 'My pharmacies',
        profile: 'My profile', signOut: 'Sign out', closeNavigation: 'Close navigation',
    },
};

export const ownerIcons = {
    dashboard: <><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>,
    today: <><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /><path d="M8 14h.01" /><path d="M12 14h.01" /><path d="M16 14h.01" /><path d="M8 18h.01" /><path d="M12 18h.01" /><path d="M16 18h.01" /></>,
    reservations: <><rect width="8" height="4" x="8" y="2" rx="1" ry="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M12 11h4" /><path d="M12 16h4" /><path d="M8 11h.01" /><path d="M8 16h.01" /></>,
    inventory: <><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" /><path d="M12 22V12" /><polyline points="3.29 7 12 12 20.71 7" /><path d="m7.5 4.27 9 5.15" /></>,
    'stock-history': <path d="M3 12a9 9 0 1 1 2.7 6.4M3 12V5m0 7h7m2-4v4l3 2" />,
    'my-pharmacies': <path d="M3 10l2-5h14l2 5v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0v-2m0 4v6h14v-6m-9 6v-4h4v4" />,
    profile: <><circle cx="12" cy="7" r="4" /><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2" /></>,
    signOut: <path d="M10 17l5-5-5-5m5 5H3m9-8h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-7" />,
};
