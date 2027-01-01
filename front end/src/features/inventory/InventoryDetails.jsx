import { ammanDate } from '../../api/ownerApi.js';
import { batchAlert, batchLabels } from './batchAlert.js';
import { useEffect, useRef } from 'react';
import { inventoryCatalog, inventoryStatuses, stockFacts } from '../../data/ownerInventoryData.js';

export default function InventoryDetails({ item, pharmacy, photo, language, expanded, onExpand, onClose, onEdit, onHistory }) {
    const heading = useRef(null);
    const t = (ar, en) => language === 'ar' ? ar : en;
    const packCount = count => {
        const digits = new Intl.NumberFormat(t('ar-JO', 'en'), { useGrouping: false }).format(count);
        return t(count === 1 ? 'عبوة واحدة' : count === 2 ? 'عبوتان' : digits + ' عبوات', digits + (count === 1 ? ' pack' : ' packs'));
    };
    const money = value => <><bdi>{value}</bdi> {t('د.أ', 'JOD')}</>;
    const date = key => new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(key));
    useEffect(() => heading.current?.focus({ preventScroll: true }), [item?.id]);

    if (!item) return null;
    const today = ammanDate(Date.now());
    const medicine = item.medicine || inventoryCatalog[item.medicineId];
    const { status, available, held, onHand } = stockFacts(item);
    const label = inventoryStatuses[status][language];
    const identity = [
        [t('الصيدلية', 'Pharmacy'), pharmacy],
        [t('المادة الفعالة', 'Active ingredient'), medicine.ingredient[language]],
    ];
    const facts = [
        [t('المتاح للحجز', 'Available to reserve'), packCount(available)],
        [t('محجوز', 'Held'), packCount(held)],
        [t('الموجود فعليًا', 'On hand'), packCount(onHand)],
        [t('سعر بيع العبوة', 'Package sale price'), money(item.price)],
    ];
    const image = <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-4.1-4.1a2 2 0 0 0-2.8 0L5 20" /></svg>;
    return <>
        <header className="owner-today-detail-header">
            <div className="owner-today-detail-heading">
                <h2 ref={heading} tabIndex={-1}>{medicine.name[language]}</h2>
                <span className="owner-reservation-cell">{medicine.pack[language]}</span>
                <button type="button" className="owner-today-status owner-stock-status owner-today-primary" aria-haspopup="dialog"
                    aria-label={t('تعديل إتاحة الدواء', 'Edit booking availability') + ' · ' + label} onClick={() => onEdit('status', item)}>
                    {label}<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </button>
            </div>
            <div className="owner-reservation-detail-controls">
                <button type="button" className="owner-today-close owner-reservation-expand" aria-pressed={expanded}
                    aria-label={expanded ? t('استعادة حجم التفاصيل', 'Restore detail size') : t('توسيع التفاصيل', 'Expand details')} onClick={onExpand}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={expanded ? 'M8 3v5H3m18 0h-5V3M3 16h5v5m8 0v-5h5' : 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5'} /></svg>
                </button>
                <button type="button" className="owner-today-close owner-today-dismiss" aria-label={t('إغلاق تفاصيل الدواء', 'Close medicine details')} onClick={onClose}>×</button>
            </div>
        </header>
        <div className="owner-today-detail-body owner-stock-summary">
            <section>
                <div className="owner-stock-heading">
                    <h3>{t('معلومات المخزون', 'Stock information')}</h3>
                    <button className="owner-today-primary" type="button" onClick={() => onEdit('price', item)}>{t('تعديل سعر العبوة', 'Edit package price')}</button>
                </div>
                <dl className="owner-stock-facts">{facts.map(([caption,value]) => <div key={caption}><dt>{caption}</dt><dd>{value}</dd></div>)}</dl>
            </section>
            <section className="owner-batch-panel">
                <div className="owner-stock-heading">
                    <h3>{t('دفعات المخزون', 'Stock batches')}</h3>
                    <div>
                        <button className="owner-today-primary" type="button" onClick={() => onEdit('batch', item)}>{t('إضافة دفعة', 'Add batch')}</button>
                        <button type="button" onClick={() => onHistory(item)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M3 12a9 9 0 1 1 2.7 6.4M3 12V5m0 7h7m2-4v4l3 2" /></svg>
                            {t('سجل الحركات', 'Movement history')}
                        </button>
                    </div>
                </div>
                {item.batches.length ? <ul className="owner-stock-batches">{item.batches.map(batch => {
                    const alert = batchAlert(batch, today);
                    const blocked = alert && !['today', 'soon'].includes(alert);
                    const count = batch.available ?? (blocked ? 0 : Math.max(0, batch.onHand - batch.held));
                    return <li key={batch.id ?? batch.code}>
                        <div><strong><bdi>{batch.code}</bdi></strong>
                            {batchLabels[alert] ? <span className="portal-notice" data-tone={blocked ? 'danger' : 'warning'}>
                                {batchLabels[alert][language]}
                            </span> : <br />}
                            <span>{t('انتهاء الصلاحية', 'Expires')} · <time dateTime={batch.expiry}>{date(batch.expiry)}</time></span><br />
                            <span>{t('تكلفة شراء العبوة', 'Purchase cost per pack')} · {batch.purchaseCost == null || batch.purchaseCost === '' ? t('غير مسجّلة', 'Not recorded') : money(batch.purchaseCost)}</span></div>
                        <div><span>{packCount(count)} {t('متاحة', 'available')}</span>
                            <button className="owner-today-primary" type="button" onClick={() => onEdit('batch', item, batch)}>{t('تعديل', 'Edit')}</button></div>
                    </li>;
                })}</ul> : <p>{t('لا توجد دفعات مسجّلة.', 'No stock batches recorded.')}</p>}
            </section>
            <section className="owner-stock-identity">
                <h3>{t('الفرع والدواء', 'Branch and medicine')}</h3>
                <dl className="owner-reservation-meta owner-contact">{identity.map(([caption, value]) => <div key={caption}><dt>{caption}</dt><dd>{value}</dd></div>)}</dl>
                <div className="owner-stock-media">
                    {photo ? <button type="button" className="owner-stock-photo" aria-label={t('تكبير الصورة', 'Enlarge photo')} onClick={() => onEdit('view', item)}><img src={photo} alt={medicine.name[language]} /></button>
                        : <div className="owner-stock-photo">{t('بدون صورة', 'No photo')}</div>}
                    <div className="owner-stock-media-actions">
                        <button className="owner-today-primary" type="button" onClick={() => onEdit('photo', item)}>{image}{t('تعديل الصورة', 'Edit photo')}</button>
                        <button type="button" disabled={!photo} onClick={() => onEdit('delete-photo', item)}>
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" /></svg>{t('حذف الصورة', 'Delete photo')}
                        </button>
                    </div>
                </div>
            </section>
        </div>
    </>;
}
