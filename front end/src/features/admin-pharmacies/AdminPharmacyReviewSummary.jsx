import Toast from '../../components/Toast.jsx';
import { useEffect, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { request } from '../../services/laravel.js';
import { cityLabel, nameFor, regionLabel } from '../pharmacies/pharmacyData.js';

export default function AdminPharmacyReviewSummary({ pharmacy, language }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const endpoint = '/admin/pharmacies/' + pharmacy.id + '/review-summary';
    const [result, setResult] = useState(null);
    const [pending, setPending] = useState(null);
    const controller = useRef(null);

    useEffect(() => () => controller.current?.abort(), [endpoint, language]);

    async function run(generate) {
        controller.current?.abort();
        const flight = new AbortController();
        controller.current = flight;
        setPending(generate ? 'ai' : 'directory');
        setResult(previous => previous?.data ? { data: previous.data } : null);
        try {
            const response = await request(endpoint, generate
                ? { method: 'POST', body: { language }, signal: flight.signal }
                : { query: { language }, signal: flight.signal });
            if (!flight.signal.aborted) setResult({ data: response.data, fallback: generate && response.data.source !== 'ai' });
        } catch (error) {
            if (!flight.signal.aborted) setResult(previous => ({ ...previous, error: error.status ?? true }));
        } finally {
            if (!flight.signal.aborted) setPending(null);
        }
    }

    return <section className="admin-pharmacy-review-assist" aria-busy={Boolean(pending)}>
        <header>
            <h3>{t('ملخّص المراجعة', 'Review summary')}</h3>
            {result?.data && <span className="admin-review-badge">{result.data.source === 'ai'
                ? t('ذكاء اصطناعي', 'AI-assisted') : t('دليل الصيدليات', 'Directory')}</span>}
        </header>
        <div className="admin-pharmacy-assist-actions">
            <button className="admin-outline" type="button" disabled={Boolean(pending)} onClick={() => run(false)}>
                <AdminIcon name="search" />{t('التحقق من الدليل', 'Check directory')}
            </button>
            <button className="admin-outline" type="button" disabled={Boolean(pending)} onClick={() => run(true)}>
                <AdminIcon name="sparkles" />{t('ملخّص ذكي', 'AI summary')}
            </button>
        </div>
        {pending && <p role="status">{pending === 'ai' ? t('جارٍ إنشاء الملخّص…', 'Generating summary…') : t('جارٍ التحقق من الدليل…', 'Checking directory…')}</p>}
        {result?.error && <Toast error>{result.error === 409
            ? t('يتاح الملخّص للصيدليات قيد المراجعة.', 'Summary is available for pending pharmacies.')
            : result.error === 429 ? t('أعد المحاولة بعد دقيقة.', 'Try again in a minute.')
            : t('تعذّر تحميل ملخّص المراجعة. حاول مرة أخرى.', 'Could not load the review summary. Try again.')}</Toast>}
        {result?.fallback && <Toast tone="warning">{t('تعذّر إنشاء ملخّص الذكاء الاصطناعي. عُرضت نتيجة الدليل.', 'AI summary was unavailable. Showing the directory result.')}</Toast>}
        {result?.data && <>
            <p dir="auto" aria-live="polite">{result.data.summary}</p>
            {result.data.source === 'ai' && result.data.directory_summary && <p dir="auto">{result.data.directory_summary}</p>}
            {result.data.matches.length > 0 && <details>
                <summary>{t('مقارنة التطابقات المحتملة', 'Compare possible matches')} ({result.data.matches.length})</summary>
                <div className="admin-pharmacy-match-list">{result.data.matches.map(match => <dl className="admin-match-card" key={match.id}>
                    <div><dt>{t('الصيدلية', 'Pharmacy')}</dt><dd><bdi>{nameFor(match, language)}</bdi></dd></div>
                    <div><dt>{t('رقم الترخيص', 'Licence number')}</dt><dd><bdi>{match.license_no}</bdi></dd></div>
                    <div><dt>{t('الموقع', 'Location')}</dt><dd>{[...new Set([regionLabel(match.governorate, language), cityLabel(match.city, language)])].join(' · ')}</dd></div>
                    <div><dt>{t('وجه التشابه', 'Match')}</dt><dd>{[match.same_name && t('الاسم', 'Name'), match.same_address && t('العنوان', 'Address')].filter(Boolean).join(' · ')}</dd></div>
                    <div><dt>{t('العنوان', 'Address')}</dt><dd><bdi>{match.address || '—'}</bdi></dd></div>
                </dl>)}</div>
            </details>}
        </>}
    </section>;
}
