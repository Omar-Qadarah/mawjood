import FilePicker from '../components/fields/FilePicker.jsx';
import { laravelSettings } from '../services/laravel.js';
import SmartMedicineButton from './SmartMedicineButton.jsx';
import { useEffect, useRef, useState } from 'react';
import { Field, Notice } from '../admin/ui';
import { readPrescription } from '../services/prescriptions';
import CustomerDialog from './CustomerDialog.jsx';
import PrescriptionImageViewport from './PrescriptionImageViewport.jsx';

const maxSearchMedicines = 12;
const maxPackageQuantity = 4294967295;
const arabic = laravelSettings.language === 'ar';
const words = arabic ? {
    uploadTitle: 'رفع صورة الوصفة', uploadHelp: 'اقتطع الاسم والرقم الوطني وأي تفاصيل شخصية إن أمكن. أبقِ أسماء الأدوية وتركيزاتها ظاهرة.',
    photo: 'صورة الوصفة', reader: 'قارئ الوصفة', local: 'Ollama المحلي',
    note: 'يُرسل هذا الخيار الصورة إلى Google، وقد تستخدم الصور المرسلة بالخطة المجانية لتحسين منتجاتها.',
    geminiConsent: 'أوافق على إرسال هذه الصورة إلى Google Gemini لقراءة أسماء الأدوية وتركيزاتها.',
    localConsent: 'أوافق على معالجة الصورة محليًا في موجود لقراءة أسماء الأدوية وتركيزاتها.',
    scan: 'مسح', scanning: 'جارٍ مسح الصورة…', tryLocal: 'جرّب Ollama المحلي',
    review: 'راجع الأدوية', found: 'راجع الأدوية المقروءة',
    savedHelp: 'تحقّق من الأسماء والتركيزات والكميات، وأكمل التفاصيل الناقصة للأدوية التي تريد البحث عنها.',
    foundHelp: 'اختر الأدوية التي تريد البحث عنها وراجع أسماءها وتركيزاتها وكمياتها.',
    none: 'لم نتمكن من قراءة أسماء الأدوية بوضوح. أضف دواءً أو جرّب صورة أوضح.',
    add: 'أضف دواءً', selectAll: 'اختر الكل', clear: 'مسح الاختيار', selected: (n, total) => `تم اختيار ${n} من ${total}`,
    medicine: 'دواء', name: 'اسم الدواء', strength: 'التركيز (اختياري)', example: 'مثل ٥٠٠ ملغ', quantity: 'العبوات',
    max: n => `اختر حتى ${n} دواءً في كل بحث.`, required: 'أدخل الاسم والكمية لكل دواء مختار.',
    searching: 'جارٍ البحث…', confirm: 'تأكيد الاختيار والبحث', another: 'امسح صورة أخرى', manual: 'ابحث باسم الدواء',
    preview: 'معاينة الوصفة', previewEmpty: 'ستظهر صورة الوصفة هنا بعد اختيارها.', recognized: 'النص المقروء',
    show: 'إظهار التمييز', hide: 'إخفاء التمييز', noLocations: 'لم يحدّد القارئ مواضع الكلمات في الصورة.',
    locations: 'المواضع على الصورة تقريبية.',
} : {
    uploadTitle: 'Upload a prescription photo', uploadHelp: 'Crop out your name, ID, and other personal details when possible. Keep the medicine names and strengths visible.',
    photo: 'Prescription photo', reader: 'Prescription reader', local: 'Local Ollama',
    note: 'This option sends your photo to Google. Google may use free-tier submissions to improve its products.',
    geminiConsent: 'I consent to sending this photo to Google Gemini to read the medicine names and strengths.',
    localConsent: 'I consent to Mawjood processing this photo locally to read the medicine names and strengths.',
    scan: 'Scan', scanning: 'Scanning photo…', tryLocal: 'Try local Ollama',
    review: 'Review your medicines', found: 'Review the medicines found',
    savedHelp: 'Check the saved names, strengths, and quantities. Fill in any missing details for the medicines you want to search for.',
    foundHelp: 'Select the medicines you want to search for, then check their names, strengths, and quantities.',
    none: 'No medicine names were clear enough to read. Add a medicine or try a clearer photo.',
    add: 'Add medicine', selectAll: 'Select all', clear: 'Clear selection', selected: (n, total) => `${n} of ${total} selected`,
    medicine: 'Medicine', name: 'Medicine name', strength: 'Strength (optional)', example: 'e.g. 500 mg', quantity: 'Packages',
    max: n => `Select up to ${n} medicines per search.`, required: 'Enter a name and quantity for each selected medicine.',
    searching: 'Searching…', confirm: 'Confirm selected and search', another: 'Scan another photo', manual: 'Search by medicine name instead',
    preview: 'Prescription preview', previewEmpty: 'Your prescription photo will appear here.', recognized: 'Recognized text',
    show: 'Show highlights', hide: 'Hide highlights', noLocations: 'The reader did not locate the words on the photo.',
    locations: 'Text positions on the photo are approximate.',
};

function isReadyForSearch(medicine) {
    const quantity = Number(medicine.quantity);
    return medicine.name.trim() && Array.from(medicine.name).length <= 100
        && Array.from(medicine.strength.trim()).length <= 50
        && Number.isInteger(quantity) && quantity >= 1 && quantity <= maxPackageQuantity;
}

export default function PrescriptionReview({ busy, hasResults, canEdit, initialMedicines, onSearch, onClearResults, onReadAnotherPhoto }) {
    const [scanSetup, setScanSetup] = useState(false);
    const [image, setImage] = useState(null);
    const [provider, setProvider] = useState('gemini');
    const [consent, setConsent] = useState(false);
    const [medicines, setMedicines] = useState(() => initialMedicines?.map(item => ({
        ...item, strength: item.strength ?? '', selected: true,
    })) ?? null);
    const [reading, setReading] = useState(false);
    const [error, setError] = useState('');
    const [photoUrl, setPhotoUrl] = useState(null);
    const [strengthsChecked, setStrengthsChecked] = useState(false);
    const [recognized, setRecognized] = useState([]);
    const [showHighlights, setShowHighlights] = useState(true);
    const [confirmReset, setConfirmReset] = useState(false);
    const addedMedicineIndex = useRef(null);
    const step = hasResults ? 4 : medicines !== null ? 3 : scanSetup ? 2 : 1;
    const progress = useRef(null);
    const previousStep = useRef(step);
    useEffect(() => {
        if (previousStep.current === step) return;
        previousStep.current = step;
        progress.current.focus({ preventScroll: true });
        progress.current.scrollIntoView({ block: 'start', behavior: 'instant' });
    }, [step]);

    useEffect(() => {
        if (!image) {
            setPhotoUrl(null);
            return;
        }
        const url = URL.createObjectURL(image);
        setPhotoUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [image]);

    const selectedMedicines = medicines?.filter(medicine => medicine.selected) ?? [];
    const tooManySelected = selectedMedicines.length > maxSearchMedicines;
    const needsStrengthCheck = recognized.length > 0 && selectedMedicines.some(row => !row.manual && row.strength.trim());
    const validSelection = !busy && selectedMedicines.length > 0 && !tooManySelected && selectedMedicines.every(isReadyForSearch);
    const canSearch = validSelection && (!needsStrengthCheck || strengthsChecked);

    async function read(event) {
        event.preventDefault();
        if (!scanSetup || !image || !consent || reading) return;
        setReading(true);
        setError('');
        try {
            const { data } = await readPrescription(image, provider, consent);
            setStrengthsChecked(false);
            setRecognized(data);
            setShowHighlights(true);
            setMedicines(data.map(medicine => ({
                ...medicine, strength: medicine.strength ?? '', quantity: 1,
                selected: Boolean(medicine.name.trim()),
            })));
            setConsent(false);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setReading(false);
        }
    }

    function selectProvider(next) {
        setProvider(next);
        setConsent(false);
        setError('');
    }

    function edit(index, field, value) {
        if (field !== 'quantity') setStrengthsChecked(false);
        setMedicines(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row));
        onClearResults();
    }

    function addMedicine() {
        addedMedicineIndex.current = medicines.length;
        setMedicines(current => [...current, { name: '', strength: '', quantity: 1, selected: true, manual: true }]);
        onClearResults();
    }

    function selectAll(selected) {
        setStrengthsChecked(false);
        setMedicines(current => current.map(medicine => ({ ...medicine, selected })));
        onClearResults();
    }

    const regions = recognized.flatMap(medicine => medicine.regions ?? []);
    const showPreview = Boolean(photoUrl);
    function reset() {
        setConfirmReset(false);
        setScanSetup(false);
        setMedicines(null);
        setImage(null);
        setStrengthsChecked(false);
        setRecognized([]);
        setConsent(false);
        setError('');
        onReadAnotherPhoto();
    }
    const steps = arabic ? ['الصورة', 'المسح', 'المراجعة', 'الصيدليات'] : ['Photo', 'Scan', 'Review', 'Pharmacies'];
    return <>
    <div ref={progress} className="rx-progress" tabIndex={-1} role="group"
        aria-label={arabic ? 'خطوات قراءة الوصفة' : 'Prescription steps'}>
        <ol>
            {steps.map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}
                data-complete={step > index + 1 || undefined}>
                <span aria-hidden="true">{step > index + 1 ? '✓' : index + 1}</span>{label}
            </li>)}
        </ol>
        <progress max={steps.length} value={step} aria-label={steps[step - 1]} />
    </div>
    {hasResults ? canEdit && <button type="button" className="button secondary rx-back" disabled={busy} onClick={onClearResults}>
        {arabic ? 'تعديل الأدوية' : 'Edit medicines'}
    </button> : <section className={'prescription-review prescription-studio' + (showPreview ? '' : ' prescription-studio-review-only')}>
        <div className="panel reservation-panel prescription-scan-controls">
            <Notice error>{error}</Notice>
            {medicines === null ? <>
                <h2>{scanSetup ? words.reader : words.uploadTitle}</h2>
                {!scanSetup && <p>{words.uploadHelp}</p>}
                <form className="prescription-upload" onSubmit={read}>
                    <div hidden={scanSetup}>
                    <Field label={words.photo}>
                        <FilePicker arabic={arabic} accept="image/jpeg,image/png,image/webp" required disabled={reading}
                            onChange={event => { setImage(event.target.files[0] ?? null); setConsent(false); setError(''); }} />
                    </Field>
                    </div>
                    {!scanSetup ? <button key="next" className="button primary" type="button" disabled={!image}
                        onClick={() => setScanSetup(true)}>{arabic ? 'التالي' : 'Next'}</button> : <>
                    <Field label={words.reader}>
                        <select value={provider} disabled={reading} onChange={event => selectProvider(event.target.value)}>
                            <option value="gemini">Google Gemini</option>
                            <option value="ollama">{words.local}</option>
                        </select>
                    </Field>
                    {provider === 'gemini' && <p className="prescription-provider-note">{words.note}</p>}
                    <label className="prescription-consent">
                        <input type="checkbox" required checked={consent} disabled={reading} onChange={event => setConsent(event.target.checked)} />
                        <span>{provider === 'gemini' ? words.geminiConsent : words.localConsent}</span>
                    </label>
                    <button className="button primary" disabled={!image || !consent || reading}>
                        {reading ? words.scanning : words.scan}
                    </button>
                    {provider === 'gemini' && error && <button className="button secondary" type="button"
                        onClick={() => selectProvider('ollama')}>{words.tryLocal}</button>}
                    <button type="button" className="button secondary" disabled={reading}
                        onClick={() => { setScanSetup(false); setError(''); setConsent(false); }}>
                        {arabic ? 'العودة للصورة' : 'Back to photo'}
                    </button>
                    </>}
                </form>
            </> : <>
                <h2>{initialMedicines ? words.review : words.found}</h2>
                <p>{initialMedicines ? words.savedHelp : words.foundHelp}</p>
                {medicines.length === 0 && <p>{words.none}</p>}
                <form className="prescription-confirm" noValidate onSubmit={event => {
                    event.preventDefault();
                    if (!canSearch) return;
                    onSearch(selectedMedicines.map(medicine => ({
                        name: medicine.name.trim(), strength: medicine.strength.trim(), quantity: Number(medicine.quantity),
                    })));
                }}>
                    <div className="prescription-search-actions">
                        <button className="button secondary" type="button" disabled={busy} onClick={addMedicine}>{words.add}</button>
                        {medicines.length > 0 && <>
                            <button className="button secondary" type="button" disabled={busy || selectedMedicines.length === medicines.length}
                                onClick={() => selectAll(true)}>{words.selectAll}</button>
                            <button className="button secondary" type="button" disabled={busy || selectedMedicines.length === 0}
                                onClick={() => selectAll(false)}>{words.clear}</button>
                            <span role="status">{words.selected(selectedMedicines.length, medicines.length)}</span>
                        </>}
                    </div>
                    {medicines.map((medicine, index) => <fieldset
                        className="prescription-medicine-line" data-selected={medicine.selected} key={index}
                        onClick={event => {
                            if (!busy && !event.target.closest('input, label, button, select, textarea, a')) {
                                edit(index, 'selected', !medicine.selected);
                            }
                        }}>
                        <legend>
                            <button type="button" className="prescription-medicine-choice"
                                aria-pressed={medicine.selected} disabled={busy}
                                onClick={() => edit(index, 'selected', !medicine.selected)}>
                                {words.medicine} {index + 1}
                            </button>
                        </legend>
                        {medicine.manual && <button className="button secondary" type="button" disabled={busy} onClick={() => {
                            setMedicines(current => current.filter((_, row) => row !== index));
                            onClearResults();
                        }}>{arabic ? 'حذف الدواء المضاف' : 'Remove added medicine'}</button>}
                        <div className="smart-medicine-stacked">
                            <label htmlFor={'prescription-medicine-' + index}>{words.name + ' ' + (index + 1)}</label>
                            <div className="smart-medicine-query smart-medicine-inline">
                            <input required={medicine.selected} maxLength={100} value={medicine.name} disabled={busy} dir="auto"
                                ref={input => {
                                    if (input && addedMedicineIndex.current === index) {
                                        addedMedicineIndex.current = null;
                                        input.focus();
                                    }
                                }}
                                onChange={event => edit(index, 'name', event.target.value)} id={'prescription-medicine-' + index} />
                                <SmartMedicineButton language={arabic ? 'ar' : 'en'} value={medicine.name} disabled={busy}
                                    onResult={term => edit(index, 'name', term)} />
                            </div>
                        </div>
                        <Field label={words.strength + ' ' + (index + 1)}>
                            <input maxLength={50} value={medicine.strength} placeholder={words.example} disabled={busy} dir="auto"
                                onChange={event => edit(index, 'strength', event.target.value)} />
                        </Field>
                        <Field label={words.quantity + ' ' + (index + 1)}>
                            <input type="number" required={medicine.selected} min="1" max={maxPackageQuantity} step="1" value={medicine.quantity} disabled={busy}
                                onChange={event => edit(index, 'quantity', event.target.value)} />
                        </Field>
                    </fieldset>)}
                    {needsStrengthCheck && <label className="prescription-consent">
                        <input type="checkbox" checked={strengthsChecked} disabled={busy}
                            onChange={event => setStrengthsChecked(event.target.checked)} />
                        <span>{arabic ? 'طابقت تركيز كل دواء محدد ووحدته مع صورة الوصفة.'
                            : 'I checked each selected strength and unit against the prescription photo.'}</span>
                    </label>}
                    {selectedMedicines.length > 0 && !busy && !validSelection && <p role="status">{tooManySelected
                        ? words.max(maxSearchMedicines) : words.required}</p>}
                    {medicines.length > 0 && <button className="button primary" disabled={!canSearch}>
                        {busy ? words.searching : words.confirm}
                    </button>}
                </form>
                <button className="button secondary" type="button" disabled={busy} onClick={() => setConfirmReset(true)}>{words.another}</button>
            </>}
            <a className="text-button" href={arabic ? '/reserve?lang=ar' : '/reserve?lang=en'}>{words.manual}</a>
        </div>
        {showPreview && <section className="panel prescription-preview" aria-labelledby="prescription-preview-title">
            <header className="prescription-preview-heading">
                <h2 id="prescription-preview-title">{words.preview}</h2>
                {regions.length > 0 && <button type="button" className="button secondary"
                    onClick={() => setShowHighlights(current => !current)}>{showHighlights ? words.hide : words.show}</button>}
            </header>
            <PrescriptionImageViewport key={photoUrl} source={photoUrl} regions={regions} showHighlights={showHighlights}
                reading={reading} language={arabic ? 'ar' : 'en'} photoLabel={words.photo} />
            {reading && <p role="status" className="prescription-preview-status">{words.scanning}</p>}
            {recognized.length > 0 && <details className="prescription-transcript">
                <summary>{words.recognized}</summary>
                <ul>{recognized.map(({ name, strength }, index) => <li key={index}>
                    <bdi>{name}</bdi>{strength && <> · <bdi>{strength}</bdi></>}
                </li>)}</ul>
                <p>{regions.length ? words.locations : words.noLocations}</p>
            </details>}
        </section>}
        {confirmReset && <CustomerDialog title={arabic ? 'هل تريد بدء مسح جديد؟' : 'Start a new scan?'} onClose={() => setConfirmReset(false)}>
            <p>{arabic ? 'ستُحذف صورة الوصفة وقائمة الأدوية وتعديلاتك عليها.' : 'The prescription image, medicine list and edits will be cleared.'}</p>
            <div className="reference-dialog-actions">
                <button className="button secondary" type="button" onClick={() => setConfirmReset(false)}>{arabic ? 'إلغاء' : 'Cancel'}</button>
                <button className="button primary" type="button" onClick={reset}>{arabic ? 'بدء مسح جديد' : 'Start a new scan'}</button>
            </div>
        </CustomerDialog>}
    </section>}
    </>;
}
