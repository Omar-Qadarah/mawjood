import '../customer/information.css';
import CustomerIcon from '../customer/CustomerIcon';
import '../customer/booking-theme.css';
import CustomerLayout from '../layouts/CustomerLayout.jsx';

export default function AboutPage(page) {
    const { language } = page;
    const arabic = language === 'ar';
    const title = arabic ? 'عن موجود' : 'About Mawjood';
    return <CustomerLayout page={page} footer>
        <main className="information-wrap">
            <section className="information-hero" aria-labelledby="about-title">
                <div>
                    <span className="information-kicker">{title}</span>
                    <h1 id="about-title">{arabic ? 'اعرف وين دواؤك قبل ما تطلع' : 'Find your medicine before you leave home'}</h1>
                    <p>{arabic ? 'يساعدك موجود تلاقي الدواء الموصوف في صيدلية قريبة بالأردن، وتحجزه للاستلام بعد تأكيد الصيدلية.' : 'Mawjood helps you find your prescribed medicine at nearby pharmacies in Jordan. Reserve it and wait for confirmation before heading out.'}</p>
                    <div className="information-actions">
                        <a className="information-button" href={'/search?lang=' + language}>{arabic ? 'ابحث عن دواء' : 'Search medicines'}</a>
                        <a className="information-button secondary" href={'/pharmacy-directory?lang=' + language}>{arabic ? 'تصفّح الصيدليات' : 'Browse pharmacies'}</a>
                    </div>
                </div>
            </section>
            <section className="information-section" aria-labelledby="about-trust">
                <h2 id="about-trust">{arabic ? 'التوفر والخصوصية' : 'Availability and privacy'}</h2>
                <div className="information-cards">
                    <article>
                        <CustomerIcon name="pill" />
                        <h3>{arabic ? 'توفر الأدوية' : 'Medicine availability'}</h3>
                        <p>{arabic ? 'تُبلّغ الصيدليات عن التوفر، وقد يتغيّر قبل الاستلام. أكّد التفاصيل مع الصيدلية.' : 'Pharmacies report their stock. Availability can change, so confirm details with the pharmacy.'}</p>
                    </article>
                    <article id="privacy">
                        <CustomerIcon name="account" />
                        <h3>{arabic ? 'الخصوصية' : 'Privacy'}</h3>
                        <p>{arabic ? 'يستخدم البحث القريب موقع عنوانك المحفوظ لحساب المسافة إلى الصيدليات.' : 'Nearby search uses your saved address to calculate the distance to pharmacies.'}</p>
                    </article>
                    <article id="contact">
                        <CustomerIcon name="pharmacy" />
                        <h3>{arabic ? 'تواصل مع صيدلية' : 'Contact a pharmacy'}</h3>
                        <p>{arabic ? 'تجد وسائل الاتصال والاتجاهات في صفحة الصيدلية.' : 'Find contact details and directions on each pharmacy’s profile.'}</p>
                    </article>
                </div>
            </section>
            <section className="information-enquiry">
                <div><h2>{arabic ? 'هل تدير صيدلية؟' : 'Do you run a pharmacy?'}</h2>
                <p>{arabic ? 'تعرّف على طريقة إدراج صيدليتك وإدارة المخزون والحجوزات.' : 'See how to list your pharmacy and manage stock and pickup requests.'}</p></div>
                <div className="information-actions"><a className="information-button secondary" href={'/for-pharmacies?lang=' + language}>{arabic ? 'للصيدليات' : 'For pharmacies'}</a></div>
            </section>
        </main>
    </CustomerLayout>;
}
