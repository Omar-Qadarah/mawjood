import { useState } from 'react';
import SmartSearchDialog from './SmartSearchDialog.jsx';
import BarcodeCamera from './BarcodeCamera.jsx';

export default function BarcodeButton({ language, disabled, onResult }) {
    const [camera, setCamera] = useState(null);
    const arabic = language === 'ar';
    const label = arabic ? 'مسح باركود الدواء' : 'Scan medicine barcode';
    const close = () => setCamera(null);

    return <span className="smart-medicine-control">
        <button type="button" disabled={disabled} aria-haspopup="dialog" title={label} aria-label={label}
            onClick={event => setCamera({ theme: event.currentTarget.closest('[data-theme]')?.dataset.theme ?? document.documentElement.dataset.customerTheme })}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <path d="M7 4H3v4m14-4h4v4M3 16v4h4m14-4v4h-4M7 8v8m3-8v8m4-8v8m3-8v8" />
            </svg>
        </button>
        {camera && <SmartSearchDialog arabic={arabic} theme={camera.theme} onCancel={close} heading={label}>
            <BarcodeCamera arabic={arabic} onCancel={close} onResult={code => { close(); onResult(code); }} />
        </SmartSearchDialog>}
    </span>;
}

