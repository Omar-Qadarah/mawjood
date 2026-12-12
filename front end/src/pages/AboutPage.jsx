import '../customer/information.css';
import '../customer/site.css';
import '../customer/booking-theme.css';
import CustomerLayout from '../layouts/CustomerLayout.jsx';

export default function AboutPage(page) {
    const { language } = page;
    const arabic = language === 'ar';
    const title = arabic ? 'عن موجود' : 'About Mawjood';
    return <CustomerLayout page={page} footer>
        <main className="information-wrap">
            <nav className="information-crumb" aria-label={arabic ? 'مسار الصفحة' : 'Breadcrumb'}>
                <a href={'/?lang=' + language}>{arabic ? 'الرئيسية' : 'Home'}</a>
                <span aria-hidden="true">›</span><span aria-current="page">{title}</span>
            </nav>

            <section className="information-hero">
                <div>
                    <h1>{title}</h1>
                    <p>{arabic ? 'يساعدك موجود في العثور على دوائك لدى صيدلية في الأردن وحجزه للاستلام بعد تأكيد الصيدلية.' : 'Mawjood helps you find medicine at a pharmacy in Jordan and reserve it for pickup after the pharmacy confirms.'}</p>
                    <div className="information-actions">
                        <a className="information-button" href={'/reserve?lang=' + language}>{arabic ? 'ابحث عن دواء' : 'Search medicines'}</a>
                        <a className="information-button secondary" href={'/pharmacy-directory?lang=' + language}>{arabic ? 'تصفّح الصيدليات' : 'Browse pharmacies'}</a>
                    </div>
                </div>
                <div className="information-preview">
                    <div className="information-panel">
                        <h2>{arabic ? 'خطّط لزيارة الصيدلية' : 'Plan your pharmacy visit'}</h2>
                        <p>{arabic ? 'تحقّق من الموقع وساعات العمل والتوفر قبل أن تذهب.' : 'Check the location, opening hours, and reported availability before you go.'}</p>
                    </div>
                </div>
            </section>
            <section className="information-section" aria-labelledby="about-trust">
                <h2 id="about-trust">{arabic ? 'التوفر والخصوصية' : 'Availability and privacy'}</h2>
                <div className="information-cards information-cards-three">
                    <article className="information-panel">
                        <h3>{arabic ? 'توفر الأدوية' : 'Medicine availability'}</h3>
                        <p>{arabic ? 'تُبلّغ الصيدليات عن التوفر، وقد يتغيّر قبل الاستلام. أكّد التفاصيل مع الصيدلية.' : 'Pharmacies report their stock. Availability can change, so confirm details with the pharmacy.'}</p>
                    </article>
                    <article className="information-panel" id="privacy">
                        <h3>{arabic ? 'الخصوصية' : 'Privacy'}</h3>
                        <p>{arabic ? 'يستخدم البحث القريب موقع عنوانك المحفوظ لحساب المسافة إلى الصيدليات.' : 'Nearby search uses your saved address to calculate the distance to pharmacies.'}</p>
                    </article>
                    <article className="information-panel" id="contact">
                        <h3>{arabic ? 'تواصل مع صيدلية' : 'Contact a pharmacy'}</h3>
                        <p>{arabic ? 'تجد وسائل الاتصال والاتجاهات في صفحة الصيدلية.' : 'Find contact details and directions on each pharmacy’s profile.'}</p>
                        <a className="information-link" href={'/pharmacy-directory?lang=' + language}>{arabic ? 'افتح دليل الصيدليات' : 'Open the pharmacy directory'}</a>
                    </article>
                </div>
            </section>
            <section className="information-panel information-split information-enquiry">
                <div><h2>{arabic ? 'هل تدير صيدلية؟' : 'Do you run a pharmacy?'}</h2>
                <p>{arabic ? 'تعرّف على طريقة إدراج صيدليتك وإدارة المخزون والحجوزات.' : 'See how to list your pharmacy and manage stock and pickup requests.'}</p></div>
                <div className="information-actions"><a className="information-button" href={'/for-pharmacies?lang=' + language}>{arabic ? 'للصيدليات' : 'For pharmacies'}</a></div>
            </section>
        </main>
    </CustomerLayout>;
}
