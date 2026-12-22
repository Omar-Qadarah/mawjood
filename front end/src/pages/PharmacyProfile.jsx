import CustomerLayout from '../layouts/CustomerLayout.jsx';
import Content from '../customer/PharmacyProfile.jsx';
import CustomerHomeFooter from '../components/auth/CustomerHomeFooter.jsx';

export default function PharmacyProfile(page) {
    return <CustomerLayout page={page}>
        <div id="pharmacy-content">
            <Content {...page} />
        </div>
        <PhotoCredit credit={page.photoCredit} arabic={page.language === 'ar'} />
        <CustomerHomeFooter language={page.language} searchTarget={'/reserve?lang=' + page.language + '#medicine-query'} />
    </CustomerLayout>;
}

function PhotoCredit({ credit, arabic }) {
    if (!credit) return null;
    return <p className="pharmacy-profile-credit"><small>
        {credit.generated ? (arabic ? 'صورة توضيحية للواجهة مولّدة بالذكاء الاصطناعي' : 'AI-generated storefront illustration') : <>
            <a href={credit.source}>{credit.interior
                ? (arabic ? 'صورة من داخل الصيدلية' : 'Pharmacy interior')
                : (arabic ? 'صورة واجهة الصيدلية' : 'Storefront photo')}</a>{' '}
            {credit.author_url ? <>by <a href={credit.author_url}>{credit.credit}</a></> : credit.credit ?? '© Grab and KartaView Contributors'}
            {' · '}{credit.provider ?? (credit.demo_only ? (arabic ? 'صورة توضيحية' : 'Illustrative image')
                : <a href={credit.license ?? 'https://creativecommons.org/licenses/by-sa/4.0/'}>CC BY-SA 4.0</a>)}
        </>}
    </small></p>;
}
