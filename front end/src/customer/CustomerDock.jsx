import MobileDock from '../components/layout/MobileDock';
import { useLocation } from 'react-router';
import CustomerIcon from './CustomerIcon';
import './customer-dock.css';

export default function CustomerDock({ language, role, avatar }) {
    const { pathname } = useLocation();
    if ((role && role !== 'customer') || ['/login', '/register', '/forgot-password', '/reset-password'].includes(pathname)) return null;
    const ar = language === 'ar';
    const links = [
        ['/', 'home', 'الرئيسية', 'Home'],
        ['/favorites', 'heart', 'المفضلة', 'Favorites'],
        ['/search', 'search', 'بحث', 'Search'],
        ['/my-reservations', 'bookings', 'حجوزاتي', 'Bookings'],
        role ? ['/my-profile', 'account', 'حسابي', 'Profile'] : ['/login', 'signIn', 'دخول', 'Sign in'],
    ];
    function focusSearch(event) {
        const field = document.getElementById('medicine-query');
        if (!field || pathname !== '/search' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        field.focus();
        field.scrollIntoView({ block: 'nearest' });
    }
    return <div className="customer-dock-space">
        <MobileDock className="customer-dock" aria-label={ar ? 'اختصارات التنقل' : 'Quick navigation'} dir={ar ? 'rtl' : 'ltr'}>
            {links.map(([path, icon, arabic, english]) => <a key={path}
                href={path + '?lang=' + language + (icon === 'search' ? '#medicine-query' : '')}
                target={!role && icon === 'bookings' ? '_self' : undefined}
                onClick={icon === 'search' ? focusSearch : undefined}
                aria-current={pathname === path || (pathname === '/reserve' && icon === 'bookings') ? 'page' : undefined}>
                <span data-icon={icon}><CustomerIcon name={icon} />
                    {icon === 'account' && avatar && <img src={avatar} loading="lazy" alt="" onError={e => { e.currentTarget.hidden = true; }} />}
                </span>{ar ? arabic : english}
            </a>)}
        </MobileDock>
    </div>;
}
