import { createRoot } from 'react-dom/client';
import CustomerHeader from './CustomerHeader.jsx';

const mount = document.querySelector('[data-reference-customer-header]');
if (mount) createRoot(mount).render(<CustomerHeader {...mount.dataset} />);
