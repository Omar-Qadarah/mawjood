export default function CustomerTourPin({ pharmacy, language, onSelect, selected, x, y, index }) {
    const name = language === 'ar' ? pharmacy.name_ar || pharmacy.name_en : pharmacy.name_en || pharmacy.name_ar;
    return <button type="button" className="reference-tour-pin" aria-label={name} aria-expanded={selected}
        style={{ left: x, top: y, '--tour-pin-delay': (70 + index * 150) + 'ms' }} onClick={onSelect}>
        <span><svg aria-hidden="true" viewBox="0 0 28 28" fill="none">
            <path d="M5.6 12.3h16.8c-.7 4.6-4.1 7.5-8.4 7.5s-7.7-2.9-8.4-7.5Z" fill="currentColor" />
            <path d="M5.4 11.6q8.6-2.3 17.2 0M14 19v4.6m-4.7 1.1q4.7-1.8 9.4 0" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
            <path d="M16.5 5.1c-1.1-2.8-6.3-2.8-7 .5-.9 4.3 7.8 3.6 8 7.6.2 2.6-3.6 3.3-5.4 4.3" stroke="var(--tour-pin-paper)" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M16.5 5.1c-1.1-2.8-6.3-2.8-7 .5-.9 4.3 7.8 3.6 8 7.6.2 2.6-3.6 3.3-5.4 4.3" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
            <ellipse cx="16.45" cy="5.1" rx="1.75" ry="1.1" transform="rotate(29 16.45 5.1)" fill="currentColor" />
        </svg></span>
    </button>;
}

