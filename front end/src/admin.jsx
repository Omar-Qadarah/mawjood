import './styles/portalBadges.css';
import '../resources/css/feedback.css';
import { createRoot } from 'react-dom/client';
import AdminLayout from './components/layout/AdminLayout.jsx';

const root = document.getElementById('mawjood-admin');
const { accountName, accountAvatar, loginUrl, logoutUrl } = root.dataset;

createRoot(root).render(
    <AdminLayout accountName={accountName} accountAvatar={accountAvatar} loginUrl={loginUrl} logoutUrl={logoutUrl} />,
);
