export default function SchedulePeriod({ language, value, onChange }) {
    const ar = language === 'ar';
    const labels = { week: ar ? 'الأسبوع' : 'Week', today: ar ? 'اليوم' : 'Today' };
    return <span className="schedule-period">
        <span>{labels[value]}</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
        </svg>
        <select value={value} aria-label={ar ? 'فترة العرض' : 'Schedule view'}
            onChange={event => onChange(event.target.value)}>
            {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
    </span>;
}
