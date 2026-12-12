import { arabic } from './reservationLocale';

export default function ReceiptLinks({ reservation }) {
    if (!reservation.receipt_url) return null;

    const view = arabic ? 'عرض الإيصال' : 'View receipt';
    const download = arabic ? 'تنزيل الإيصال (PDF)' : 'Download PDF';

    return <>
        <a className="button secondary" href={reservation.receipt_url} target="_blank" rel="noopener"
            aria-label={view + ' · ' + reservation.code}>{view}</a>
        <a className="button secondary" href={reservation.receipt_url + '?download=1'}
            aria-label={download + ' · ' + reservation.code}>{download}</a>
    </>;
}
