import './css/customer-fonts.css';
import './pwa/client';
import { createRoot } from 'react-dom/client';
import './components/fields/filePicker.css';
import './components/fields/fieldFocus.css';
import './styles/mobile.css';
import './styles/motion.css';
import './mobileInteractions';
import App from './App.jsx';

const root = document.getElementById('app');
if (root) createRoot(root).render(<App />);
