import { useState } from 'react';
import { homeMedicineHref, homeMedicineName, homeMedicineSpec } from './customerHomeMedicine';

const stages = [
    [['ابحث عن الدواء', 'Search for medicine'], ['دليل الأدوية', 'Medicine directory'], ['الاسم والتركيز والعبوة', 'Name, strength and pack size'],
        ['ابحث عن اسم الدواء أو المادة الفعالة واختر العبوة.', 'Search for a medicine or active ingredient, then choose the pack.']],
    [['قارن الصيدليات', 'Compare pharmacies'], ['الصيدليات القريبة', 'Nearby pharmacies'], ['التوفر والسعر والمسافة', 'Availability, price and distance'],
        ['قارن الصيدليات التي تعرض العبوة، واختر ما يناسبك.', 'Compare the pharmacies listing the pack and choose one that suits you.']],
    [['استلم حجزك', 'Pick up your reservation'], ['حجز مؤكّد', 'Reservation confirmed'], ['رمز الاستلام ٤٢١٦', 'Pickup code 4216'],
        ['راجع موعد الاستلام وأظهر الرمز للصيدلي.', 'Check the pickup deadline and show the code at the pharmacy.']],
];

export default function CustomerHomeWorkflow({ language, medicine }) {
    const [step, setStep] = useState(0);
    const index = Number(language === 'en');
    const t = (ar, en) => index ? en : ar;
    const [, title, value, description] = stages[step];
    const medicineName = medicine ? homeMedicineName(medicine, language) : '';
    return <section id="home-how" className="reference-home-workflow" aria-labelledby="home-how-title">
        <div><h2 id="home-how-title">{t('من البحث إلى الاستلام', 'From search to pickup')}</h2>
            <p>{t('تحقّق من توفر عبوتك في الصيدليات قبل أن تتوجّه إليها.', 'Check which pharmacies have your pack in stock before you head out.')}</p>
            <div className="reference-workflow-steps" role="group" aria-labelledby="home-how-title">
                {stages.map(([label], position) => <button type="button" key={label[1]} onClick={() => setStep(position)}
                    aria-pressed={step === position}>{label[index]}</button>)}
            </div>
        </div>
        <div className="reference-workflow-sample" aria-live="polite">
            <p className="reference-sample-label">{t('مثال على الحجز', 'Reservation example')}</p>
            <div className="reference-sample-body"><strong>{step === 0 && medicine ? medicineName : title[index]}</strong>
                <span>{step === 0 && medicine ? homeMedicineSpec(medicine, language) : value[index]}</span></div>
            <p>{description[index]}</p>
            <a className="reference-sample-action" href={homeMedicineHref(medicine, language)}>
                {medicine ? t('جرّب البحث عن ', 'Search for ') + medicineName : t('البحث عن دواء', 'Find medicine')}
            </a>
        </div>
    </section>;
}

