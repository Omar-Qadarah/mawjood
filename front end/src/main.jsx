import './styles/portalBadges.css';
import '../resources/css/feedback.css';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles/ownerPortalStyle.css';

const root = document.getElementById('mawjood-owner');
createRoot(root).render(<App live={Boolean(root.dataset.apiBase)} />);
