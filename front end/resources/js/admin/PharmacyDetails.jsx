import { weekdays } from './PharmacyForm';
import { Details, Status } from './ui';

function formatHours(hours) {
    if (!hours) return null;
    if (!Array.isArray(hours)) return Object.entries(hours).map(([day, value]) => day + ' · ' + String(value)).join('\n');

    return hours.filter(slot => slot?.opens_at && slot?.closes_at)
        .map(slot => (weekdays.find(([day]) => day === slot.day)?.[1] ?? slot.date ?? '') +
            ' · ' + slot.opens_at + '–' + slot.closes_at).join('\n');
}

export function PharmacyDetails({ record, memberships, statusLabel = 'Status' }) {
    return <Details values={{
        'Arabic name': record.name_ar, License: record.license_no, [statusLabel]: <Status status={record.status} />,
        Phone: record.phone, Email: record.email, Governorate: record.governorate, City: record.city, Address: record.address,
        'Opening hours': formatHours(record.opening_hours), ...(memberships !== undefined && { Memberships: memberships }),
    }} />;
}
