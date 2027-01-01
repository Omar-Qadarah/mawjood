import { OpeningHours, InsuranceProviders } from '../components/PharmacyInformation';
import { cityLabel } from '../features/pharmacies/pharmacyData.js';

export default function PharmacyProfileInformation({ profile, language }) {
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    return <section className="pharmacy-profile-panel pharmacy-profile-information" aria-labelledby="pharmacy-information">
        <h2 id="pharmacy-information">{t('معلومات الصيدلية', 'Pharmacy information')}</h2>
        <div className="pharmacy-profile-info-grid">
            <section>
                <h3>{t('الاتصال والعنوان', 'Contact and address')}</h3>
                <dl>
                    <div><dt>{t('العنوان', 'Address')}</dt><dd><bdi>{profile.address || cityLabel(profile.city, language)}</bdi></dd></div>
                    <div><dt>{t('الهاتف', 'Phone')}</dt><dd>{profile.phone
                        ? <a className="pharmacy-profile-phone" href={'tel:' + profile.phone.replace(/[^+\d]/g, '')}><bdi>{profile.phone}</bdi></a>
                        : t('غير متوفر', 'Unavailable')}</dd></div>
                    {profile.jfdaNumber && <div><dt>{t('رقم الترخيص', 'Licence number')}</dt><dd><bdi>{profile.jfdaNumber}</bdi></dd></div>}
                </dl>
            </section>
            <section>
                <h3>{t('ساعات العمل', 'Opening hours')} <small>{t('بتوقيت عمّان', 'Amman time')}</small></h3>
                {profile.sampleOpeningHours && <small>{t('ساعات عمل تقديرية', 'Estimated hours')}</small>}
                <OpeningHours hours={profile.openingHours} ar={ar} />
            </section>
            <InsuranceProviders key={profile.id} insurers={profile.insurers} ar={ar} />
        </div>
    </section>;
}
