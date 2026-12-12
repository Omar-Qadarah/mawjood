import { places } from '../../../resources/js/places.js';
import { governorates } from '../../data/governorates.js';

export const citiesByRegion = places;
const translatedRegions = Object.values(governorates);
export function regionLabel(region, language) {
    const alias = { Balqa: 'Al Balqa', Maan: 'Ma’an', Tafileh: 'Tafilah' };
    const entry = translatedRegions.find(item => item.en === (alias[region] || region) || item.en === region);
    return entry?.[language] || region || '—';
}

const translatedCities = {
    Amman: 'عمّان', Sahab: 'سحاب', 'Al Jizah': 'الجيزة', Naour: 'ناعور', 'Al Muwaqqar': 'الموقر', 'Wadi Al Seer': 'وادي السير',
    Irbid: 'إربد', Ramtha: 'الرمثا', 'Al Husn': 'الحصن', 'Al Taybeh': 'الطيبة', 'Kufr Asad': 'كفر أسد', 'Deir Abi Said': 'دير أبي سعيد', 'Umm Qais': 'أم قيس',
    Zarqa: 'الزرقاء', Russeifa: 'الرصيفة', 'Al Hashimiyah': 'الهاشمية', Azraq: 'الأزرق', Birayn: 'بيرين',
    Mafraq: 'المفرق', 'Al Khalidiyah': 'الخالدية', Balama: 'بلعما', Ruwayshid: 'الرويشد', 'Umm Al Jimal': 'أم الجمال',
    Ajloun: 'عجلون', Anjara: 'عنجرة', Kufranjah: 'كفرنجة', Sakhrah: 'صخرة', Jerash: 'جرش', Souf: 'سوف', Sakib: 'ساكب', Borma: 'برما',
    Madaba: 'مادبا', Dhiban: 'ذيبان', 'Ma’in': 'ماعين', Libb: 'لب', Salt: 'السلط', Fuheis: 'الفحيص', Mahis: 'ماحص',
    'Ain Al Basha': 'عين الباشا', 'Deir Alla': 'دير علا', 'Southern Shuna': 'الشونة الجنوبية', Karak: 'الكرك', Mutah: 'مؤتة',
    Qasr: 'القصر', 'Al Mazar Al Janubi': 'المزار الجنوبي', 'Ghor Al Safi': 'غور الصافي', Tafileh: 'الطفيلة', Busaira: 'بصيرا',
    'Al Hasa': 'الحسا', 'Al Qadisiyah': 'القادسية', Maan: 'معان', 'Wadi Musa': 'وادي موسى', Shobak: 'الشوبك',
    'Al Husseiniya': 'الحسينية', 'Al Jafr': 'الجفر', Aqaba: 'العقبة', Quwayrah: 'القويرة', 'Wadi Rum': 'وادي رم', 'Al Disah': 'الديسة',
};

export const cityLabel = (city, language) => (language === 'ar' && translatedCities[city]) || city || '—';
export const nameFor = (site, language) => site?.[`name_${language}`] || site?.name_en || site?.name_ar || '';
export const days = {
    sunday: ['الأحد','Sunday'], monday: ['الاثنين','Monday'], tuesday: ['الثلاثاء','Tuesday'],
    wednesday: ['الأربعاء','Wednesday'], thursday: ['الخميس','Thursday'], friday: ['الجمعة','Friday'], saturday: ['السبت','Saturday'],
};

export function weeklySlots(hours) {
    if (Array.isArray(hours)) return hours;
    return Object.entries(hours || {}).flatMap(([day, times]) => {
        const match = typeof times === 'string' && times.match(/^(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})$/);
        return match && days[day] ? [{ day, opens_at: match[1], closes_at: match[2] }] : [];
    });
}

export const pharmacyStatus = {
    active: ['معتمدة', 'Approved'], approved: ['معتمدة', 'Approved'],
    pending: ['بانتظار الموافقة', 'Awaiting approval'], rejected: ['الطلب مرفوض', 'Request rejected'],
    new: ['إضافة قيد المراجعة', 'Registration under review'], edit: ['تعديلات قيد المراجعة', 'Changes under review'],
    suspended: ['موقوفة', 'Suspended'],
};

export function displayStatus(site) {
    if (site.review_status === 'rejected') return 'rejected';
    if (site.status === 'pending') return 'new';
    if (site.review_status === 'pending') return 'edit';
    return site.status;
}

