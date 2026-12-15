import '../styles/portalBadges.css';
import '../css/feedback.css';
import { laravelSettings } from '../services/laravel.js';
import AdminLayout from '../components/layout/AdminLayout.jsx';

export default function AdminPage({ name, avatar }) {
    return <AdminLayout accountName={name} accountAvatar={avatar}
        loginUrl={laravelSettings.adminLoginUrl} logoutUrl={laravelSettings.logoutUrl} />;
}
