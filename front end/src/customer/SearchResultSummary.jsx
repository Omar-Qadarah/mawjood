import { MedicinePackageImage } from './CatalogCard';
import { medicinePackFormatters } from './medicine-pack-format';
import { directoryImage } from './directoryImage';

export default function SearchResultSummary({ medicines, selectedId, onPick, onReset, arabic }) {
    const list = [...medicines.values()];
    const medicine = medicines.get(String(selectedId)) ?? list[0];
    if (!medicine) return null;
    const nameFor = item => arabic ? item.name_ar || item.name_en : item.name_en || item.name_ar;
    const display = nameFor(medicine);
    const ingredients = medicine.ingredients?.map(item => arabic ? item.name_ar || item.name_en : item.name_en || item.name_ar).join(arabic ? '، ' : ', ');
    const { strengthFor, sizeFor } = medicinePackFormatters(arabic ? 'ar' : 'en');
    const specFor = item => [strengthFor(item), sizeFor(item)].filter(Boolean).join(' · ');
    const spec = specFor(medicine);
    const sameName = list.every(item => nameFor(item) === display);
    return <article className="reference-searched-pack">
        <div className="reference-searched-art">
            {medicine.photo_url ? <MedicinePackageImage photo={directoryImage(medicine.photo_url)} loading="eager" />
                : <span className="reference-searched-carton" aria-hidden="true"><strong><bdi>{display}</bdi></strong><small><bdi>{spec}</bdi></small></span>}
        </div>
        <div>
            <h2><bdi>{display}</bdi></h2>
            {ingredients && <p>{arabic ? 'المادة الفعالة' : 'Active ingredient'} · <bdi>{ingredients}</bdi></p>}
            {spec && <strong><bdi>{spec}</bdi></strong>}
        </div>
        {onReset ? <button type="button" className="search-pack-reset" onClick={onReset}>
            {arabic ? 'عرض كل النتائج' : 'Show all results'}
        </button> : list.length > 1 ? <label>{arabic ? 'اختر العبوة' : 'Choose a pack'}
            <select value={selectedId ?? ''} onChange={event => onPick(event.target.value || null)}>
                <option value="">{arabic ? 'كل العبوات المطابقة' : 'All matching packages'}</option>
                {list.map(item => <option key={item.id} value={item.id}>
                    {sameName ? specFor(item) || nameFor(item) : [nameFor(item), specFor(item)].filter(Boolean).join(' · ')}
                </option>)}
            </select>
        </label> : selectedId && <button type="button" className="search-pack-reset" onClick={() => onPick(null)}>
            {arabic ? 'كل العبوات المطابقة' : 'All matching packages'}
        </button>}
    </article>;
}

