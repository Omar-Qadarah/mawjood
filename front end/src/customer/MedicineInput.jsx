import DirectoryInput from './DirectoryInput';
import { MedicinePackageImage } from './CatalogCard';
import { directoryImage } from './directoryImage';
import { medicinePackFormatters } from './medicine-pack-format';

const formats = { ar: medicinePackFormatters('ar'), en: medicinePackFormatters('en') };

function PackagePreview({ item, language }) {
    const { strengthFor, sizeFor } = formats[language];
    const generic = item.generic?.[language === 'ar' ? 1 : 0] || item.generic?.[0];
    const strength = strengthFor({ strength_text: item.strength });
    const size = sizeFor(item);
    return <>
        <MedicinePackageImage maxWidth={72} photo={directoryImage(item.photo)} decoding="async" />
        <span className="medicine-hint-name"><bdi>{item.term}</bdi>
            <small>{[generic, strength].filter(Boolean).join(' · ')}</small>
        </span>
        {size && <span className="medicine-hint-size">{size}</span>}
    </>;
}

export default function MedicineInput(props) {
    return <DirectoryInput {...props} Preview={PackagePreview} />;
}
