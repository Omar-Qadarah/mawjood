import useAnchoredPopover from '../hooks/useAnchoredPopover';
import BarcodeButton from './BarcodeButton.jsx';
import CustomerIcon from './CustomerIcon.jsx';
import SmartMedicineButton from './SmartMedicineButton.jsx';
import './medicine-search-tools.css';

export default function MedicineSearchTools({ language, value, onResult, onScan, prescription, disabled }) {
    const { id, trigger, menu, onToggle, close } = useAnchoredPopover(undefined, 'bottom');
    const ar = language === 'ar';
    const label = ar ? 'طرق البحث' : 'Search options';
    const smart = <SmartMedicineButton {...{ language, value, onResult, disabled }} />;

    if (!onScan && !prescription) return smart;

    return <>
        <button type="button" className="medicine-tools-trigger" ref={trigger} popoverTarget={id}
            disabled={disabled} aria-label={label} title={label}>
            <CustomerIcon name="plus" /><span>{label}</span>
        </button>
        <div className="medicine-tools" role="group" aria-label={label} id={id} popover="auto" ref={menu}
            onToggle={onToggle} onClick={event => { if (event.target.closest('button, a')) close(); }}>
            {onScan && <BarcodeButton language={language} onResult={onScan} disabled={disabled} />}
            {smart}
            {prescription && <a href={prescription}>
                <CustomerIcon name="scan" />{ar ? 'قراءة وصفة طبية' : 'Read prescription'}
            </a>}
        </div>
    </>;
}
