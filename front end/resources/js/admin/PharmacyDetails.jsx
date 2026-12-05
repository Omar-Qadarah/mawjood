import { formatHours } from '../pharmacyHours';
import { Details, Status } from './ui';

export function PharmacyDetails({ record, memberships, statusLabel = 'Status' }) {
    return <Details values={{
        'Arabic name': record.name_ar, License: record.license_no, [statusLabel]: <Status status={record.status} />,
        Phone: record.phone, Email: record.email, Governorate: record.governorate, City: record.city, Address: record.address,
        'Opening hours': formatHours(record.opening_hours), ...(memberships !== undefined && { Memberships: memberships }),
    }} />;
}
