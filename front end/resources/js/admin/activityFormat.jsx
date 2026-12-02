const time = new Intl.DateTimeFormat('en-JO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Amman' });

export function activityTime(date) {
    return <time dateTime={date}>{time.format(new Date(date))}</time>;
}

export function activityLabel(action) {
    if (action === 'pharmacy.updated_legacy') return 'Pharmacy updated';
    const label = action.replace(/[._]/g, ' ');
    return label.charAt(0).toUpperCase() + label.slice(1);
}
