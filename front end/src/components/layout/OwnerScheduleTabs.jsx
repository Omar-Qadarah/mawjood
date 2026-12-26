

export default function OwnerScheduleTabs({ t, tab, switchTab, digits, scoped, matchesTodayRegion }) {
    return <div className="owner-today-tabs" role="group" aria-label={t('عروض اليوم', 'Today views')}>
        {['confirmed', 'pending'].map(value => (
            <button type="button" key={value} dir="auto" aria-pressed={value === tab} onClick={() => switchTab(value)}>
                {value === 'pending' ? t('تتطلب ردًا', 'Needs response') : t('استلامات اليوم', 'Today’s pickups')}
                <span>{digits(scoped.filter(item => item.state === value && matchesTodayRegion(item)).length)}</span>
            </button>
        ))}
    </div>;
}
