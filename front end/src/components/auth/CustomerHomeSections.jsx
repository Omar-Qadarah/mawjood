import CustomerHomeGovernorates from './CustomerHomeGovernorates';
import CustomerHomeMedicineShelf from './CustomerHomeMedicineShelf';
import CustomerHomePickupGuide from './CustomerHomePickupGuide';
import CustomerHomeWorkflow from './CustomerHomeWorkflow';

export default function CustomerHomeSections({ language, governorates, medicines, active, onSelect }) {
    return <div className="reference-home-sections">
        <CustomerHomeGovernorates {...{ language, governorates, active, onSelect }} />
        <CustomerHomeMedicineShelf {...{ language, medicines }} />
        <CustomerHomeWorkflow language={language} medicine={medicines[0]} />
        <CustomerHomePickupGuide language={language} />
    </div>;
}

