import SizeSelect from '../components/fields/PageSizeField';

export const distances = [2, 5, 10, 20];
export const pageSizes = [6, 12, 24];

export function PageSizeField({ value, onChange, label, sizes = pageSizes }) {
    return <SizeSelect className="medicine-page-size" {...{ value, onChange, label, sizes }} />;
}
