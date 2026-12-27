import { useState } from 'react';

export default function MedicineGuide({ pack, language, t, summary }) {
    const [active, setActive] = useState(0);
    const guide = pack.guide;
    const field = key => guide?.[key]?.[language];
    const tabs = [t('نظرة عامة', 'Overview'), t('الاستخدام', 'Use'), t('السلامة', 'Safety'), t('النشرة', 'Leaflet')];
    const missing = t('لم تتوفر معلومات موثّقة لهذه العبوة. راجع النشرة المرفقة أو اسأل الصيدلي.', 'No verified information for this pack. Check the enclosed leaflet or ask a pharmacist.');
    const general = {
        storage: t('اتبع تعليمات الحفظ على العبوة، وأبقِ الدواء بعيدًا عن متناول الأطفال. اسأل الصيدلي عن مدة الصلاحية بعد الفتح أو التحضير.', 'Follow the storage label and keep out of children’s reach. Ask how long the product keeps after opening or mixing.'),
        age: t('العمر المناسب لهذه العبوة غير موثّق. تحقّق مع الصيدلي من التركيز المناسب لعمر الطفل ووزنه قبل الاستخدام.', 'No verified age range for this pack. Check the strength with a pharmacist against the child’s age and weight.'),
        warning: t('أخبر الصيدلي عن أي حساسية أو تفاعل سابق مع الأدوية. راجع النشرة لموانع الاستعمال الخاصة بالمنتج.', 'Tell the pharmacist about previous drug reactions or allergies. Check the pack leaflet for contraindications.'),
        interactions: t('اعرض قائمة أدويتك ومكمّلاتك على الصيدلي للتحقّق من التداخلات قبل الاستخدام.', 'Have your pharmacist check your medicines and supplements for interactions before use.'),
        pregnancy: t('راجعي الطبيب قبل الاستخدام في فترة الحمل أو الرضاعة.', 'Talk to your clinician before use during pregnancy or breastfeeding.'),
    };
    const advice = key => field(key) || (guide && <>{t('إرشاد عام', 'General guidance')} · {general[key]}</>);
    const rows = [
        [[t('نبذة عن الدواء', 'About this medicine'), summary],
            [t('دواعي الاستعمال', 'Uses'), field('uses')]],
        [[t('طريقة الاستعمال', 'How to use'), field('directions')],
            [t('الفئات العمرية', 'Age groups'), advice('age')],
            [t('الحفظ والتخزين', 'Storage'), advice('storage')]],
        [[t('تحذيرات وموانع الاستعمال', 'Warnings and contraindications'), advice('warning')],
            [t('التداخلات الدوائية', 'Interactions'), advice('interactions')],
            [t('الحمل والرضاعة', 'Pregnancy and breastfeeding'), advice('pregnancy')],
            [t('الآثار الجانبية', 'Side effects'), field('effects')]],
        [[t('المراجع والنشرة', 'References and leaflet'), <>
            {t('لم تتوفر نشرة أردنية موثّقة لهذه العبوة. المراجع العامة قد تختلف عن نشرة عبوتك.', 'No verified Jordanian leaflet for this pack. General references may differ from your pack.')}
            {[guide?.source, guide?.reference, 'https://www.fda.gov/drugs/information-consumers-and-patients-drugs/think-it-through-managing-benefits-and-risks-medicines', 'https://medlineplus.gov/ency/patientinstructions/000534.htm'].filter(url => /^https:\/\//.test(url)).map(url =>
                <a href={url} key={url} target="_blank" rel="noopener noreferrer">{new URL(url).hostname} ↗</a>)}
            {guide?.accessed && <small>{t('تاريخ الاطلاع', 'Accessed')} <bdi>{guide.accessed}</bdi></small>}
        </>]],
    ];
    return <>
        <aside className="med-notice">
            <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
                <path d="M12 3 2 21h20L12 3Zm0 6v6m0 2v1" />
            </svg>
            <p><strong>{t('قبل الاستخدام', 'Before use')}</strong> {t('تأكّد من مطابقة التركيز وحجم العبوة لوصفتك، واسأل الصيدلي إذا كان لديك أي استفسار.', 'Check the strength and pack size against your prescription. Ask a pharmacist if unsure.')}</p>
        </aside>
        <section className="med-guide">
            <div role="group" aria-label={t('معلومات الدواء', 'Medicine information')}>
                {tabs.map((tab, index) => <button key={index} type="button" aria-pressed={index === active} onClick={() => setActive(index)}>{tab}</button>)}
            </div>
            <div key={active}>{rows[active].map(([label, content], index) =>
                <details key={index} open={!index}>
                    <summary>{label}</summary>
                    <div>{content || missing}</div>
                </details>)}</div>
        </section>
    </>;
}
