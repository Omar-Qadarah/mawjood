import MedicineSearchTools from '../../customer/MedicineSearchTools.jsx';
import DraftStatus from '../../components/DraftStatus.jsx';
import { storeStock } from './stockInput.js';
import Toast from '../../components/Toast.jsx';
import FilePicker from '../../components/fields/FilePicker.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import ReservationDateFilter from '../../components/fields/ReservationDateFilter.jsx';
import { ammanDate, useOwnerCatalog } from '../../api/ownerApi.js';
import { inventoryCatalog, stockMovements } from '../../data/ownerInventoryData.js';
import { archivePharmacies } from '../../data/ownerReservationData.js';

export default function InventoryEditor({ live, pharmacies, edit, items, photos, activePharmacy, language, onSave, onClose }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const { kind, item, batch, draft } = edit;
    const [storageFailed, setStorageFailed] = useState(false);
    const [selectedMedicine, setSelectedMedicine] = useState(draft?.medicine ?? '');
    const titleId = useId(), popup = useRef(null), fileReader = useRef(null);
    const [pharmacy, setPharmacy] = useState(activePharmacy || draft?.pharmacy || '');
    const [catalogSearch, setCatalogSearch] = useState(draft?.search || '');
    const catalog = useOwnerCatalog(live && kind === 'create', pharmacy, catalogSearch);
    const movement = useRef(draft?.movement || null);
    const [saving, setSaving] = useState(false);
    const [expiry, setExpiry] = useState(batch?.expiry || draft?.expiry || '');
    const [photo, setPhoto] = useState((live ? item?.photo : photos[item?.medicineId]) || '');
    const [error, setError] = useState('');
    const [reading, setReading] = useState(false);
    const isNew = kind === 'create';
    const isBatch = kind === 'batch' || isNew;
    const medicine = item && (item.medicine || inventoryCatalog[item.medicineId]);

    const options = isNew ? (live ? catalog.data || [] : inventoryCatalog).filter(row =>
        !items.some(candidate => String(candidate.pharmacyId) === String(pharmacy) && candidate.medicineId === row.id)) : [];

    function updateSearch(search) {
        setCatalogSearch(search);
        setSelectedMedicine('');
        remember({ search, medicine: '' });
    }

    const date = value => new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), { dateStyle: 'medium', timeZone: 'Asia/Amman' }).format(new Date(value));
    const headings = {
        create: t('إضافة دواء للمخزون', 'Add medicine to inventory'),
        price: t('تعديل سعر العبوة', 'Edit package price'),
        status: t('إتاحة الدواء للحجز', 'Booking availability'),
        batch: batch ? t('تعديل دفعة', 'Edit batch') : t('إضافة دفعة', 'Add batch'),
        photo: t('تعديل الصورة', 'Edit photo'),
        'delete-photo': t('حذف الصورة', 'Delete photo'),
        view: medicine?.name[language],
    };

    useEffect(() => {
        const dialog = popup.current;
        dialog.showModal();
        return () => {
            if (fileReader.current?.readyState === FileReader.LOADING) fileReader.current.abort();
            if (dialog.open) dialog.close();
        };
    }, []);

    function remember(changes = {}) {
        if (!live || !popup.current?.open || !popup.current.querySelector('form')) return;
        const form = new FormData(popup.current.querySelector('form'));
        try {
            storeStock(edit, {
                price: form.get('price'), quantity: form.get('quantity'), code: form.get('code'),
                cost: form.get('cost'), listed: form.get('listed'), medicine: selectedMedicine,
                pharmacy, search: catalogSearch, expiry, movement: movement.current, ...changes,
            });
        } catch { setStorageFailed(true); }
    }

    function discard() {
        if (!live) return;
        try { storeStock(edit, null); }
        catch { setStorageFailed(true); }
    }

    function choosePhoto(event) {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 1_000_000) {
            setError(t('اختر صورة PNG أو JPEG أو WebP بحجم لا يتجاوز ١ ميغابايت.', 'Choose a PNG, JPEG or WebP image up to 1 MB.'));
            return;
        }
        fileReader.current?.abort();
        const reader = new FileReader();
        fileReader.current = reader;
        setReading(true);
        setError('');
        reader.onload = () => { setPhoto(reader.result); setReading(false); };
        reader.onerror = () => { setReading(false); setError(t('تعذّر قراءة الصورة.', 'Could not read the photo.')); };
        reader.readAsDataURL(file);
    }

    async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setError('');
        const data = new FormData(event.currentTarget);
        const amount = name => Number(data.get(name)).toFixed(3);
        let next = item, photoUpdate;
        if (isNew) {
            const medicineId = Number(data.get('medicine'));
            if (items.some(row => row.pharmacyId === pharmacy && row.medicineId === medicineId)) {
                setError(t('هذا الدواء موجود بالفعل في مخزون الصيدلية.', 'This medicine is already in stock at this pharmacy.'));
                return;
            }
            next = { id: Math.max(5000, ...items.map(row => row.id)) + 1, pharmacyId: pharmacy,
                medicineId, price: amount('price'), listed: true, batches: [], movements: [] };
        }
        if (isBatch) {
            if (!expiry) {
                setError(t('اختر تاريخ الصلاحية.', 'Choose an expiry date.'));
                return;
            }
            if (live && !batch && expiry < ammanDate(Date.now())) {
                setError(t('لا يمكن إضافة دفعة منتهية الصلاحية.', 'Cannot add an expired batch.'));
                return;
            }
            const code = live && batch ? batch.code : String(data.get('code')).trim();
            if (!code || next.batches.some(row => row !== batch && row.code.toLowerCase() === code.toLowerCase())) {
                setError(t('أدخل رقم دفعة مختلف.', 'Enter a unique batch number.'));
                return;
            }
            const quantity = Number(data.get('quantity'));
            const previous = batch?.onHand || 0;
            const updated = { id: batch?.id, code, onHand: quantity, held: batch?.held || 0, expiry,
                purchaseCost: live && batch ? batch.purchaseCost : amount('cost') };

            next = { ...next, batches: batch ? next.batches.map(row => row === batch ? updated : row) : [...next.batches, updated],
                movements: batch && quantity === previous ? stockMovements(next) : [
                    ...stockMovements(next), { kind: batch ? 'quantity' : 'receipt', code, before: previous, after: quantity, at: new Date().toISOString() },
                ] };
        }
        if (kind === 'price') next = { ...item, price: amount('price') };
        if (kind === 'status') next = { ...item, listed: data.get('listed') === 'yes' };
        if (kind === 'photo' || kind === 'delete-photo') photoUpdate = kind === 'photo' ? photo : '';
        setSaving(true);
        try {
            if (kind === 'batch') {
                const signature = JSON.stringify(next.batches);
                if (movement.current?.uncertain && movement.current.signature !== signature) {
                    setError(t('راجع حركة المخزون السابقة قبل تغيير الكمية.', 'Check the previous stock movement before changing the quantity.'));
                    return;
                }
                if (movement.current?.signature !== signature) {
                    movement.current = { signature, key: crypto.randomUUID() };
                }
            }
            remember();
            if (await onSave(next, photoUpdate, movement.current?.key)) discard();
            else setError(t('تعذّر حفظ التعديل.', 'Could not save this change.'));
        } catch (failure) {
            if (movement.current && ['ERR_NETWORK', 'ECONNABORTED'].includes(failure.code)) {
                movement.current.uncertain = true;
                remember();
                setError(t('لم يصل التأكيد. أعد إرسال نفس القيم أو راجع سجل الحركات.', 'No confirmation. Retry with the same values or check movement history.'));
                return;
            }
            if (failure.status === 409 && (kind === 'price' || kind === 'status')) {
                setError(t('تغيّر السعر أو حالة العرض. حدّث المخزون وراجع البيانات قبل الحفظ.', 'Price or availability changed. Reload inventory and review the listing before saving.'));
                return;
            }
            if (batch && failure.status === 409) {
                setError(t('تعذّر تطبيق التعديل. حدّث المخزون وراجع كمية الدفعة قبل المحاولة مجددًا.', 'Could not apply the change. Reload inventory and check the batch quantity before retrying.'));
                return;
            }
            if (batch && failure.validationErrors?.quantity) {
                setError(t('راجع حدود الكمية والعبوات المحجوزة قبل الحفظ.', 'Check the quantity limits and reserved packs before saving.'));
                return;
            }
            setError(failure.message || t('تعذّر حفظ التعديل.', 'Could not save this change.'));
        } finally {
            setSaving(false);
        }
    }

    const hasForm = kind !== 'view';
    const price = <label>{t('سعر بيع العبوة', 'Package sale price')}
        <input name="price" type="number" min="0" step="0.001" defaultValue={draft?.price ?? (item?.price || undefined)} required /></label>;
    return <dialog ref={popup} className="owner-stock-dialog" data-kind={kind} aria-labelledby={titleId}
        onClose={event => { if (event.target === event.currentTarget) onClose(); }} onClick={event => {
            if (event.target !== event.currentTarget) return;
            const hit = event.currentTarget.getBoundingClientRect();
            if (event.clientX < hit.left || event.clientX > hit.right || event.clientY < hit.top || event.clientY > hit.bottom) popup.current.close();
        }}>
        <header><h2 id={titleId}>{headings[kind]}</h2><button type="button" onClick={() => popup.current.close()} aria-label={t('إغلاق', 'Close')} data-portal-close="">×</button></header>
        {kind === 'view' && <img className="owner-stock-view" src={photo} alt={medicine.name[language]} />}
        {hasForm && <form onSubmit={submit} onChange={event => {
            if (['price', 'quantity', 'code', 'cost', 'listed'].includes(event.target.name)) remember();
        }}>
            {draft && <p role="status">{t('استعدنا مدخلاتك. راجعها قبل الحفظ.', 'Entries restored. Review before saving.')}</p>}
            {live && !storageFailed && ['batch', 'status', 'price', 'create'].includes(kind) &&
                <DraftStatus language={language} slot={'stock.' + (item ? item.pharmacyId + '.' + item.id : 'create')} />}
            {storageFailed && <p role="alert">{t('تعذّر حفظ المدخلات على الجهاز.', 'Unable to store entries on this device.')}</p>}
            {isNew && <>
                <div className="owner-stock-form-fields stock-catalog-fields">
                    <h3>{t('الدواء والعبوة', 'Medicine and pack')}</h3>
                    <label>{t('الصيدلية', 'Pharmacy')}<select required value={pharmacy} onChange={event => {
                        setPharmacy(event.target.value);
                        setSelectedMedicine('');
                        remember({ pharmacy: event.target.value, medicine: '' });
                    }}>
                        <option value="">{t('اختر صيدلية', 'Select pharmacy')}</option>
                        {(live ? pharmacies : archivePharmacies).filter(row => !activePharmacy || String(row.id) === String(activePharmacy)).map(row => <option key={row.id} value={row.id}>{row.name[language]}</option>)}
                    </select></label>
                    {live && <div className="smart-medicine-stacked">
                        <label htmlFor={titleId + '-catalog'}>{t('ابحث في كتالوج الأدوية', 'Search medicine catalog')}</label>
                        <div className="smart-medicine-query smart-medicine-inline">
                            <input id={titleId + '-catalog'} type="search" value={catalogSearch} onChange={event => updateSearch(event.target.value)}
                                onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
                            <MedicineSearchTools language={language} value={catalogSearch} disabled={!pharmacy}
                                onScan={updateSearch} onResult={updateSearch} />
                        </div>
                    </div>}
                    <label>{t('الدواء من الكتالوج', 'Medicine from catalog')}<select key={pharmacy} name="medicine" title={options.find(row => String(row.id) === selectedMedicine)?.pack[language]} value={selectedMedicine} onChange={event => { setSelectedMedicine(event.target.value); remember({ medicine: event.target.value }); }} required>
                        <option value="">{t('اختر دواءً', 'Select medicine')}</option>
                        {options.map(row => <option key={row.id} value={row.id}>{row.name[language]} · {row.pack[language]}</option>)}
                    </select></label>
                    {price}
                    {live && pharmacy && catalogSearch.trim() && !catalog.error && !selectedMedicine && <small role="status" className="inventory-search-result">
                        {catalog.loading ? t('جارٍ البحث…', 'Searching…') : options.length
                            ? t(`اختر العبوة من قائمة الأدوية (${options.length} متاحة للإضافة).`, `Choose a pack from the list (${options.length} available to add).`)
                            : t('لا توجد عبوات مطابقة متاحة للإضافة. تحقّق من المخزون الحالي.', 'No matching packs available to add. Check existing inventory.')}
                    </small>}
                    {catalog.error && <Toast error>{t('تعذّر تحميل الكتالوج.', 'Unable to load the catalog.')}</Toast>}
                </div>
            </>}
            {kind === 'price' && price}
            {kind === 'status' && <label>{t('إتاحة الحجز', 'Booking availability')}
                <select name="listed" defaultValue={draft?.listed ?? (item.listed ? 'yes' : 'no')}>
                    <option value="yes">{t('متاح للحجز', 'Available to reserve')}</option>
                    <option value="no">{t('موقوف عن الحجز', 'Booking paused')}</option>
                </select>
            </label>}
            {isBatch && <div className="owner-stock-form-fields">
                {isNew && <h3>{t('الدفعة الأولى', 'First batch')}</h3>}
                <label>{t('رقم الدفعة', 'Batch number')}<input name="code" defaultValue={batch?.code ?? draft?.code} readOnly={Boolean(live && batch)} required maxLength={48} /></label>
                <label>{t('الكمية', 'Quantity')}<input name="quantity" type="number" min={batch?.held || (isNew || live && !batch ? 1 : 0)} step="1" defaultValue={draft?.quantity ?? batch?.onHand} required /></label>
                <label>{t('تكلفة شراء العبوة', 'Purchase cost per pack')}<input name="cost" type="number" min="0" step="0.001" defaultValue={batch?.purchaseCost ?? draft?.cost} readOnly={Boolean(live && batch)} required={!(live && batch)} /></label>
                <div className="owner-stock-expiry"><span>{t('تاريخ الصلاحية', 'Expiry date')}</span>
                    <div>{!(live && batch) && <ReservationDateFilter language={language} anchorDate={live ? ammanDate(Date.now()) : undefined} from={expiry} to="" single onChange={range => { setExpiry(range.from); remember({ expiry: range.from }); }} />}
                        <span>{expiry ? date(expiry) : t('اختر تاريخًا', 'Select date')}</span></div>
                </div>
            </div>}
            {kind === 'photo' && <>
                {photo ? <img className="owner-stock-view" src={photo} alt={medicine.name[language]} /> : <div className="owner-stock-photo">{t('بدون صورة', 'No photo')}</div>}
                <FilePicker arabic={language === 'ar'} aria-label={t('اختيار صورة', 'Choose photo')} accept="image/png,image/jpeg,image/webp" onChange={choosePhoto} />
            </>}
            {kind === 'delete-photo' && <p>{t('تحذف صورة الدواء؟', 'Delete this medicine photo?')}</p>}
            {error && <Toast error onDismiss={() => setError('')}>{error}</Toast>}
            <div className="owner-stock-form-actions">
                {isNew && <small>{t('الأسعار بالدينار الأردني', 'Prices in JOD')}</small>}
                <button type="submit" className="owner-today-primary" aria-busy={saving} data-error={Boolean(error)} disabled={saving || reading || kind === 'photo' && !photo}>
                    {isNew ? t('إضافة للمخزون', 'Add to inventory') : kind === 'delete-photo' ? t('حذف الصورة', 'Delete photo') : t('حفظ', 'Save')}
                </button>
                <button type="button" disabled={saving} onClick={() => { discard(); popup.current.close(); }}>{t('إلغاء', 'Cancel')}</button>
            </div>
        </form>}
    </dialog>;
}
