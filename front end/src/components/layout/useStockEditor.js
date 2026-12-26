import { resumeStock, lastStockItem } from '../../features/inventory/stockInput.js';
import { useEffect, useRef } from 'react';
import { saveInventory } from '../../api/ownerApi.js';

export default function useStockEditor({ live, inventory, stockEdit, selected, detail, medicineId, activePharmacy, setStockEdit,
    setStockNotice, t, refresh, stock, stockStorage, setStock, onCreated }) {
    const resumed = useRef(null);
    useEffect(() => {
        if (!live || !inventory) {
            resumed.current = null;
            return;
        }
        if (stockEdit || (selected && detail?.id !== selected) || (!selected && (medicineId || lastStockItem()))) return;
        const target = [activePharmacy, selected].join(':');
        if (resumed.current === target) return;
        resumed.current = target;
        const saved = resumeStock(detail, activePharmacy);
        if (saved) setStockEdit(saved);
    }, [inventory, live, activePharmacy, selected, detail, stockEdit, medicineId]);

    function openStockEditor(kind, item, batch) {
        setStockNotice('');
        const saved = live && resumeStock(item, activePharmacy);
        setStockEdit(saved?.kind === kind && saved.batch?.id === batch?.id ? saved : { kind, item, batch });
    }

    function finishStockEdit() {
        const messages = {
            create: t('تمت إضافة الدواء للمخزون.', 'Medicine added to inventory.'),
            price: t('تم تحديث سعر العبوة.', 'Package price updated.'),
            status: t('تم تحديث إتاحة الدواء للحجز.', 'Booking availability updated.'),
            batch: stockEdit.batch ? t('تم تحديث الدفعة.', 'Batch updated.') : t('تمت إضافة الدفعة.', 'Batch added.'),
            photo: t('تم حفظ صورة الدواء.', 'Medicine photo saved.'),
            'delete-photo': t('تم حذف صورة الدواء.', 'Medicine photo deleted.'),
        };
        setStockNotice(messages[stockEdit.kind]);
        setStockEdit(null);
    }

    async function saveStock(item, photo, requestKey) {
        if (live) {
            const id = await saveInventory({ kind: stockEdit.kind, item, previous: stockEdit.item, batch: stockEdit.batch, photo, requestKey });
            finishStockEdit();
            refresh(value => value + 1);
            if (stockEdit.kind === 'create') {
                onCreated(id);
            }
            return true;
        }
        const previous = stock.items.some(row => row.id === item.id);
        const photos = { ...stock.photos };
        if (photo !== undefined) {
            if (photo) photos[item.medicineId] = photo;
            else delete photos[item.medicineId];
        }
        const next = { items: previous ? stock.items.map(row => row.id === item.id ? item : row) : [item, ...stock.items], photos };
        try {
            window.localStorage.setItem(stockStorage, JSON.stringify(next));
        } catch {
            return false;
        }
        setStock(next);
        finishStockEdit();
        if (!previous) {
            onCreated(item.id);
        }
        return true;
    }

    return { openStockEditor, saveStock };
}
