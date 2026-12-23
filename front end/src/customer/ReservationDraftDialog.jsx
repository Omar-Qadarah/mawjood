import DraftStatus from '../components/DraftStatus.jsx';
import { readReservationDrafts, saveReservationDraft } from './reservationDraft';
import useReviewPosition from './useReviewPosition';
import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { useLiveStock } from '../hooks/useLiveRead.js';
import { useLocation, useNavigate } from 'react-router';
import { useEffect, useRef, useState } from 'react';
import { getPharmacyReservationStock, quoteReservation } from '../services/reservations';
import { uploadPickupDocuments } from '../services/prescriptions';
import ReservationDraftDocument from './ReservationDraftDocument';
import ReservationDraftLine, { draftAmount, draftMedicineName, draftPackSpec, validDraftQuantity } from './ReservationDraftLine';
import { language } from './reservationLocale';
import './reservation-draft.css';

const ar = language === 'ar';
const t = (arText, enText) => ar ? arText : enText;
const noDocuments = { prescription: null, identity: null };
const title = t('مراجعة الحجز', 'Review reservation');
const draftStatus = t('مسوّدة · لم تُرسل', 'Draft · Not sent');

function continueLater(navigate, previous) {
    if (previous) {
        const from = new URL(previous, location.origin);
        const knownPage = ['/search', '/medicine-directory', '/pharmacy-directory', '/my-reservations', '/reserve'].includes(from.pathname)
            || /^\/pharmacies\/\d+$/.test(from.pathname);
        if (from.origin === location.origin && knownPage && !from.searchParams.has('draft')) {
            from.searchParams.set('lang', language);
            navigate(from.pathname + from.search + from.hash, { replace: true });
            return;
        }
    }
    navigate('/my-reservations?lang=' + language, { replace: true });
}

function apiError(error, defaultMessage) {
    if (['reservation_match_changed', 'reservation_connection_lost'].includes(error.code)) return error.message;
    if (error.code === 'active_reservation_limit') return t('لديك ثلاثة حجوزات نشطة. أكمل أحدها أو ألغِه قبل إرسال حجز جديد.',
        'You have three active reservations. Complete or cancel one before sending a new request.');
    if (error.code === 'reservation_total_changed') return t('تغيّر إجمالي الحجز. راجع المبلغ المحدّث قبل الإرسال.',
        'The total has changed. Review the updated amount before sending.');
    if (error.code === 'reservation_stock_changed') return t('تغيّرت الكمية المتوفرة. عدّل الكمية أو أزل العبوة التي لم تعد متوفرة.',
        'Availability changed. Adjust the quantity or remove the unavailable pack.');
    return ar ? defaultMessage : error.message || defaultMessage;
}

export default function ReservationDraftDialog({ submitReservation, pharmacyId, cart, unavailable, updateCart, loadingSelection, selectionUnavailable, error, onSent }) {
    const navigate = useNavigate();
    const previous = useLocation().state?.from ?? document.referrer;
    const dialog = useRef(null);
    const key = useRef(crypto.randomUUID());
    const lastQuote = useRef(null);
    const upload = useRef(null);
    const [stock, setStock] = useState(null);
    const [stockFailed, setStockFailed] = useState(false);
    const [selected, setSelected] = useState('');
    const [documents, setDocuments] = useState(noDocuments);
    const [quote, setQuote] = useState(null);
    const [notice, setNotice] = useState('');
    const [limitReached, setLimitReached] = useState(false);
    const [refreshPrice, setRefreshPrice] = useState(0);
    const [refreshStock, setRefreshStock] = useState(0);
    const submitting = useRef(false);
    const [sending, setSending] = useState(false);

    useEffect(() => {
        const modal = dialog.current;
        modal.showModal();
        return () => modal.close();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        setStockFailed(false);
        async function load() {
            try {
                const options = { per_page: 100, lang: language };
                const first = await getPharmacyReservationStock(pharmacyId, options, controller.signal);
                const listings = [...first.data];
                for (let page = 2; page <= first.meta.last_page; page++) {
                    const next = await getPharmacyReservationStock(pharmacyId, { ...options, page }, controller.signal);
                    listings.push(...next.data);
                }
                if (!controller.signal.aborted) setStock(listings);
            } catch {
                if (!controller.signal.aborted) setStockFailed(true);
            }
        }
        load();
        return () => controller.abort();
    }, [pharmacyId, refreshStock]);

    const listingIds = cart.map(({ listing }) => listing.id);
    useLiveStock(!!stock && !sending && !loadingSelection && listingIds.length > 0,
        JSON.stringify([pharmacyId, listingIds, refreshStock]), async signal => {
            const listings = new Map();
            for (let index = 0; index < listingIds.length; index += 100) {
                const query = { listing_ids: listingIds.slice(index, index + 100), lang: language };
                const { data } = await getPharmacyReservationStock(pharmacyId, query, signal);
                for (const row of data) listings.set(row.id, row);
            }
            return listings;
        }, listings => {
            if (submitting.current) return;
            const selectedIds = new Set(listingIds);
            setStock(previous => [...previous.filter(row => !selectedIds.has(row.id)), ...listings.values()]);
        });

    const stockById = stock && new Map(stock.map(listing => [listing.id, listing]));
    const currentCart = cart.map(({ listing, quantity }) => ({
        listing: stockById ? stockById.get(listing.id) ?? { ...listing, available_quantity: 0 } : listing,
        quantity,
    }));
    const ready = currentCart.length > 0 && !loadingSelection && unavailable.length === 0 && !selectionUnavailable
        && currentCart.every(({ listing, quantity }) => validDraftQuantity(quantity, listing.available_quantity));
    const payload = ready ? JSON.stringify({
        pharmacy_id: Number(pharmacyId),
        items: cart.map(({ listing, quantity }) => ({ inventory_item_id: listing.id, quantity: Number(quantity) })),
    }) : '';
    const prices = currentCart.map(({ listing }) => listing.selling_price);
    const quoteKey = JSON.stringify([payload, prices, refreshPrice]);
    const pricing = payload && quote?.key === quoteKey ? quote.data : null;
    const quoteError = quote?.key === quoteKey ? quote.error : '';
    const requiresDocuments = Boolean(pricing?.pickup_documents_required || cart.some(({ listing }) => listing.medicine.dispensing_class === 'prescription'));
    const hasDocuments = Boolean(documents.prescription && documents.identity);

    useEffect(() => {
        if (!payload) return;
        const controller = new AbortController();
        const timeout = setTimeout(async () => {
            try {
                const { data } = await quoteReservation(JSON.parse(payload), controller.signal);
                if (controller.signal.aborted) return;
                const quoted = JSON.stringify([payload, data.total, data.currency]);
                if (lastQuote.current !== quoted) {
                    const stored = readReservationDrafts()[pharmacyId]?.requestKey;
                    key.current = !lastQuote.current && typeof stored === 'string' ? stored : crypto.randomUUID();
                }
                lastQuote.current = quoted;
                setQuote({ key: quoteKey, data });
            } catch (failure) {
                if (!controller.signal.aborted) {
                    setQuote({ key: quoteKey, error: apiError(failure, t('تعذّر تحديث إجمالي الحجز.', 'Could not update the total.')) });
                }
            }
        }, 280);
        return () => { clearTimeout(timeout); controller.abort(); };
    }, [payload, quoteKey]);

    useEffect(() => {
        if (!requiresDocuments) {
            setDocuments(noDocuments);
            upload.current = null;
        }
    }, [requiresDocuments]);

    const pharmacy = cart[0]?.listing.pharmacy ?? stock?.[0]?.pharmacy;
    const name = pharmacy && ((ar && pharmacy.name_ar) || pharmacy.name_en || pharmacy.name_ar);
    const available = stock?.filter(listing => !cart.some(line => line.listing.id === listing.id)) ?? [];
    const savePosition = useReviewPosition(dialog, pharmacyId, Boolean(pricing && ready));
    const canSend = Boolean(pricing && ready && (!requiresDocuments || hasDocuments) && !sending);

    function changeCart(next, missing = unavailable) {
        setNotice('');
        updateCart(next, [], missing);
    }

    async function send(event) {
        event.preventDefault();
        if (!canSend || submitting.current) return;
        submitting.current = true;
        setSending(true);
        setNotice('');
        setLimitReached(false);
        try {
            let prescriptionId;
            if (requiresDocuments) {
                if (upload.current?.files !== documents) {
                    const files = new FormData();
                    files.append('image', documents.prescription);
                    files.append('picker_id', documents.identity);
                    const { data } = await uploadPickupDocuments(files);
                    upload.current = { files: documents, id: data.id };
                }
                prescriptionId = upload.current.id;
            }
            const saved = readReservationDrafts()[pharmacyId];
            if (saved && saved.items.length === cart.length && cart.every(({ listing, quantity }) =>
                saved.items.some(item => String(item.id) === String(listing.id) && item.quantity === Number(quantity)))) {
                saveReservationDraft(pharmacyId, saved.name, saved.items, '', key.current);
            }
            const response = await submitReservation({ ...JSON.parse(payload), idempotency_key: key.current,
                expected_total: pricing.total, expected_currency: pricing.currency,
                ...(prescriptionId && { prescription_id: prescriptionId }) });
            if (response) await onSent(response.data);
        } catch (failure) {
            setNotice(apiError(failure, t('تعذّر إرسال الحجز. حاول مرة أخرى.', 'Could not send the reservation. Try again.')));
            if (failure.code === 'active_reservation_limit') setLimitReached(true);
            if (['reservation_match_changed', 'reservation_total_changed', 'reservation_stock_changed'].includes(failure.code)) {
                setRefreshStock(value => value + 1);
                setRefreshPrice(value => value + 1);
            }
        } finally {
            submitting.current = false;
            setSending(false);
        }
    }

    function close() {
        if (sending) return;
        savePosition();
        continueLater(navigate, previous);
    }

    return <>
        <section className="draft-background" aria-hidden="true">
            <h1>{t('مسوّدة الحجز', 'Reservation draft')}</h1>
            {name && <p><bdi>{name}</bdi></p>}
        </section>
        <dialog ref={dialog} className="draft-dialog" aria-labelledby="draft-title" onCancel={event => {
            if (event.target !== event.currentTarget) return;
            event.preventDefault();
            close();
        }}
            onClick={event => {
                if (event.target !== event.currentTarget) return;
                const rect = event.currentTarget.getBoundingClientRect();
                if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
            }}>
            <form onSubmit={send}>
                <header>
                    <div><h2 id="draft-title">{title}</h2>
                        {name && <p><bdi>{name}</bdi>{pharmacy.address && <> · <bdi>{pharmacy.address}</bdi></>}</p>}
                        <span className="draft-status">{draftStatus}</span>
                        <DraftStatus language={language} slot={'booking.' + pharmacyId} />
                    </div>
                    <button type="button" className="draft-secondary draft-close" aria-label={t('إغلاق المراجعة', 'Close review')}
                        disabled={sending} onClick={close}>×</button>
                </header>
                <div className="draft-body" aria-busy={loadingSelection || sending}>
                    {loadingSelection && <Skeleton variant="compact" label={t('جارٍ التحقّق من التوفر…', 'Checking availability…')} />}
                    {selectionUnavailable && <p className="draft-error" role="alert">{t('تعذّر تحميل المسوّدة. أعد تحميل الصفحة للمحاولة.', 'Could not load the draft. Reload the page to try again.')}</p>}
                    {!!currentCart.length && <div>{currentCart.map(({ listing, quantity }) =>
                        <ReservationDraftLine key={listing.id} {...{ listing, quantity }} busy={sending}
                            onQuantity={value => changeCart(cart.map(line => line.listing.id === listing.id ? { ...line, quantity: value } : line))}
                            onRemove={() => changeCart(cart.filter(line => line.listing.id !== listing.id))} />)}</div>}
                    {!!unavailable.length && <section aria-label={t('عبوات غير متوفرة', 'Unavailable packs')}>
                        <p className="draft-error">{t('أزل العبوات غير المتوفرة قبل الإرسال.', 'Remove unavailable packs before sending.')}</p>
                        {unavailable.map(item => <div className="draft-unavailable" key={item.id}>
                            <bdi>{item.name || item.id}</bdi>
                            <button type="button" className="draft-secondary" disabled={sending}
                                onClick={() => changeCart(cart, unavailable.filter(line => line.id !== item.id))}>{t('إزالة', 'Remove')}</button>
                        </div>)}
                    </section>}
                    <div className="draft-add">
                        <label>{t('أضف دواءً من هذه الصيدلية', 'Add medicine from this pharmacy')}
                            <select value={selected} disabled={sending || loadingSelection || !available.length}
                                onChange={event => setSelected(event.target.value)}>
                                <option value="">{!stock && !stockFailed ? t('جارٍ تحميل العبوات…', 'Loading packs…')
                                    : available.length ? t('اختر العبوة', 'Choose a pack')
                                        : t('لا توجد عبوات أخرى متوفرة', 'No other packs available')}</option>
                                {available.map(listing => <option key={listing.id} value={listing.id}>
                                    {[draftMedicineName(listing.medicine), draftPackSpec(listing.medicine)].filter(Boolean).join(' · ')}
                                </option>)}
                            </select>
                        </label>
                        <button type="button" className="draft-secondary" disabled={!selected || sending} onClick={() => {
                            const listing = available.find(item => String(item.id) === selected);
                            if (listing) changeCart([...cart, { listing, quantity: 1 }]);
                            setSelected('');
                        }}>{t('إضافة', 'Add')}</button>
                    </div>
                    {stockFailed && <p className="draft-error"><Toast error>{t('تعذّر تحميل العبوات المتوفرة.', 'Could not load available packs.')}</Toast>{' '}
                        <button type="button" className="draft-secondary" onClick={() => setRefreshStock(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button>
                    </p>}
                    {requiresDocuments && <section className="draft-documents" aria-labelledby="draft-documents-title">
                        <h3 id="draft-documents-title">{t('مرفقات الحجز', 'Reservation documents')}</h3>
                        <p>{t('أرفق صورة الوصفة الطبية وهوية المستلم، وأحضر الأصلين عند الاستلام.',
                            'Attach the prescription and pickup person’s ID. Bring both originals when collecting your reservation.')}</p>
                        <div className="draft-document-grid">
                            {Object.keys(noDocuments).map(kind => <ReservationDraftDocument key={kind} kind={kind}
                                label={kind === 'prescription' ? t('صورة الوصفة', 'Prescription image') : t('صورة الهوية', 'ID image')}
                                file={documents[kind]} busy={sending} onChange={file => {
                                    setNotice('');
                                    setDocuments(current => ({ ...current, [kind]: file }));
                                }} />)}
                        </div>
                    </section>}
                    <fieldset className="draft-payment">
                        <legend>{t('طريقة الدفع', 'Payment method')}</legend>
                        <label><input type="radio" name="payment-display" checked readOnly />{t('نقدًا عند الاستلام', 'Cash at pickup')}</label>
                        <label><input type="radio" name="payment-display" disabled aria-describedby="draft-card-note" />{t('بطاقة أونلاين', 'Online card')}</label>
                    </fieldset>
                    <p id="draft-card-note" className="draft-help">{t('يظهر خيار البطاقة بعد الموافقة للحجوزات المؤهلة.', 'Card checkout appears after approval for eligible reservations.')}</p>
                    {Boolean(error && !selectionUnavailable) && <Toast error>{error}</Toast>}
                    {notice && !limitReached && <Toast error>{notice}</Toast>}
                    {limitReached && <div className="draft-error" role="alert">
                        {apiError({ code: 'active_reservation_limit' })}{' '}
                        <a className="draft-secondary" href={'/my-reservations?lang=' + language}>{t('افتح حجوزاتي', 'Open My reservations')}</a>
                    </div>}
                    {quoteError && <div className="draft-error"><Toast error>{quoteError}</Toast>{' '}
                        <button type="button" className="draft-secondary" onClick={() => {
                            setRefreshStock(value => value + 1);
                            setRefreshPrice(value => value + 1);
                        }}>{t('إعادة المحاولة', 'Try again')}</button>
                    </div>}
                    {!quoteError && !notice && !loadingSelection && (!cart.length || (requiresDocuments && !hasDocuments))
                        && <p className="draft-help" role="status">{!cart.length
                            ? t('أضف عبوة واحدة على الأقل.', 'Add at least one pack.')
                            : t('أرفق الصورتين قبل إرسال الطلب.', 'Attach both images before sending.')}</p>}
                </div>
                <footer>
                    <div className="draft-total" aria-live="polite"><span>{t('الإجمالي', 'Total')}</span>
                        <strong><bdi>{pricing ? pricing.currency + ' ' + draftAmount(pricing.total) : '—'}</bdi></strong>
                        {pricing && <small>{t('يشمل رسوم خدمة موجود', 'Includes Mawjood service fee')} <bdi>({draftAmount(pricing.service_fee)})</bdi></small>}
                    </div>
                    <button type="button" className="draft-secondary" disabled={sending} onClick={close}>{t('أكمل لاحقًا', 'Continue later')}</button>
                    <button type="submit" className="draft-primary" aria-busy={sending} disabled={!canSend}>
                        {sending ? t('جارٍ إرسال الطلب…', 'Sending request…') : t('إرسال طلب الحجز', 'Send reservation request')}
                    </button>
                </footer>
            </form>
        </dialog>
    </>;
}
