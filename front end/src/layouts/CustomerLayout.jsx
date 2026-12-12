import CustomerHeader from '../customer/CustomerHeader.jsx';

export default function CustomerLayout({ page, children, footer = false }) {
    return <>
        <div data-reference-customer-header=""><CustomerHeader {...page} /></div>
        {children}
        {footer && <Footer language={page.language} />}
    </>;
}

function Footer({ language }) {
    const arabic = language === 'ar';
    return <footer className="customer-footer">
        <div className="customer-footer-inner">
            <div className="customer-footer-grid">
                <div className="customer-footer-brand">
                    <a className="customer-brand" href={'/?lang=' + language}><span className="site-pin" aria-hidden="true"></span>{arabic ? 'موجود' : 'Mawjood'}</a>
                    <p>{arabic ? 'اعرف الصيدلية التي يتوفر لديها دواؤك قبل أن تذهب.' : 'Find the pharmacy that has your medicine, before you go.'}</p>
                </div>
                <nav aria-labelledby="footer-product">
                    <h2 id="footer-product">{arabic ? 'الخدمات' : 'Product'}</h2>
                    <a href={'/reserve?lang=' + language}>{arabic ? 'البحث عن الأدوية' : 'Search medicines'}</a>
                    <a href={'/for-pharmacies?lang=' + language}>{arabic ? 'للصيدليات' : 'For pharmacies'}</a>
                    <a href={'/owner?lang=' + language}>{arabic ? 'لوحة التحكم' : 'Dashboard'}</a>
                </nav>
                <nav aria-labelledby="footer-company">
                    <h2 id="footer-company">{arabic ? 'الشركة' : 'Company'}</h2>
                    <a href={'/about?lang=' + language}>{arabic ? 'عن موجود والثقة' : 'About and trust'}</a>
                    <a href={'/about?lang=' + language + '#privacy'}>{arabic ? 'الخصوصية' : 'Privacy'}</a>
                    <a href={'/about?lang=' + language + '#contact'}>{arabic ? 'تواصل معنا' : 'Contact'}</a>
                </nav>
                <aside className="customer-footer-notice">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/></svg>
                    <p>{arabic ? 'تُقدّم الصيدليات معلومات التوفر وقد تتغير. يرجى التأكد من الصيدلي. لا يبيع موجود الأدوية ولا يصرفها.' : 'Availability is reported by pharmacies and may change. Please confirm with your pharmacist. Mawjood does not sell or dispense medicine.'}</p>
                </aside>
            </div>
            <p className="customer-footer-copyright">© {new Date().getFullYear()} {arabic ? 'موجود' : 'Mawjood'}</p>
        </div>
    </footer>;
}
