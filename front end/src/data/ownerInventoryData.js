import { archivePharmacies, demoDate } from './ownerReservationData.js';

export const inventoryStatuses = {
    available: { ar: 'متوفر', en: 'In stock' },
    low: { ar: 'مخزون منخفض', en: 'Low stock' },
    out: { ar: 'غير متوفر', en: 'Out of stock' },
    paused: { ar: 'موقوف عن الحجز', en: 'Booking paused' },
};

export const inventoryCatalog = [
    ['بانادول', 'Panadol', 'باراسيتامول', 'Paracetamol', '٥٠٠ ملغ · ٢٤ قرصًا', '500 mg · 24 tablets', '2.100', '1.250'],
    ['بانادول', 'Panadol', 'باراسيتامول', 'Paracetamol', '٥٠٠ ملغ · ٤٨ قرصًا', '500 mg · 48 tablets', '3.150', '2.050'],
    ['سيتريزين', 'Cetirizine', 'سيتريزين', 'Cetirizine', '١٠ ملغ · ١٠ أقراص', '10 mg · 10 tablets', '2.625', '1.650'],
    ['لوراتادين', 'Loratadine', 'لوراتادين', 'Loratadine', '١٠ ملغ · ١٠ أقراص', '10 mg · 10 tablets', '2.450', '1.450'],
    ['إيبوبروفين', 'Ibuprofen', 'إيبوبروفين', 'Ibuprofen', '٢٠٠ ملغ · ٢٤ قرصًا', '200 mg · 24 tablets', '2.800', '1.750'],
    ['أوميبرازول', 'Omeprazole', 'أوميبرازول', 'Omeprazole', '٢٠ ملغ · ١٤ كبسولة', '20 mg · 14 capsules', '3.600', '2.200'],
    ['فيكسوفينادين', 'Fexofenadine', 'فيكسوفينادين', 'Fexofenadine', '١٢٠ ملغ · ٢٠ قرصًا', '120 mg · 20 tablets'],
    ['فيتامين د٣', 'Vitamin D3', 'كوليكالسيفيرول', 'Cholecalciferol', '١٠٠٠ وحدة دولية · ٦٠ كبسولة', '1,000 IU · 60 capsules'],
    ['محلول ملحي للأنف', 'Saline nasal spray', 'كلوريد الصوديوم', 'Sodium chloride', '٠٫٩٪ · ٣٠ مل', '0.9% · 30 mL'],
    ['باراسيتامول', 'Paracetamol', 'باراسيتامول', 'Paracetamol', '٥٠٠ ملغ · ١٠ أقراص', '500 mg · 10 tablets'],
].map(([ar, en, ingredientAr, ingredientEn, packAr, packEn, price, cost], id) => ({
    id, name: { ar, en }, ingredient: { ar: ingredientAr, en: ingredientEn }, pack: { ar: packAr, en: packEn }, price, cost,
}));

const offsetDay = days => new Date(Date.parse(demoDate) + days * 86400000).toISOString().slice(0, 10);
const availableCounts = [24, 4, 0, 17, 2, 36, 8, 0, 13];
export const initialInventory = archivePharmacies.flatMap((pharmacy, pharmacyIndex) => inventoryCatalog.slice(0, 6).map(medicine => {
    const id = 5000 + pharmacyIndex * 10 + medicine.id;
    const available = availableCounts[(pharmacyIndex * 2 + medicine.id) % availableCounts.length];
    const held = (pharmacyIndex + medicine.id) % 5;
    const first = held + Math.ceil(available * .6);
    const batches = [
        { code: 'L' + id + '-A', onHand: first, held, expiry: offsetDay(95 + medicine.id * 14), purchaseCost: medicine.cost },
        { code: 'L' + id + '-B', onHand: available + held - first, held: 0, expiry: offsetDay(190 + medicine.id * 15), purchaseCost: medicine.cost },
    ].filter(batch => batch.onHand > 0);
    return { id, pharmacyId: pharmacy.id, medicineId: medicine.id, price: medicine.price, listed: true, batches,
        movements: batches.map((batch, index) => ({
            kind: 'receipt', code: batch.code, before: 0, after: batch.onHand,
            at: offsetDay(index - 7) + 'T' + String(9 + medicine.id % 3).padStart(2, '0') + ':00:00Z',
        })) };

}));

export function stockFacts(item) {
    const held = item.batches.length && item.batches.reduce((sum, batch) => sum + batch.held, 0);
    const onHand = item.batches.length && item.batches.reduce((sum, batch) => sum + batch.onHand, 0);
    const available = item.listed ? item.available ?? onHand - held : 0;
    return { onHand, held, available, status: !item.listed ? 'paused' : available === 0 ? 'out' : available <= 5 ? 'low' : 'available' };
}

export function stockMovements(item) {
    return item.movements ?? initialInventory.find(row => row.id === item.id)?.movements ?? [];
}

export function stockMovementKind(movement) {
    // Older demo edits saved quantities without a movement kind.
    return movement.kind ?? (movement.before === 0 ? 'receipt' : 'quantity');
}
