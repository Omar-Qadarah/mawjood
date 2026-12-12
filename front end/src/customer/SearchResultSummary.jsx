import { MedicinePackageImage } from './CatalogCard';
import { directoryImage } from './directoryImage';

export default function SearchResultSummary({ medicines, selectedId, onPick, onReset, arabic }) {
    const list = [...medicines.values()];
    const medicine = medicines.get(String(selectedId)) ?? list[0];
    if (!medicine) return null;
    const display = arabic ? medicine.name_ar || medicine.name_en : medicine.name_en || medicine.name_ar;
    const ingredients = medicine.ingredients?.map(item => arabic ? item.name_ar || item.name_en : item.name_en || item.name_ar).join(arabic ? '، ' : ', ');
    const spec = [medicine.strength_text, Number(medicine.pack_size) ? Number(medicine.pack_size) + ' ' + (medicine.pack_unit ?? '') : ''].filter(Boolean).join(' · ');
    return <article className="reference-searched-pack">
        <div className="reference-searched-art">
            {medicine.photo_url ? <MedicinePackageImage photo={directoryImage(medicine.photo_url)} loading="eager" />
                : <span className="reference-searched-carton" aria-hidden="true"><strong><bdi>{display}</bdi></strong><small><bdi>{spec}</bdi></small></span>}
        </div>
        <div>
            <h2><bdi>{display}</bdi></h2>
            {ingredients && <p>{arabic ? 'المادة الفعالة' : 'Active ingredient'} · <bdi>{ingredients}</bdi></p>}
            {spec && <strong><bdi>{spec}</bdi></strong>}
            {onReset ? <button type="button" className="search-pack-reset" onClick={onReset}>
                {arabic ? 'عرض كل النتائج' : 'Show all results'}
            </button> : (list.length > 1 || selectedId) && <label>{arabic ? 'اختر العبوة' : 'Choose a pack'}
                <select value={selectedId ?? ''} onChange={event => onPick(event.target.value || null)}>
                    <option value="">{arabic ? 'كل العبوات المطابقة' : 'All matching packages'}</option>
                    {list.map(item => <option key={item.id} value={item.id}>
                        {[arabic ? item.name_ar || item.name_en : item.name_en || item.name_ar, item.strength_text,
                            Number(item.pack_size) ? Number(item.pack_size) + ' ' + (item.pack_unit ?? '') : ''].filter(Boolean).join(' · ')}
                    </option>)}
                </select>
            </label>}
        </div>
    </article>;
}

