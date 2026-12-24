import CustomerIcon from './CustomerIcon';
import SmartMedicineButton from './SmartMedicineButton';

export default function MedicineSearchInput({ inline, language, smartDisabled, onResult, ...input }) {
    return <div className={inline ? 'smart-medicine-query smart-medicine-inline' : 'smart-medicine-query'}>
        {!inline && <CustomerIcon name="search" />}
        <input type="search" {...input} />
        <SmartMedicineButton language={language} disabled={smartDisabled} value={input.value} onResult={onResult} />
    </div>;
}
