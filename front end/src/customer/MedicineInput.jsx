import DirectoryInput from './DirectoryInput';
import { MedicinePackageImage } from './CatalogCard';
import { directoryImage } from './directoryImage';

function PackagePreview({ photo }) {
    return <MedicinePackageImage maxWidth={72} photo={directoryImage(photo)} decoding="async" />;
}

export default function MedicineInput(props) {
    return <DirectoryInput {...props} Preview={PackagePreview} />;
}
