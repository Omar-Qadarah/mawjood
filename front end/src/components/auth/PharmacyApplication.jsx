import { useEffect, useState } from 'react';
import PharmacyEditor from '../../features/pharmacies/PharmacyEditor.jsx';
import { insuranceCompanies, savePharmacy } from '../../features/pharmacies/pharmacyApi.js';
import '../../features/pharmacies/pharmacies.css';

export default function PharmacyApplication({ language, theme }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const [companies, setCompanies] = useState(null);
    const [revision, setRevision] = useState(0);
    const [submitted, setSubmitted] = useState(null);

    useEffect(() => {
        const controller = new AbortController();
        insuranceCompanies(controller.signal).then(data => {
            if (!controller.signal.aborted) setCompanies({ data });
        }).catch(() => {
            if (!controller.signal.aborted) setCompanies({ error: true });
        });
        return () => controller.abort();
    }, [revision]);

    async function submit(payload, photos) {
        const id = await savePharmacy(null, null, payload, photos);
        setSubmitted({ id, ar: payload.name_ar, en: payload.name_en });
        window.scrollTo({ top: 0 });
    }

    return <main className="account-application owner-layout" data-theme={theme} dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <section className="owner-today owner-my-pharmacies" aria-labelledby="pharmacy-application-title">
            <header className="account-application-heading">
                <p>{t('صيدلياتي', 'My pharmacies')}</p>
                <h1 id="pharmacy-application-title">{t('إضافة صيدلية', 'Add a pharmacy')}</h1>
                <p>{t('تظهر الصيدلية بعد موافقة إدارة المنصة على الطلب.', 'The pharmacy is listed after the administrator approves the request.')}</p>
            </header>
            {submitted ? <section className="account-application-result" role="status">
                <span className="managed-status" data-review="pending">{t('بانتظار الموافقة', 'Awaiting approval')}</span>
                <h2>{submitted[language]}</h2>
                <p>{t('أُرسل الطلب إلى مسؤول النظام للمراجعة.', 'The request was sent for admin review.')}</p>
                <a className="account-link" href={'/owner?' + new URLSearchParams({ view: 'my-pharmacies', pharmacy: submitted.id, lang: language })}>
                    {t('متابعة الطلب في صيدلياتي', 'Track the request in My pharmacies')}
                </a>
            </section> : <PharmacyEditor inline language={language} theme={theme} onSave={submit}
                companies={companies?.data ?? []} companiesLoading={!companies} companiesError={Boolean(companies?.error)}
                onRetryCompanies={() => { setCompanies(null); setRevision(value => value + 1); }} />}
        </section>
    </main>;
}
