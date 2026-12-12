import '../resources/css/feedback.css';
import { createRoot } from 'react-dom/client';
import AuthPage from './components/auth/AuthPage.jsx';

const mount = document.getElementById('mawjood-admin');
createRoot(mount).render(<AuthPage mode={mount.dataset.mode} sessionRole={mount.dataset.sessionRole}
    language={document.documentElement.lang} />);
