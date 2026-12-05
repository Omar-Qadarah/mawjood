export default function ReceiptLinks({ reservation }) {
    if (!reservation.receipt_url) return null;

    return <>
        <a className="button secondary" href={reservation.receipt_url} target="_blank" rel="noopener"
            aria-label={'View PDF receipt for reservation ' + reservation.code}>View receipt</a>
        <a className="button secondary" href={reservation.receipt_url + '?download=1'}
            aria-label={'Download PDF receipt for reservation ' + reservation.code}>Download PDF</a>
    </>;
}
