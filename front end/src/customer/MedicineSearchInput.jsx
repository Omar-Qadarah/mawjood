import MedicineSearchTools from './MedicineSearchTools.jsx';
import CustomerIcon from './CustomerIcon';

export default function MedicineSearchInput({ inline, language, smartDisabled, onResult, onScan, ...input }) {
    return <div className={inline ? 'smart-medicine-query smart-medicine-inline' : 'smart-medicine-query'}>
        {!inline && <CustomerIcon name="search" />}
        <input type="search" {...input} />
        <MedicineSearchTools language={language} disabled={smartDisabled} value={input.value} onScan={onScan} onResult={onResult} />
    </div>;
}
