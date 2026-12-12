const sampleMedicine = (ar, en, packAr, packEn, wanted, held = wanted, requiresPrescription = false) => ({
    name: { ar, en }, pack: { ar: packAr, en: packEn }, wanted, held, requiresPrescription,
});
const panadol = count => sampleMedicine('بانادول', 'Panadol', '٥٠٠ ملغ · ٢٤ قرصًا', '500 mg · 24 tablets', count);
const prescriptionMedicine = sampleMedicine('أموكسيسيلين', 'Amoxicillin', '٥٠٠ ملغ · ٢١ كبسولة', '500 mg · 21 capsules', 1, 1, true);
export const sampleReservations = [
    { id: 1042, state: 'pending', pharmacyId: 'JO.AM-1', minutes: 7, total: '4.200', medicines: [panadol(2)],
        note: { ar: 'يفضّل الاستلام بعد ساعة.', en: 'I’d prefer to pick it up in an hour.' } },
    { id: 1043, state: 'pending', pharmacyId: 'JO.AM-2', minutes: 16, total: '7.350', medicines: [panadol(1), prescriptionMedicine,
        sampleMedicine('سيتريزين', 'Cetirizine', '١٠ ملغ · ١٠ أقراص', '10 mg · 10 tablets', 2)],
        documents: { prescription: 'received', identity: 'received' } },
    { id: 1044, state: 'pending', pharmacyId: 'JO.AM-1', minutes: 23, total: '3.150', medicines: [{ ...panadol(1), held: 0 }, prescriptionMedicine],
        documents: { prescription: 'received', identity: 'missing' } },
    { id: 1039, state: 'confirmed', pharmacyId: 'JO.AM-2', total: '2.100', medicines: [panadol(1)],
        pickup: { ar: '١٢:٤٥ ظهرًا', en: '12:45 PM' }, pickupMinutes: 765 },
    { id: 1040, state: 'confirmed', pharmacyId: 'JO.AM-1', total: '5.250', medicines: [prescriptionMedicine],
        pickup: { ar: '١:٢٠ ظهرًا', en: '1:20 PM' }, pickupMinutes: 800, documents: { prescription: 'reviewed', identity: 'reviewed' } },
    ...[27, 33, 10, 16].map((minutes, index) => ({
        id: 2035 + index * 2, state: 'pending', pharmacyId: index % 2 ? 'JO.AM-2' : 'JO.AM-1',
        minutes, total: '2.100', medicines: [panadol(1)],
    })),
    ...[765, 800, 870, 765].map((pickupMinutes, index) => ({
        id: 2036 + index * 2, state: 'confirmed', pharmacyId: index % 2 ? 'JO.AM-2' : 'JO.AM-1',
        total: '2.100', medicines: [panadol(1)], pickupMinutes,
        pickup: {
            765: { ar: '١٢:٤٥ ظهرًا', en: '12:45 PM' },
            800: { ar: '١:٢٠ ظهرًا', en: '1:20 PM' },
            870: { ar: '٢:٣٠ ظهرًا', en: '2:30 PM' },
        }[pickupMinutes],
    })),
];
export const samplePharmacies = [
    { id: 'JO.AM-1', name: { ar: 'صيدلية الشميساني', en: 'Shmeisani Pharmacy' }, city: { ar: 'عمّان', en: 'Amman' } },
    { id: 'JO.AM-2', name: { ar: 'صيدلية الجبيهة', en: 'Jubaiha Pharmacy' }, city: { ar: 'عمّان', en: 'Amman' } },
];
