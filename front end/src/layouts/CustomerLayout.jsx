import { FavoriteUndo } from '../customer/FavoriteUndo';
import DraftBar from '../customer/DraftBar';
import '../customer/customer-saved.css';
import '../customer/compact-cards.css';
import '../customer/capture-card.css';
import CustomerDock from '../customer/CustomerDock.jsx';
import CustomerHeader from '../customer/CustomerHeader.jsx';
import CustomerHomeFooter from '../components/auth/CustomerHomeFooter.jsx';

export default function CustomerLayout({ page, children, footer = false }) {
    return <>
        <div data-reference-customer-header=""><CustomerHeader {...page} /></div>
        {children}
        {footer && <CustomerHomeFooter language={page.language} searchTarget={'/search?lang=' + page.language + '#medicine-query'} />}
        <FavoriteUndo language={page.language} />
        <CustomerDock avatar={page.avatar} language={page.language} role={page.role} />
        {(!page.role || page.role === 'customer') && <DraftBar language={page.language} />}
    </>;
}
