import AppActions from '../../pwa/AppActions';
import './customerHomeFooter.css';

export default function CustomerHomeFooter({ language, searchTarget = '#home-search' }) {
    const ar = language === 'ar';
    const t = (a, b) => ar ? a : b;
    const home = searchTarget === '#home-search' ? '' : '/?lang=' + language;
    return <footer className="reference-home-footer">
        <div className="mobile-foot">
            <a className="reference-brand" href={home + '#home-top'}>
                <span className="reference-mark" aria-hidden="true" />{t('موجود', 'Mawjood')}
            </a>
            <nav aria-label={t('روابط التذييل', 'Footer links')}>
                <a href={'/about?lang=' + language + '#privacy'}>{t('الخصوصية', 'Privacy')}</a>
                <a href={'/about?lang=' + language}>{t('عن موجود', 'About Mawjood')}</a>
                <a href={home + '#home-pickup'}>{t('الأسئلة الشائعة', 'FAQs')}</a>
            </nav>
            <bdi>© {new Date().getFullYear()} {t('موجود', 'Mawjood')}</bdi>
        </div>
        <div className="reference-foot-inner">
            <div className="reference-foot-lead">
                <a className="reference-brand" href={home + '#home-top'}><span className="reference-mark" aria-hidden="true" />{t('موجود', 'Mawjood')}</a>
                <p>{t('اعثر على عبوتك وقارن بين الصيدليات القريبة قبل الاستلام.', 'Find your pack and compare nearby pharmacies before pickup.')}</p>
                <AppActions language={language} />
            </div>
            <nav aria-label={t('التنقل في الصفحة', 'Page navigation')}>
                <div><h2>{t('استكشف', 'Explore')}</h2>
                    <a href={searchTarget}>{t('البحث عن دواء', 'Find medicine')}</a>
                    <a href={'/medicine-directory?lang=' + language}>{t('دليل الأدوية', 'Medicine directory')}</a>
                    <a href={'/pharmacy-directory?lang=' + language}>{t('دليل الصيدليات', 'Pharmacy directory')}</a>
                    <a href={'/about?lang=' + language}>{t('عن موجود', 'About Mawjood')}</a></div>
                <div><h2>{t('دليل الاستلام', 'Pickup guide')}</h2>
                    <a href={home + '#home-how'}>{t('طريقة الحجز', 'How to reserve')}</a><a href={home + '#home-pickup'}>{t('الأسئلة الشائعة', 'Common questions')}</a></div>
                <div><h2>{t('للصيدليات', 'For pharmacies')}</h2>
                    <a href={'/for-pharmacies?lang=' + language}>{t('انضم بصيدليتك', 'Bring your pharmacy')}</a></div>
            </nav>
        </div>
        <div className="reference-foot-end"><span>{t('موجود · الأردن', 'Mawjood · Jordan')}</span>
            <a href="https://www.openstreetmap.org/copyright" dir="ltr">© OpenStreetMap contributors</a>
        </div>
    </footer>;
}
